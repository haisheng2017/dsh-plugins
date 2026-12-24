import { randomUUID } from "node:crypto";
import { toBinary } from "@bufbuild/protobuf";
import { CursorModelCatalog } from "./catalog.js";
import { loadConfig, PROVIDER_ID } from "./config.js";
import { CursorCredentialStore } from "./credentials.js";
import { credentialFailure, cursorFailure, llmError } from "./errors.js";
import { classifyFailure } from "./failure.js";
import {
    assistantImageText,
    CURSOR_IMAGE_VISUAL_TOKENS,
    imageRequestHandleText,
    imageTargetFor,
    offloadedImageText,
    textOnlyImageText,
    toolResultImageText,
} from "./images.js";
import { harnessUserAgent } from "./identity.js";
import { buildThinkingLevelMap, defaultParams, modelSelection, toCursorModel } from "./models.js";
import { createNativeClient } from "./native/client.js";
import { AgentClientMessageSchema } from "./native/gen/cursor_agent_pb.js";
import { buildRunRequest, conversationIdFor, runRequestMessage } from "./native/request.js";
import { NativeRun } from "./native/run.js";

const EFFORT_LABELS = {
    off: "Off",
    minimal: "Minimal",
    low: "Low",
    medium: "Medium",
    high: "High",
    xhigh: "Extra high",
    max: "Max",
};

const TOOL_CONTINUATION_PROMPT = "The tool results above were executed by DeepSeek Harness. Continue the user's task using them. Do not repeat a completed tool call unless it is still needed.";

class AbortedError extends Error {
    constructor() {
        super("Request was aborted");
        this.name = "AbortedError";
    }
}

function textOf(blocks, separator = "\n") {
    const parts = [];
    for (const block of blocks ?? []) {
        if (block?.type === "text" && typeof block.text === "string" && block.text !== "") {
            parts.push(block.text);
        }
        else if (block?.type === "image") {
            parts.push("[image]");
        }
        else if (block?.type === "file") {
            parts.push(block.attachment?.name ? `[file: ${block.attachment.name}]` : "[file]");
        }
        else if (block?.type === "reasoning" && typeof block.text === "string" && block.text !== "") {
            parts.push(block.text);
        }
    }
    return parts.join(separator);
}

function reminder(text) {
    return `<system-reminder>\n${text.replaceAll("</system-reminder>", "<\\/system-reminder>")}\n</system-reminder>`;
}

function piUserContent(blocks, images) {
    const content = [];
    for (const block of blocks ?? []) {
        if (block?.type === "text" && block.text.length > 0) {
            content.push({ type: "text", text: block.text });
        }
        else if (block?.type === "image") {
            const ref = block.attachment;
            const access = images.access(ref);
            if (block.offloaded === true) {
                content.push({ type: "text", text: offloadedImageText(ref, access) });
            }
            else if (!images.supportsImages) {
                content.push({ type: "text", text: textOnlyImageText(ref) });
            }
            else {
                const version = images.versions.get(ref.attachmentId);
                if (version === undefined) {
                    throw llmError(
                        "Cursor image input requires the prepared image bytes from the attachment service.",
                        "UNSUPPORTED_CONTENT",
                    );
                }
                content.push({ type: "text", text: imageRequestHandleText(ref, version, access) });
                content.push({
                    type: "image",
                    data: Buffer.from(version.data).toString("base64"),
                    mimeType: version.mediaType,
                });
            }
        }
        else if (block?.type === "file") {
            content.push({ type: "text", text: block.attachment?.name ? `[file: ${block.attachment.name}]` : "[file]" });
        }
    }
    return content;
}

function parseToolArguments(raw) {
    if (typeof raw !== "string")
        return {};
    try {
        const parsed = JSON.parse(raw);
        return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    }
    catch {
        return {};
    }
}

/**
 * Convert DSH's durable request into the plain transcript shape Cursor's request builder uses.
 * The shape deliberately mirrors pi-ai's message objects, but this module does not depend on
 * pi-ai or execute Pi code.
 */
function convertRequest(options, imageContext = {}) {
    const images = {
        supportsImages: imageContext.supportsImages === true,
        versions: imageContext.versions instanceof Map ? imageContext.versions : new Map(),
        access: typeof imageContext.access === "function" ? imageContext.access : () => undefined,
    };
    const messages = options.messages ?? [];
    const systemParts = [];
    if (typeof options.system === "string" && options.system.length > 0)
        systemParts.push(options.system);
    let start = 0;
    while (start < messages.length && messages[start]?.role === "system") {
        const text = textOf(messages[start].content, "\n\n");
        if (text.length > 0)
            systemParts.push(text);
        start++;
    }
    const result = [];
    const toolNames = new Map();
    for (let index = start; index < messages.length; index++) {
        const message = messages[index];
        if (message?.role === "system") {
            const text = textOf(message.content, "\n\n");
            if (text.length > 0)
                result.push({ role: "user", content: [{ type: "text", text: reminder(text) }], timestamp: 0 });
            continue;
        }
        if (message?.role === "developer") {
            const text = textOf(message.content.filter(block => block.type === "text"), "\n\n");
            if (text.length > 0)
                result.push({ role: "user", content: [{ type: "text", text: reminder(text) }], timestamp: 0 });
            continue;
        }
        if (message?.role === "user") {
            const content = piUserContent(message.content, images);
            if (content.length > 0)
                result.push({ role: "user", content, timestamp: 0 });
            continue;
        }
        if (message?.role === "assistant") {
            const content = [];
            for (const block of message.content ?? []) {
                if (block?.type === "text" && typeof block.text === "string" && block.text.length > 0) {
                    content.push({ type: "text", text: block.text });
                }
                else if (block?.type === "tool-call") {
                    const args = parseToolArguments(block.arguments);
                    content.push({ type: "toolCall", id: block.id, name: block.name, arguments: args });
                    toolNames.set(block.id, block.name);
                }
                else if (block?.type === "image") {
                    const ref = block.attachment;
                    const access = images.access(ref);
                    if (block.offloaded === true)
                        content.push({ type: "text", text: offloadedImageText(ref, access) });
                    else if (!images.supportsImages)
                        content.push({ type: "text", text: textOnlyImageText(ref) });
                    else
                        content.push({ type: "text", text: assistantImageText(ref, imageTargetFor(ref), access) });
                }
                else if (block?.type === "file") {
                    content.push({ type: "text", text: block.attachment?.name ? `[file: ${block.attachment.name}]` : "[file]" });
                }
            }
            result.push({ role: "assistant", content, timestamp: 0 });
            continue;
        }
        if (message?.role === "tool") {
            const toolCallId = message.toolCallId ?? message.source?.callId;
            const content = [];
            for (const block of message.content ?? []) {
                if (block?.type === "text" && block.text.length > 0)
                    content.push({ type: "text", text: block.text });
                else if (block?.type === "image") {
                    const ref = block.attachment;
                    const access = images.access(ref);
                    if (block.offloaded === true)
                        content.push({ type: "text", text: offloadedImageText(ref, access) });
                    else if (!images.supportsImages)
                        content.push({ type: "text", text: textOnlyImageText(ref) });
                    else
                        content.push({ type: "text", text: toolResultImageText(ref, imageTargetFor(ref), access) });
                }
                else if (block?.type === "file")
                    content.push({ type: "text", text: block.attachment?.name ? `[file: ${block.attachment.name}]` : "[file]" });
            }
            if (content.length === 0)
                content.push({ type: "text", text: message.isError ? "Tool failed." : "(no output)" });
            result.push({
                role: "toolResult",
                toolCallId,
                toolName: toolNames.get(toolCallId) ?? "unknown",
                content,
                isError: message.isError === true,
                timestamp: 0,
            });
        }
    }
    const tools = (options.tools ?? [])
        .filter(tool => tool.deferLoading !== true)
        .map(tool => ({
            name: tool.name,
            description: tool.description ?? "",
            parameters: tool.parameters ?? { type: "object", properties: {} },
        }));
    return {
        messages: result,
        systemPrompt: systemParts.filter(Boolean).join("\n\n") || "You are a helpful assistant.",
        tools,
    };
}

function emptyUsage() {
    return {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        reasoningTokens: 0,
    };
}

function addUsage(target, usage) {
    const input = Math.max(0, (usage.inputTokens ?? 0) - (usage.cacheReadTokens ?? 0) - (usage.cacheWriteTokens ?? 0));
    target.inputTokens += input;
    target.outputTokens += usage.outputTokens ?? 0;
    target.cacheReadTokens += usage.cacheReadTokens ?? 0;
    target.cacheWriteTokens += usage.cacheWriteTokens ?? 0;
    if (usage.reasoningTokens !== undefined)
        target.reasoningTokens += usage.reasoningTokens;
    target.totalTokens = target.inputTokens + target.outputTokens + target.cacheReadTokens + target.cacheWriteTokens;
    return target;
}

function usageHasValues(usage) {
    return usage.inputTokens + usage.outputTokens + usage.cacheReadTokens + usage.cacheWriteTokens > 0;
}

function reasoningOf(item) {
    const map = buildThinkingLevelMap(item);
    if (map === undefined)
        return undefined;
    const efforts = Object.entries(map)
        .filter(([, encoded]) => typeof encoded === "string")
        .map(([id]) => ({ id, name: EFFORT_LABELS[id] ?? id }));
    if (efforts.length === 0)
        return undefined;
    const defaultEffort = defaultEffortOf(item, map);
    return { efforts, ...(defaultEffort ? { defaultEffort } : {}) };
}

function defaultEffortOf(item, map) {
    const defaults = defaultParams(item);
    const effortParameter = item.parameters?.find(parameter => ["effort", "reasoning", "reasoning_effort"].includes(parameter.id));
    if (effortParameter) {
        const value = defaults.find(parameter => parameter.id === effortParameter.id)?.value;
        if (typeof value === "string" && typeof map[value] === "string")
            return value;
    }
    const toggle = defaults.find(parameter => parameter.id === "thinking")?.value;
    if (toggle === "true" && typeof map.high === "string")
        return "high";
    if (toggle === "false" && typeof map.off === "string")
        return "off";
    return undefined;
}

function modelInfo(item) {
    return {
        provider: PROVIDER_ID,
        id: item.id,
        name: item.displayName || item.id,
        inputModalities: item.supportsImages === true ? ["text", "image"] : ["text"],
    };
}

class NativeRetryState {
    constructor() {
        this.maxModeModels = new Set();
        this.rotated = new Map();
    }
    conversationId(derived) {
        return this.rotated.get(derived) ?? derived;
    }
    rotate(derived) {
        const next = randomUUID();
        this.rotated.delete(derived);
        this.rotated.set(derived, next);
        if (this.rotated.size > 256)
            this.rotated.delete(this.rotated.keys().next().value);
        return next;
    }
}

/**
 * DSH LLM adapter for Cursor subscription models.
 *
 * Cursor's agent protocol is not an OpenAI-compatible endpoint. A request opens a Cursor run
 * on the subscription account with the harness transcript and its current tool declarations.
 * Cursor sees those tools as MCP tools; when it calls one, this adapter returns a normal DSH
 * tool-call stream, the harness executes the tools, and the next request rebuilds a run from
 * the committed transcript plus the tool results. Each request is self-contained so restarts,
 * forks, compaction, and Cursor's HTTP/1.1 fallback behave the same way.
 */
export class CursorAdapter {
    constructor(options = {}) {
        this.env = options.env ?? process.env;
        this.config = loadConfig(this.env);
        this.userAgent = options.userAgent ?? harnessUserAgent(this.env);
        this.credentials = new CursorCredentialStore({
            env: this.env,
            userAgent: this.userAgent,
            ...(options.credentialStore ? { ...options.credentialStore } : {}),
        });
        this.native = createNativeClient(this.env, { userAgent: this.userAgent });
        this.catalog = new CursorModelCatalog({
            native: this.native,
            credentials: this.credentials,
            ttlMs: this.config.modelCacheTtlMs,
        });
        this.retryState = new NativeRetryState();
        this.workspaceFor = options.workspaceFor ?? (() => process.cwd());
        this.resolveAttachments = options.resolveAttachments ?? (() => undefined);
        this.resolveImageAccess = options.resolveImageAccess ?? (() => undefined);
        this.activeRuns = new Set();
        this.disposed = false;
    }

    providerInfo(provider) {
        return { id: provider, name: "Cursor" };
    }

    providerRetryPolicy() {
        return undefined;
    }

    imageRequestPricing(provider, model) {
        if (provider !== PROVIDER_ID)
            return undefined;
        const item = this.catalog.get(model);
        if (item === undefined)
            return undefined;
        const supportsImages = item.supportsImages === true;
        return {
            priceImages: images => images.map(block => {
                const ref = block.attachment;
                const access = this.imageAccess(ref);
                if (block.offloaded === true)
                    return { visualTokens: 0, text: offloadedImageText(ref, access) };
                if (!supportsImages)
                    return { visualTokens: 0, text: textOnlyImageText(ref) };
                return {
                    visualTokens: CURSOR_IMAGE_VISUAL_TOKENS,
                    text: imageRequestHandleText(ref, imageTargetFor(ref), access),
                };
            }),
        };
    }

    imageRequestTarget(_provider, _model, image) {
        return imageTargetFor(image);
    }

    imageAccess(ref) {
        try {
            const attachments = this.resolveAttachments();
            if (attachments === undefined)
                return undefined;
            return this.resolveImageAccess(attachments, ref);
        }
        catch {
            return undefined;
        }
    }

    async prepareImages(messages, supportsImages, signal) {
        const versions = new Map();
        if (!supportsImages)
            return versions;
        const refs = new Map();
        for (const message of messages ?? []) {
            if (message?.role !== "user")
                continue;
            for (const block of message.content ?? []) {
                if (block?.type === "image" && block.offloaded !== true)
                    refs.set(block.attachment.attachmentId, block.attachment);
            }
        }
        if (refs.size === 0)
            return versions;
        const attachments = this.resolveAttachments();
        if (attachments === undefined || typeof attachments.readImageRequest !== "function") {
            throw llmError(
                "Cursor image input requires the mounted attachment service.",
                "UNSUPPORTED_CONTENT",
            );
        }
        await Promise.all([...refs.values()].map(async (ref) => {
            try {
                versions.set(ref.attachmentId, await attachments.readImageRequest(ref, imageTargetFor(ref), signal));
            }
            catch (error) {
                if (signal?.aborted)
                    throw error;
                throw llmError(
                    `Could not prepare the Cursor image attachment: ${error instanceof Error ? error.message : String(error)}`,
                    "UNSUPPORTED_CONTENT",
                    {},
                    error,
                );
            }
        }));
        return versions;
    }

    async listModels(provider) {
        if (provider !== PROVIDER_ID)
            return [];
        try {
            const items = await this.catalog.load();
            return items.map(modelInfo);
        }
        catch {
            if (this.catalog.loadedAt === 0)
                return [];
            return this.catalog.list().map(modelInfo);
        }
    }

    async resolveModel(provider, model, signal) {
        const item = await this.catalog.ensureItem(model, signal);
        const cursorModel = toCursorModel(item);
        const reasoning = reasoningOf(item);
        return {
            ...modelInfo(item),
            context: { contextWindow: cursorModel.contextWindow },
            defaultMaxTokens: cursorModel.maxTokens,
            ...(reasoning ? { reasoning } : {}),
        };
    }

    async prepareCall(provider, model, signal) {
        return {
            model: await this.resolveModel(provider, model, signal),
            stream: options => this.stream(options),
        };
    }

    async refreshCatalog(options = {}) {
        return await this.catalog.load({ force: options.force !== false, signal: options.signal });
    }

    async dispose() {
        this.disposed = true;
        const runs = [...this.activeRuns];
        this.activeRuns.clear();
        await Promise.allSettled(runs.map(run => run.cancel()));
    }

    async *stream(options) {
        const state = {
            options,
            signal: options.signal,
            run: undefined,
            attempt: null,
        };
        try {
            await this.prepare(state);
            yield* this.consume(state);
        }
        catch (error) {
            if (state.signal?.aborted || error instanceof AbortedError)
                throw llmError("Request was aborted", "ABORTED", {}, error);
            if (error && typeof error === "object" && error.failure !== undefined)
                throw error;
            if (error?.name === "CursorCredentialError")
                throw credentialFailure(error);
            throw cursorFailure(error);
        }
        finally {
            const run = state.run;
            if (run !== undefined) {
                this.activeRuns.delete(run);
                await run.cancel().catch(() => {});
            }
        }
    }

    async prepare(state) {
        if (this.disposed)
            throw llmError("The Cursor plugin is unloaded.", "UNKNOWN");
        state.signal?.throwIfAborted?.();
        const options = state.options;
        const item = await this.catalog.ensureItem(options.model, state.signal);
        const supportsImages = item.supportsImages === true;
        const versions = await this.prepareImages(options.messages, supportsImages, state.signal);
        const converted = convertRequest(options, {
            supportsImages,
            versions,
            access: ref => this.imageAccess(ref),
        });
        const original = options.messages ?? [];
        const trailing = original.findLast?.(message => message.role !== "system" && message.role !== "developer")
            ?? [...original].reverse().find(message => message.role !== "system" && message.role !== "developer");
        if (trailing?.role === "tool") {
            converted.messages.push({
                role: "user",
                content: [{ type: "text", text: TOOL_CONTINUATION_PROMPT }],
                timestamp: 0,
            });
        }
        const cursorModel = toCursorModel(item);
        const requestedEffort = options.reasoningEffort;
        if (requestedEffort !== undefined
            && typeof cursorModel.thinkingLevelMap?.[requestedEffort] !== "string") {
            throw llmError(
                `Cursor model "${options.model}" does not support reasoning effort "${requestedEffort}".`,
                "UNSUPPORTED_REASONING_EFFORT",
            );
        }
        const selectionResult = modelSelection(cursorModel, requestedEffort, this.catalog);
        const wireModelId = selectionResult.wireModelId ?? options.model;
        const credential = await this.credentials.accessToken({ signal: state.signal });
        const derived = conversationIdFor(options.sessionId, converted.messages);
        const attempt = {
            accessToken: credential.token,
            messages: converted.messages,
            systemPrompt: converted.systemPrompt,
            tools: converted.tools,
            selection: selectionResult.selection,
            wireModelId,
            cursorModel,
            workspace: this.workspaceFor(options.sessionId),
            displayName: cursorModel.name,
            maxMode: selectionResult.selection.maxMode === true || this.retryState.maxModeModels.has(wireModelId),
            derivedConversationId: derived,
            conversationId: this.retryState.conversationId(derived),
            used: new Set(),
            host: null,
            transport: undefined,
        };
        attempt.host = await this.native.resolveAgentHost(attempt.accessToken, { signal: state.signal });
        state.attempt = attempt;
        for (;;) {
            try {
                state.run = await this.launchAttempt(state);
                return;
            }
            catch (error) {
                if (!(await this.retryAttempt(state, error)))
                    throw error;
            }
        }
    }

    buildNativeRequest(state) {
        const attempt = state.attempt;
        return buildRunRequest({
            messages: attempt.messages,
            systemPrompt: attempt.systemPrompt,
            tools: attempt.tools,
            selection: { ...attempt.selection, maxMode: attempt.maxMode },
            wireModelId: attempt.wireModelId,
            displayName: attempt.displayName,
            conversationId: attempt.conversationId,
            workspace: attempt.workspace,
        });
    }

    async launchAttempt(state) {
        const attempt = state.attempt;
        const built = this.buildNativeRequest(state);
        const transport = await this.native.openRun({
            accessToken: attempt.accessToken,
            firstMessage: toBinary(AgentClientMessageSchema, runRequestMessage(built.request)),
            agentUrl: attempt.host.url,
            signal: state.signal,
        });
        attempt.transport = transport.kind;
        const run = new NativeRun({
            modelId: state.options.model,
            blobs: built.blobs,
            requestContext: built.requestContext,
            toolDefinitions: built.toolDefinitions,
            holdBetweenTurns: this.config.holdRunsBetweenTurns,
        });
        run.attach(transport);
        this.activeRuns.add(run);
        return run;
    }

    async retryAttempt(state, error) {
        const attempt = state.attempt;
        if (attempt === null || attempt === undefined)
            return false;
        const { kind } = classifyFailure(error);
        if (kind === "auth") {
            if (attempt.used.has("auth"))
                return false;
            attempt.used.add("auth");
            const refreshed = await this.credentials.accessToken({ forceRefresh: true, signal: state.signal });
            if (refreshed.token === attempt.accessToken)
                return false;
            attempt.accessToken = refreshed.token;
            return true;
        }
        if (kind === "region") {
            if (attempt.used.has("region"))
                return false;
            attempt.used.add("region");
            this.native.resetTransport();
            const fresh = await this.native.resolveAgentHost(attempt.accessToken, {
                fresh: true,
                ...(state.signal ? { signal: state.signal } : {}),
            });
            if (fresh.url === attempt.host.url && attempt.transport !== "h1")
                return false;
            attempt.host = fresh;
            return true;
        }
        if (kind === "max-mode") {
            if (attempt.maxMode || attempt.used.has("max-mode"))
                return false;
            attempt.used.add("max-mode");
            attempt.maxMode = true;
            this.retryState.maxModeModels.add(attempt.wireModelId);
            return true;
        }
        if (kind === "rate-limit") {
            if (attempt.used.has("rate-limit"))
                return false;
            attempt.used.add("rate-limit");
            attempt.conversationId = this.retryState.rotate(attempt.derivedConversationId);
            return true;
        }
        return false;
    }

    emitUsage(pending, usage) {
        if (!usageHasValues(usage))
            return;
        pending.push({
            type: "usage",
            usage: {
                inputTokens: usage.inputTokens,
                outputTokens: usage.outputTokens,
                cacheReadTokens: usage.cacheReadTokens,
                cacheWriteTokens: usage.cacheWriteTokens,
                ...(usage.reasoningTokens > 0 ? { reasoningTokens: usage.reasoningTokens } : {}),
                totalTokens: usage.totalTokens,
            },
        });
    }

    async *consume(state) {
        const signal = state.signal;
        let run = state.run;
        const blocks = [];
        let current = null;
        const pending = [];
        let usage = emptyUsage();
        let sawModelUsage = false;
        let listed;
        let emitted = 0;
        let settling = false;
        let hadToolCalls = false;
        let stopForToolUse = false;

        const enqueue = chunk => pending.push(chunk);
        const drain = function* () {
            while (pending.length > 0)
                yield pending.shift();
        };
        const closeCurrent = () => {
            if (current === null)
                return;
            const block = blocks[current.index];
            if (block !== undefined)
                enqueue({ type: "block-end", index: current.index, block });
            current = null;
        };
        const appendDelta = (kind, delta) => {
            if (typeof delta !== "string" || delta.length === 0)
                return;
            if (current === null || current.kind !== kind) {
                closeCurrent();
                const index = blocks.length;
                const block = kind === "text"
                    ? { type: "text", text: "" }
                    : { type: "reasoning", text: "" };
                blocks.push(block);
                enqueue({ type: "block-start", index, blockType: kind });
                current = { kind, index };
            }
            const block = blocks[current.index];
            if (block?.type === "text") {
                block.text += delta;
                enqueue({ type: "text-delta", index: current.index, text: delta });
            }
            else if (block?.type === "reasoning") {
                block.text += delta;
                enqueue({ type: "reasoning-delta", index: current.index, text: delta });
            }
        };
        const emitToolCall = call => {
            const id = call.id;
            const name = call.name;
            const args = JSON.stringify(call.args ?? {});
            const index = blocks.length;
            const block = { type: "tool-call", id, name, arguments: args };
            blocks.push(block);
            enqueue({ type: "block-start", index, blockType: "tool-call" });
            enqueue({ type: "tool-call-delta", index, id, name, argumentsDelta: args });
            enqueue({ type: "block-end", index, block });
        };
        const finish = function* (reasonKind) {
            closeCurrent();
            if (reasonKind === "stop" && blocks.length === 0)
                throw llmError("Cursor returned an empty response.", "EMPTY_RESPONSE");
            this.emitUsage(pending, usage);
            pending.push({ type: "finish", reason: { kind: reasonKind } });
            yield* drain();
        };

        for (;;) {
            const next = await run.queue.next({
                ...(signal ? { signal } : {}),
                ...(settling && !run.handsOffTools ? { timeoutMs: this.config.toolSettleMs } : {}),
            });
            if (next.kind === "aborted")
                throw new AbortedError();
            if (next.kind === "timeout") {
                yield* finish.call(this, "tool-calls");
                return;
            }
            const event = next.value;
            if (event.type === "text") {
                appendDelta("text", event.delta);
            }
            else if (event.type === "thinking") {
                appendDelta("reasoning", event.delta);
            }
            else if (event.type === "thinking_end") {
                closeCurrent();
            }
            else if (event.type === "tool_call") {
                closeCurrent();
                emitToolCall(event.call);
                hadToolCalls = true;
                emitted += 1;
                settling = true;
                if (!run.handsOffTools && listed !== undefined && emitted >= listed)
                    stopForToolUse = true;
            }
            else if (event.type === "tools_listed") {
                listed = event.count;
                if (!run.handsOffTools && settling && emitted >= listed)
                    stopForToolUse = true;
            }
            else if (event.type === "step_started") {
                if (!settling)
                    listed = undefined;
            }
            else if (event.type === "usage") {
                sawModelUsage = true;
                addUsage(usage, event.usage);
            }
            else if (event.type === "turn_ended") {
                if (!sawModelUsage && event.usage)
                    addUsage(usage, event.usage);
                if (run.held === true && !settling) {
                    yield* finish.call(this, "stop");
                    return;
                }
            }
            else if (event.type === "finished") {
                if (event.status === "cancelled")
                    throw new Error("Cursor cancelled the run.");
                if (event.status === "error") {
                    const failure = event.error ?? new Error(event.errorMessage || "Cursor run failed.");
                    if (blocks.length === 0 && await this.retryAttempt(state, failure)) {
                        if (state.attempt !== null) {
                            this.activeRuns.delete(run);
                            await run.cancel().catch(() => {});
                            run = await this.launchAttempt(state);
                            state.run = run;
                            listed = undefined;
                            emitted = 0;
                            settling = false;
                            hadToolCalls = false;
                            stopForToolUse = false;
                            usage = emptyUsage();
                            sawModelUsage = false;
                            continue;
                        }
                    }
                    throw failure;
                }
                if (hadToolCalls) {
                    if (run.handsOffTools === true) {
                        yield* finish.call(this, "tool-calls");
                        return;
                    }
                    throw new Error("The Cursor run ended while its tool calls were still waiting for results.");
                }
                yield* finish.call(this, "stop");
                return;
            }
            yield* drain();
            if (stopForToolUse) {
                yield* finish.call(this, "tool-calls");
                return;
            }
        }
    }
}

export { convertRequest, addUsage, emptyUsage };
