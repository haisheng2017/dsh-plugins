import { randomBytes } from "node:crypto";
import { create, fromBinary, toBinary, toJson } from "@bufbuild/protobuf";
import { ValueSchema } from "@bufbuild/protobuf/wkt";
import { AsyncQueue } from "../async-queue.js";
import { ConnectError, parseEndStream } from "./connect.js";
import { AgentClientMessageSchema, AgentServerMessageSchema, ExecClientMessageSchema, McpResultSchema, } from "./gen/cursor_agent_pb.js";
import { checkpointBytes } from "./checkpoint.js";
import { blobKey, DSH_TOOL_SERVER, wireToolCallId } from "./request.js";
const HEARTBEAT_MS = 5_000;
const NOT_SUPPORTED = "not supported by DeepSeek Harness";
export const HANDOFF_TEXT = "Tool call received and handed off to the external client for execution. Do not retry or call it again; end the turn. The result will be provided in the next request.";
function usageOf(update) {
    return {
        inputTokens: Number(update.inputTokens ?? 0n),
        outputTokens: Number(update.outputTokens ?? 0n),
        cacheReadTokens: Number(update.cacheReadTokens ?? 0n),
        cacheWriteTokens: Number(update.cacheWriteTokens ?? 0n),
        ...(update.reasoningTokens !== undefined ? { reasoningTokens: Number(update.reasoningTokens) } : {}),
    };
}
function decodeArgs(args) {
    const decoded = {};
    for (const [key, bytes] of Object.entries(args)) {
        try {
            decoded[key] = toJson(ValueSchema, fromBinary(ValueSchema, bytes));
        }
        catch {
            decoded[key] = new TextDecoder().decode(bytes);
        }
    }
    return decoded;
}
/**
 * One Run of Cursor's agent protocol. Cursor drives the loop; this client answers its exec,
 * KV and interaction frames. An MCP call (one of the harness tools) is held open in `pending` until
 * the harness's next request brings the result, and the same HTTP/2 stream then continues. Over the
 * HTTP/1.1 fallback the call is answered with a hand-off message instead, and the run ends.
 */
export class NativeRun {
    queue = new AsyncQueue();
    pending = new Map();
    modelId;
    finished = false;
    sawModelUsage = false;
    handsOffTools = false;
    held = false;
    /** Latest conversation checkpoint the server sent. */
    checkpoint;
    blobMiss = false;
    #blobs;
    #holdBetweenTurns;
    #requestContext;
    #tools;
    #execIds = new Map();
    #transport;
    #heartbeat;
    #cancelled = false;
    constructor(options) {
        this.modelId = options.modelId;
        this.#blobs = options.blobs;
        this.#requestContext = options.requestContext;
        this.#tools = options.toolDefinitions;
        this.#holdBetweenTurns = options.holdBetweenTurns === true;
    }
    attach(transport) {
        this.#transport = transport;
        this.handsOffTools = transport.kind === "h1";
        this.#heartbeat = setInterval(() => this.#send({ case: "clientHeartbeat", value: {} }), HEARTBEAT_MS);
        this.#heartbeat.unref?.();
        void this.#pump(transport);
    }
    async #pump(transport) {
        for (;;) {
            const next = await transport.events.next();
            if (next.kind !== "value" || this.finished)
                return;
            const event = next.value;
            if (event.type === "end")
                return this.#finish("finished");
            if (event.type === "error")
                return this.#finish("error", event.error);
            if (event.frame.end) {
                const error = parseEndStream(event.frame.data);
                return error ? this.#finish("error", error) : this.#finish("finished");
            }
            let message;
            try {
                message = fromBinary(AgentServerMessageSchema, event.frame.data);
            }
            catch (error) {
                return this.#finish("error", new ConnectError("internal", `Unreadable Cursor message: ${error.message}`));
            }
            this.#handle(message);
        }
    }
    #handle(message) {
        const body = message.message;
        switch (body.case) {
            case "interactionUpdate":
                return this.#onUpdate(body.value);
            case "execServerMessage":
                return this.#onExec(body.value);
            case "kvServerMessage":
                return this.#onKv(body.value);
            case "interactionQuery":
                return this.#onQuery(body.value);
            case "conversationCheckpointUpdate":
                this.checkpoint = body;
                return;
            case "execServerControlMessage": {
                const id = body.value.message.case === "abort" ? body.value.message.value.id : undefined;
                for (const [callId, execId] of this.#execIds) {
                    if (execId !== id)
                        continue;
                    this.#execIds.delete(callId);
                    this.pending.delete(callId);
                }
                return;
            }
        }
    }
    #onUpdate(update) {
        const body = update.message;
        switch (body.case) {
            case "textDelta":
                return this.queue.push({ type: "text", delta: body.value.text, raw: update });
            case "thinkingDelta":
                return this.queue.push({ type: "thinking", delta: body.value.text, raw: update });
            case "thinkingCompleted":
                return this.queue.push({ type: "thinking_end", raw: update });
            case "toolRequestsListed":
                return this.queue.push({ type: "tools_listed", count: body.value.callCount, raw: update });
            case "stepStarted":
                return this.queue.push({ type: "step_started", raw: update });
            case "turnEnded":
                if (this.#holdBetweenTurns && !this.handsOffTools && this.pending.size === 0) {
                    this.held = true;
                    this.queue.push({ type: "turn_ended", usage: usageOf(body.value), raw: update });
                    return;
                }
                this.queue.push({ type: "turn_ended", usage: usageOf(body.value), raw: update });
                return this.#finish("finished");
            case "heartbeat":
                return;
            default:
                return this.queue.push({ type: "other", raw: update });
        }
    }
    #onExec(exec) {
        const body = exec.message;
        switch (body.case) {
            case "requestContextArgs":
                return this.#reply(exec, {
                    case: "requestContextResult",
                    value: { result: { case: "success", value: { requestContext: this.#requestContext } } },
                });
            case "mcpStateExecArgs":
                return this.#reply(exec, {
                    case: "mcpStateExecResult",
                    value: {
                        result: {
                            case: "success",
                            value: {
                                servers: [
                                    {
                                        serverName: DSH_TOOL_SERVER,
                                        serverIdentifier: DSH_TOOL_SERVER,
                                        tools: this.#tools,
                                        instructions: this.#requestContext.mcpInstructions,
                                        status: "connected",
                                    },
                                ],
                            },
                        },
                    },
                });
            case "mcpArgs":
                return this.#onMcp(exec, body.value);
            default:
                // Cursor's own tools (shell, file edits, ...) are disabled by header; anything that
                // still arrives is refused in band so the server does not wait on it.
                this.#send({
                    case: "execClientControlMessage",
                    value: {
                        message: {
                            case: "throw",
                            value: { id: exec.id, error: `This tool is ${NOT_SUPPORTED}`, errorCode: "not_supported" },
                        },
                    },
                });
                this.#send({
                    case: "execClientControlMessage",
                    value: { message: { case: "streamClose", value: { id: exec.id } } },
                });
        }
    }
    #onMcp(exec, args) {
        const name = args.toolName || args.name.replace(new RegExp(`^${PI_TOOL_SERVER}-`), "");
        if (!this.#tools.some((tool) => tool.toolName === name)) {
            return this.#replyMcp(exec, {
                result: {
                    case: "toolNotFound",
                    value: { name, availableTools: this.#tools.map((tool) => tool.toolName) },
                },
            });
        }
        if (args.smartModeApprovalOnly) {
            // An approval probe: the harness applies its own permissions when it runs the tool.
            return this.#replyMcp(exec, { result: { case: "success", value: { content: [], isError: false } } });
        }
        let id = wireToolCallId(args.toolCallId || `call_${randomBytes(12).toString("hex")}`);
        if (this.pending.has(id))
            id = `${id}_${randomBytes(4).toString("hex")}`;
        const call = {
            id,
            name,
            args: decodeArgs(args.args),
            resolve: (result) => {
                if (!this.pending.delete(id))
                    return;
                this.#execIds.delete(id);
                this.#replyMcp(exec, toMcpResult(result));
            },
        };
        if (this.handsOffTools) {
            this.#replyMcp(exec, toMcpResult({ content: [{ type: "text", text: HANDOFF_TEXT }], isError: false }));
        }
        else {
            this.pending.set(id, call);
            this.#execIds.set(id, exec.id);
        }
        this.queue.push({ type: "tool_call", call });
    }
    #onKv(kv) {
        const body = kv.message;
        if (body.case === "getBlobArgs") {
            const data = this.#blobs.get(blobKey(body.value.blobId));
            if (!data)
                this.blobMiss = true;
            this.#send({
                case: "kvClientMessage",
                value: { id: kv.id, message: { case: "getBlobResult", value: data ? { blobData: data } : {} } },
            });
        }
        else if (body.case === "setBlobArgs") {
            this.#blobs.set(blobKey(body.value.blobId), body.value.blobData);
            this.#send({ case: "kvClientMessage", value: { id: kv.id, message: { case: "setBlobResult", value: {} } } });
        }
    }
    #onQuery(query) {
        const rejected = { result: { case: "rejected", value: { reason: `This is ${NOT_SUPPORTED}` } } };
        const kind = query.query.case;
        let result;
        switch (kind) {
            case "webSearchRequestQuery":
            case "webFetchRequestQuery":
            case "exaSearchRequestQuery":
            case "exaFetchRequestQuery":
            case "switchModeRequestQuery": {
                const field = kind.replace("Query", "Response");
                result = { case: "interactionResponse", value: { id: query.id, result: { case: field, value: rejected } } };
                break;
            }
            case "askQuestionInteractionQuery":
                result = {
                    case: "interactionResponse",
                    value: { id: query.id, result: { case: "askQuestionInteractionResponse", value: { result: rejected } } },
                };
                break;
        }
        if (result)
            this.#send(result);
    }
    #reply(exec, message) {
        this.#send({ case: "execClientMessage", value: { id: exec.id, execId: exec.execId, message } });
    }
    #replyMcp(exec, result) {
        this.#reply(exec, { case: "mcpResult", value: result });
    }
    #send(message) {
        if (this.finished || !this.#transport)
            return;
        this.#transport.write(toBinary(AgentClientMessageSchema, create(AgentClientMessageSchema, { message })));
    }
    #finish(status, error) {
        if (this.finished)
            return;
        this.#failPending();
        this.held = false;
        this.finished = true;
        if (this.#heartbeat)
            clearInterval(this.#heartbeat);
        this.#transport?.close();
        const errorMessage = error instanceof Error ? error.message : error !== undefined ? String(error) : undefined;
        this.queue.push({
            type: "finished",
            status,
            ...(errorMessage ? { errorMessage } : {}),
            ...(error !== undefined ? { error } : {}),
        });
    }
    #failPending() {
        this.pending.clear();
        this.#execIds.clear();
    }
    exportBlobs() {
        return this.#blobs;
    }
    latestCheckpointBytes() {
        const body = this.checkpoint;
        if (body?.case !== "conversationCheckpointUpdate")
            return undefined;
        return checkpointBytes(body.value);
    }
    continueRun(request, blobs, tools) {
        if (!this.held || this.finished || !this.#transport) {
            throw new Error("Cannot continue a Cursor run that is not held open.");
        }
        this.held = false;
        this.finished = false;
        this.sawModelUsage = false;
        for (const [key, value] of blobs)
            this.#blobs.set(key, value);
        this.#tools.splice(0, this.#tools.length, ...tools);
        this.#send({ case: "runRequest", value: request });
    }
    async cancel() {
        if (this.#cancelled)
            return;
        this.#cancelled = true;
        this.#finish("cancelled");
    }
}
export function toMcpResult(result) {
    return {
        result: {
            case: "success",
            value: {
                isError: result.isError,
                content: result.content.map((part) => part.type === "text"
                    ? { content: { case: "text", value: { text: part.text } } }
                    : {
                        content: {
                            case: "image",
                            value: {
                                data: Uint8Array.from(Buffer.from(part.data, "base64")),
                                mimeType: part.mimeType ?? "image/png",
                            },
                        },
                    }),
            },
        },
    };
}
//# sourceMappingURL=run.js.map
