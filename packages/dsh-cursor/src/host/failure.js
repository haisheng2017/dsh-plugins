const REGION = /\bregion\b|UNSUPPORTED_REGION/i;
const MAX_MODE = /max[ _-]?mode[ _-]?required|requires max mode|MAX_MODE_REQUIRED/i;
const CONTEXT_OVERFLOW = /CONVERSATION_TOO_LONG|(?:prompt|input|conversation|request|messages?|context) (?:is )?too long|context (?:length|window)|too many tokens|maximum context|exceeds? (?:the )?(?:model'?s )?context/i;
/** Plan quota: a new conversation won't help, unlike a transient `resource_exhausted`. */
const USAGE_LIMIT = /USAGE_LIMIT|USAGE_PRICING_REQUIRED|usage limit|not included in your|quota/i;
function fields(error) {
    const record = error;
    return {
        message: error instanceof Error ? error.message : typeof record?.message === "string" ? record.message : String(error),
        ...(typeof record?.status === "number" ? { status: record.status } : {}),
        ...(typeof record?.code === "string" ? { code: record.code } : {}),
        ...(typeof record?.cursorError === "string" ? { cursorError: record.cursorError } : {}),
    };
}
export function classifyFailure(error) {
    const { message, status, code, cursorError } = fields(error);
    const text = `${cursorError ?? ""} ${message}`;
    const kind = REGION.test(text)
        ? "region"
        : MAX_MODE.test(text)
            ? "max-mode"
            : CONTEXT_OVERFLOW.test(text)
                ? "context-overflow"
                : status === 401 || code === "unauthenticated"
                    ? "auth"
                    : USAGE_LIMIT.test(text)
                        ? "usage-limit"
                        : status === 429 || code === "resource_exhausted"
                            ? "rate-limit"
                            : status === 403 || code === "permission_denied"
                                ? "auth"
                                : "other";
    return { kind, status, message };
}
//# sourceMappingURL=failure.js.map