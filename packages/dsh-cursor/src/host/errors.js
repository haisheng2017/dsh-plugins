import { classifyFailure } from "./failure.js";

const LOGIN_HINT = "Run `cursor-agent login` in a terminal, then refresh Cursor in the sidebar.";

function buildFailure(message, code, extra = {}) {
    const failure = { message, code };
    if (Number.isInteger(extra.status) && extra.status >= 100 && extra.status <= 599)
        failure.status = extra.status;
    if (Number.isFinite(extra.retryAfterMs) && extra.retryAfterMs > 0)
        failure.providerRetryAfterMs = extra.retryAfterMs;
    return failure;
}

/** An Error carrying the serialized failure both DSH's runtime and cross-package readers trust. */
export function llmError(message, code, extra = {}, cause) {
    const failure = buildFailure(message, code, extra);
    const error = new Error(failure.message, cause === undefined ? undefined : { cause });
    error.name = "LlmError";
    error.code = failure.code;
    error.failure = Object.freeze(failure);
    return error;
}

/** Translate a credential failure into the harness's stable failure vocabulary. */
export function credentialFailure(error) {
    if (error && typeof error === "object" && typeof error.code === "string") {
        if (error.code === "ACCOUNT_SIGN_IN_REQUIRED" || error.code === "AUTH" || error.code === "INVALID_CREDENTIAL") {
            return llmError(error.message || "Cursor login is unavailable.", error.code, {}, error);
        }
    }
    return llmError(
        `Could not read the Cursor login: ${error instanceof Error ? error.message : String(error)}. ${LOGIN_HINT}`,
        "ACCOUNT_SIGN_IN_REQUIRED",
        {},
        error,
    );
}

/** Classify one Cursor protocol/tool error for DSH, preserving useful HTTP status facts. */
export function cursorFailure(error) {
    const { kind, status, message } = classifyFailure(error);
    const detail = message || "Cursor request failed";
    if (/client version|unsupported[- ]client|upgrade (?:the )?cursor|update (?:the )?cursor/i.test(detail)) {
        return llmError(
            `Cursor rejected the announced client version (${detail}). Set DSH_CURSOR_CLIENT_VERSION to a current cursor-agent build and try again.`,
            "CLIENT_UPGRADE_REQUIRED",
            { status },
            error,
        );
    }
    if (/model unavailable|not available on (?:the )?(?:free|current) plan|not included in (?:your|the) plan|plan_required/i.test(detail)
        && !/rate limit/i.test(detail)) {
        return llmError(`Cursor model is not available on this plan (${detail}).`, "MODEL_UNSUPPORTED", { status }, error);
    }
    switch (kind) {
        case "context-overflow":
            return llmError(`Cursor: context window exceeded (${detail})`, "CONTEXT_WINDOW_EXCEEDED", { status }, error);
        case "region":
            return llmError(`Cursor does not serve this account in this region (${detail}).`, "UNKNOWN", { status }, error);
        case "max-mode":
            return llmError(`Cursor requires Max Mode for this model (${detail}).`, "MODEL_UNSUPPORTED", { status }, error);
        case "auth":
            return llmError(`Cursor rejected the login (${detail}). ${LOGIN_HINT}`, "AUTH", { status }, error);
        case "usage-limit":
            return llmError(`Cursor usage limit reached (${detail}).`, "QUOTA", { status }, error);
        case "rate-limit":
            return llmError(`Cursor rate limit (${detail}).`, "RATE_LIMIT", { status: status ?? 429, retryAfterMs: extractRetryAfterMs(error) }, error);
        default: {
            const code = status !== undefined && status >= 100 && status <= 599 ? `HTTP_${status}` : "UNKNOWN";
            const text = status !== undefined
                ? `Cursor error (${status}): ${detail}`
                : `Cursor error: ${detail}`;
            return llmError(text, code, { status }, error);
        }
    }
}

function extractRetryAfterMs(error) {
    if (!error || typeof error !== "object")
        return undefined;
    const direct = error.retryAfterMs ?? error.retryAfter ?? error.providerRetryAfterMs;
    if (typeof direct === "number" && Number.isFinite(direct) && direct > 0)
        return direct;
    if (typeof direct === "string") {
        const seconds = Number(direct);
        if (Number.isFinite(seconds) && seconds > 0)
            return seconds * 1000;
    }
    return undefined;
}
