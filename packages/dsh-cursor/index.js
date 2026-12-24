/**
 * Host half of the Cursor subscription plugin.
 *
 * It registers the `cursor` LLM provider, which speaks Cursor's reverse-engineered agent
 * protocol directly with the login cursor-agent stored locally, and serves one owner-only RPC
 * channel for the left-sidebar panel. Credentials never cross the RPC boundary.
 */
import { CursorAdapter } from "./src/host/adapter.js";
import { PROVIDER_ID } from "./src/host/config.js";
import { toCursorModel } from "./src/host/models.js";
import { CursorAccountUsage } from "./src/host/usage.js";

export const name = "cursor";
export const CHANNEL = "/cursor";

function messageOf(error) {
    return error instanceof Error ? error.message : String(error);
}

function failure(code, message) {
    return { ok: false, error: { code, message, details: {} } };
}

function codedError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
}

function modelView(item) {
    const model = toCursorModel(item);
    return {
        id: item.id,
        name: item.displayName || item.id,
        contextWindow: model.contextWindow,
        maxTokens: model.maxTokens,
    };
}

function sourceLabel(source) {
    switch (source) {
        case "keychain":
            return "macOS Keychain";
        case "file":
            return "~/.cursor/auth.json";
        case "environment":
            return "CURSOR_ACCESS_TOKEN";
        default:
            return null;
    }
}

/**
 * Mount the Host plugin.
 * @param ctx - Cordis Host context.
 */
export function apply(ctx) {
    const adapter = new CursorAdapter({
        env: process.env,
        workspaceFor(sessionId) {
            try {
                const agent = ctx.get("agents")?.get(sessionId);
                const workingDirectory = ctx.get("workingDirectory");
                if (agent !== undefined && workingDirectory !== undefined) {
                    const directory = workingDirectory.get(agent.session);
                    if (typeof directory === "string" && directory.length > 0)
                        return directory;
                }
                if (typeof workingDirectory?.defaultDirectory === "string" && workingDirectory.defaultDirectory.length > 0)
                    return workingDirectory.defaultDirectory;
            }
            catch {
                // A helper call may have no live Agent; the process directory is the safe fallback.
            }
            return process.cwd();
        },
        resolveAttachments: () => ctx.get("attachments"),
        resolveImageAccess(attachments, ref) {
            try {
                const hostPath = attachments?.imageHostPath?.(ref);
                if (hostPath === undefined)
                    return undefined;
                const readonlyPath = ctx.get("fs")?.processPathFromHostPath?.(hostPath);
                return readonlyPath === undefined ? undefined : { readonlyPath };
            }
            catch {
                return undefined;
            }
        },
    });
    const accountUsage = new CursorAccountUsage({
        credentials: adapter.credentials,
        wire: adapter.native.wire,
    });

    ctx.inject(["llm"], (scope) => {
        scope.llm.registerAdapter([PROVIDER_ID], adapter);
    });

    ctx.effect(() => () => adapter.dispose(), "cursor: dispose Cursor client");

    const statePayload = async (signal, force) => {
        let status = await adapter.credentials.status();
        let catalogError = null;
        let usage = null;
        let usageTask = null;
        if (status.loggedIn) {
            usageTask = accountUsage.read({ force, signal }).catch(error => {
                if (signal?.aborted)
                    return { aborted: true, error };
                return {
                    available: false,
                    plan: null,
                    merged: null,
                    period: null,
                    onDemand: null,
                    events: null,
                    problems: [{ source: "usage", message: messageOf(error) }],
                    fetchedAt: new Date().toISOString(),
                };
            });
            try {
                await adapter.refreshCatalog({ force, signal });
                status = await adapter.credentials.status();
            }
            catch (error) {
                if (signal?.aborted)
                    throw error;
                catalogError = messageOf(error);
                if (error?.name === "CursorCredentialError") {
                    const hint = messageOf(error);
                    const problem = error?.code === "INVALID_CREDENTIAL"
                        ? "invalid_credential"
                        : /expired/i.test(hint)
                            ? "expired"
                            : "credential_unavailable";
                    status = {
                        ...status,
                        loggedIn: false,
                        expired: problem === "expired",
                        refreshable: false,
                        problem,
                        hint,
                    };
                }
            }
            if (status.loggedIn) {
                const result = await usageTask;
                if (result?.aborted === true)
                    throw result.error;
                usage = result;
            }
        }
        const loaded = adapter.catalog.loadedAt > 0;
        const models = status.loggedIn && loaded ? adapter.catalog.list().map(modelView) : [];
        const llm = ctx.get("llm");
        const providerRegistered = llm === undefined
            ? false
            : llm.listProviders().some(provider => provider.id === PROVIDER_ID);
        let defaultSelection = null;
        try {
            const current = ctx.get("agentDefaultModel")?.currentSelection?.();
            if (current && typeof current === "object") {
                defaultSelection = {
                    provider: current.provider,
                    model: current.model,
                    ...(typeof current.reasoningEffort === "string" ? { reasoningEffort: current.reasoningEffort } : {}),
                };
            }
        }
        catch {
            // The default-model service is optional in minimal compositions.
        }
        return {
            loggedIn: status.loggedIn,
            email: status.email,
            source: status.source,
            sourceLabel: sourceLabel(status.source),
            expiresAt: status.expiresAt,
            expired: status.expired === true,
            dpopBound: status.dpopBound,
            hint: status.hint,
            refreshable: status.refreshable === true,
            problem: status.problem ?? null,
            models,
            modelCount: models.length,
            catalogError,
            providerRegistered,
            clientVersion: adapter.native.wire.clientVersion,
            checkedAt: new Date().toISOString(),
            defaultSelection,
            usage,
            persistenceWarning: adapter.credentials.persistenceWarning(),
        };
    };

    const handler = async (endpoint, payload, signal, peer) => {
        if (peer?.principal?.kind !== "owner") {
            return failure("cursor/forbidden", "The Cursor panel is available to the owner only.");
        }
        try {
            signal?.throwIfAborted?.();
            if (endpoint === "state" || endpoint === "refresh") {
                return { ok: true, value: await statePayload(signal, endpoint === "refresh" || payload?.force === true) };
            }
            if (endpoint === "default") {
                const model = typeof payload?.model === "string" ? payload.model.trim() : "";
                if (model === "")
                    throw codedError("cursor/invalid-model", "A model id is required.");
                if (adapter.catalog.get(model) === undefined)
                    throw codedError("cursor/unknown-model", `Cursor does not list the model "${model}".`);
                const service = ctx.get("agentDefaultModel");
                if (service === undefined || typeof service.saveSelection !== "function")
                    throw codedError("cursor/unavailable", "The default-model service is not mounted in this profile.");
                await service.saveSelection({ provider: PROVIDER_ID, model });
                const saved = service.currentSelection?.();
                if (saved?.provider !== PROVIDER_ID || saved?.model !== model) {
                    throw codedError(
                        "cursor/default-not-saved",
                        "The default model could not be saved in this profile.",
                    );
                }
                return { ok: true, value: await statePayload(signal, false) };
            }
            if (endpoint === "test") {
                const model = typeof payload?.model === "string" && payload.model.trim() !== ""
                    ? payload.model.trim()
                    : "auto";
                const prompt = typeof payload?.prompt === "string" && payload.prompt.trim() !== ""
                    ? payload.prompt.trim().slice(0, 4_000)
                    : "Reply with exactly: OK";
                const llm = ctx.get("llm");
                if (llm === undefined)
                    throw codedError("cursor/unavailable", "The LLM service is not mounted in this profile.");
                const timeout = AbortSignal.timeout(60_000);
                const requestSignal = signal === undefined ? timeout : AbortSignal.any([signal, timeout]);
                const text = new Map();
                const reasoning = new Map();
                let usage;
                let finish;
                for await (const chunk of llm.stream({
                    provider: PROVIDER_ID,
                    model,
                    system: "You are a concise assistant. Reply to the user directly.",
                    messages: [{ role: "user", content: [{ type: "text", text: prompt }] }],
                    signal: requestSignal,
                })) {
                    if (chunk.type === "text-delta") {
                        text.set(chunk.index, (text.get(chunk.index) ?? "") + chunk.text);
                    }
                    else if (chunk.type === "reasoning-delta") {
                        reasoning.set(chunk.index, (reasoning.get(chunk.index) ?? "") + chunk.text);
                    }
                    else if (chunk.type === "usage") {
                        usage = chunk.usage;
                    }
                    else if (chunk.type === "finish") {
                        finish = chunk.reason;
                    }
                }
                if (finish?.kind === "error" || finish?.kind === "aborted")
                    throw codedError(finish.failure.code ?? "cursor/test-failed", finish.failure.message);
                return {
                    ok: true,
                    value: {
                        model,
                        text: [...text.entries()].sort((a, b) => a[0] - b[0]).map(([, value]) => value).join("\n"),
                        reasoning: [...reasoning.entries()].sort((a, b) => a[0] - b[0]).map(([, value]) => value).join("\n"),
                        ...(usage === undefined ? {} : { usage }),
                        finish: finish?.kind ?? "stop",
                    },
                };
            }
            return failure("cursor/not-found", `Unknown Cursor endpoint: ${String(endpoint)}`);
        }
        catch (error) {
            if (signal?.aborted)
                throw error;
            const code = typeof error?.code === "string"
                ? error.code
                : typeof error?.failure?.code === "string"
                    ? error.failure.code
                    : "cursor/request-failed";
            return failure(code, messageOf(error));
        }
    };

    ctx.inject(["connection", "webServer"], (scope) => {
        scope.connection.rpc.handle(CHANNEL, handler);
    });
}
