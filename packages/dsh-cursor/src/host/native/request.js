import { createHash, randomUUID } from "node:crypto";
import { create, fromJson, toBinary } from "@bufbuild/protobuf";
import { ValueSchema } from "@bufbuild/protobuf/wkt";
import { rulesText, truncateUtf8 } from "../transcript.js";
import { AgentClientMessageSchema, AgentRunRequestSchema, McpToolDefinitionSchema, RequestContextSchema, } from "./gen/cursor_agent_pb.js";
import { conversationStateFromCheckpoint, followUpUserText } from "./checkpoint.js";
/** MCP server name DeepSeek Harness tools are advertised under. */
export const DSH_TOOL_SERVER = "dsh";
const HISTORY_TOOL_RESULT_BYTES = 30_000;
const INTERRUPTED_RESULT = "Tool use was interrupted and did not produce a result.";
const AGENT_MODE = 1;
const RULE_SOURCE_USER = 1;
export function blobKey(id) {
    return Buffer.from(id).toString("hex");
}
function putBlob(blobs, value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    const id = new Uint8Array(createHash("sha256").update(bytes).digest());
    blobs.set(blobKey(id), bytes);
    return id;
}
/** Cursor rejects tool-call ids outside `[A-Za-z0-9_-]`. */
export function wireToolCallId(id) {
    return id.replace(/[^A-Za-z0-9_-]/g, "_") || "call";
}
function encodeValue(value) {
    return toBinary(ValueSchema, fromJson(ValueSchema, (value ?? null)));
}
export function toolDefinitions(tools) {
    return tools.map((tool) => {
        const schema = JSON.parse(JSON.stringify(tool.parameters ?? { type: "object", properties: {} }));
        return create(McpToolDefinitionSchema, {
            name: tool.name,
            description: tool.description ?? "",
            inputSchema: encodeValue(schema),
            inputSchemaJson: JSON.stringify(schema),
            providerIdentifier: DSH_TOOL_SERVER,
            toolName: tool.name,
        });
    });
}
function textOf(content) {
    return content
        .filter((part) => part.type === "text")
        .map((part) => part.text)
        .join("\n");
}
function userParts(content) {
    const parts = typeof content === "string" ? [{ type: "text", text: content }] : content;
    return parts.flatMap((part) => part.type === "text"
        ? part.text.trim()
            ? [{ type: "text", text: part.text }]
            : []
        : [{ type: "image", image: `data:${part.mimeType};base64,${part.data}`, mediaType: part.mimeType }]);
}
function toolResultEntry(result, toolCallId, toolName) {
    const text = result ? truncateUtf8(textOf(result.content), HISTORY_TOOL_RESULT_BYTES) : INTERRUPTED_RESULT;
    return {
        role: "tool",
        id: toolCallId,
        content: [
            {
                type: "tool-result",
                toolName,
                toolCallId,
                result: text || "(no output)",
                ...(result?.isError || !result ? { isError: true } : {}),
            },
        ],
    };
}
/**
 * The harness transcript as Cursor's `root_prompt_messages_json` entries (AI SDK message shapes).
 * Each assistant message is split into the rounds it went through, with each round's tool
 * results right after it; calls that never got a result are answered as interrupted, and
 * Thinking is not replayed.
 */
export function historyEntries(messages) {
    const results = new Map();
    for (const message of messages)
        if (message.role === "toolResult")
            results.set(message.toolCallId, message);
    const issued = new Set();
    const answered = new Set();
    const entries = [];
    const answer = (calls) => {
        for (const call of calls) {
            if (answered.has(call.id))
                continue;
            answered.add(call.id);
            entries.push(toolResultEntry(results.get(call.id), wireToolCallId(call.id), call.name));
        }
    };
    let open = [];
    for (const message of messages) {
        if (message.role === "system")
            continue;
        if (message.role === "user") {
            answer(open);
            open = [];
            const content = userParts(message.content);
            if (content.length)
                entries.push({ role: "user", content });
        }
        else if (message.role === "assistant") {
            answer(open);
            open = [];
            let step = [];
            let calls = [];
            const flush = () => {
                if (step.length)
                    entries.push({ role: "assistant", content: step });
                step = [];
            };
            for (const block of message.content) {
                if (block.type === "toolCall") {
                    if (issued.has(block.id))
                        continue;
                    issued.add(block.id);
                    step.push({
                        type: "tool-call",
                        toolCallId: wireToolCallId(block.id),
                        toolName: block.name,
                        args: block.arguments,
                    });
                    calls.push({ id: block.id, name: block.name });
                }
                else if (block.type === "text" && block.text) {
                    if (calls.length) {
                        flush();
                        answer(calls);
                        calls = [];
                    }
                    step.push({ type: "text", text: block.text });
                }
            }
            flush();
            open = calls;
        }
        else if (message.role === "toolResult") {
            if (answered.has(message.toolCallId))
                continue;
            if (!issued.has(message.toolCallId)) {
                entries.push({
                    role: "assistant",
                    content: [{ type: "text", text: `[Tool result]\n${textOf(message.content)}` }],
                });
                continue;
            }
            const call = open.find((entry) => entry.id === message.toolCallId);
            if (call)
                answer([call]);
        }
    }
    answer(open);
    return entries;
}
export function buildRequestContext(systemPrompt, tools, workspace) {
    const definitions = toolDefinitions(tools);
    return create(RequestContextSchema, {
        rules: [
            {
                fullPath: "/dsh/system-prompt.mdc",
                content: rulesText(systemPrompt, tools, DSH_TOOL_SERVER),
                type: { type: { case: "global", value: {} } },
                source: RULE_SOURCE_USER,
            },
        ],
        env: {
            osVersion: process.platform === "win32" ? "windows" : process.platform,
            workspacePaths: [workspace],
            shell: process.env.SHELL ?? "/bin/bash",
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        },
        tools: definitions,
        mcpInstructions: definitions.length
            ? [
                {
                    serverName: DSH_TOOL_SERVER,
                    serverIdentifier: DSH_TOOL_SERVER,
                    instructions: "Tools of DeepSeek Harness. They run on the user's machine in the reported workspace; call them through this server.",
                },
            ]
            : [],
    });
}
/**
 * Builds the first message of a Run from the harness transcript. A trailing user message becomes the
 * run's user action; otherwise (tool results last, after a handoff or a restart) the run
 * resumes over the full history.
 */
export function buildRunRequest(input) {
    const blobs = new Map(input.existingBlobs);
    const messages = input.messages.filter((message) => message.role !== "system");
    const followUp = input.followUpUsers;
    const last = followUp?.length ? undefined : messages.at(-1);
    const active = followUp?.length || last?.role === "user"
        ? followUp?.at(-1) ?? (last?.role === "user" ? last : undefined)
        : undefined;
    const history = followUp?.length ? [] : active ? messages.slice(0, -1) : messages;
    const requestContext = buildRequestContext(input.systemPrompt, input.tools, input.workspace);
    const systemPrompt = input.systemPrompt.trim() || "You are a helpful assistant.";
    const root = [putBlob(blobs, { role: "system", content: systemPrompt })];
    const rebuiltEntries = historyEntries(history);
    // With history in the root, the server keeps it verbatim and skips the rules it would
    // build from the request context, so the harness prompt rides along as a <rules> entry.
    if (!input.checkpoint && rebuiltEntries.length) {
        root.push(putBlob(blobs, { role: "user", content: `<rules>\n${requestContext.rules[0]?.content ?? ""}\n</rules>` }));
    }
    if (!input.checkpoint) {
        for (const entry of rebuiltEntries)
            root.push(putBlob(blobs, entry));
    }
    let action;
    if (active) {
        const userText = followUp?.length ? followUpUserText(followUp) : undefined;
        const parts = userText !== undefined
            ? [{ type: "text", text: userText }]
            : typeof active.content === "string"
                ? [{ type: "text", text: active.content }]
                : active.content;
        const images = parts
            .filter((part) => part.type === "image")
            .map((part) => ({
            uuid: randomUUID(),
            mimeType: part.mimeType,
            dataOrBlobId: { case: "data", value: Uint8Array.from(Buffer.from(part.data, "base64")) },
        }));
        action = {
            action: {
                case: "userMessageAction",
                value: {
                    userMessage: {
                        text: textOf(parts),
                        messageId: randomUUID(),
                        mode: AGENT_MODE,
                        ...(images.length ? { selectedContext: { selectedImages: images } } : {}),
                    },
                    requestContext,
                },
            },
        };
    }
    else {
        action = { action: { case: "resumeAction", value: { requestContext } } };
    }
    const wireModelId = input.wireModelId ?? input.selection.id;
    const maxMode = input.selection.maxMode === true;
    const definitions = requestContext.tools;
    const conversationState = input.checkpoint
        ? conversationStateFromCheckpoint(input.checkpoint, [
            root[0],
            putBlob(blobs, { role: "user", content: `<rules>\n${requestContext.rules[0]?.content ?? ""}\n</rules>` }),
        ])
        : { rootPromptMessagesJson: root, turns: [], mode: AGENT_MODE };
    const request = create(AgentRunRequestSchema, {
        conversationState,
        action,
        modelDetails: {
            modelId: wireModelId,
            displayModelId: input.selection.id,
            displayName: input.displayName,
            ...(maxMode ? { maxMode: true } : {}),
        },
        requestedModel: { modelId: wireModelId, maxMode, parameters: input.selection.params ?? [] },
        mcpTools: { mcpTools: definitions },
        conversationId: input.conversationId,
    });
    return { request, blobs, requestContext, toolDefinitions: definitions };
}
export function runRequestMessage(request) {
    return create(AgentClientMessageSchema, { message: { case: "runRequest", value: request } });
}
/**
 * Stable per harness session and first user message, so Cursor keeps routing the conversation to
 * the backend that holds its prompt cache. Without a session each run gets a new id.
 */
export function conversationIdFor(sessionId, messages) {
    if (!sessionId)
        return randomUUID();
    const first = messages.find((message) => message.role === "user");
    const digest = createHash("sha256")
        .update(`dsh-cursor\0${sessionId}\0${first ? JSON.stringify(first.content) : ""}`)
        .digest();
    digest[6] = ((digest[6] ?? 0) & 0x0f) | 0x40;
    digest[8] = ((digest[8] ?? 0) & 0x3f) | 0x80;
    const hex = digest.subarray(0, 16).toString("hex");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
//# sourceMappingURL=request.js.map
