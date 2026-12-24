/**
 * Connect streaming envelopes: 1 flag byte, a 4-byte big-endian length, then the payload.
 * Flag bit 0x02 marks the end-of-stream frame, whose payload is JSON carrying an optional error.
 */
const END_STREAM_FLAG = 0x02;
const HEADER_BYTES = 5;
export function encodeFrame(payload, flags = 0) {
    const frame = new Uint8Array(HEADER_BYTES + payload.byteLength);
    frame[0] = flags;
    new DataView(frame.buffer).setUint32(1, payload.byteLength, false);
    frame.set(payload, HEADER_BYTES);
    return frame;
}
export function encodeEndFrame(json) {
    return encodeFrame(new TextEncoder().encode(JSON.stringify(json)), END_STREAM_FLAG);
}
/** Splits a byte stream into frames; chunks may cut frames anywhere. */
export class FrameParser {
    #buffer = new Uint8Array(0);
    push(chunk) {
        const merged = new Uint8Array(this.#buffer.byteLength + chunk.byteLength);
        merged.set(this.#buffer, 0);
        merged.set(chunk, this.#buffer.byteLength);
        const frames = [];
        let offset = 0;
        while (merged.byteLength - offset >= HEADER_BYTES) {
            const flags = merged[offset] ?? 0;
            const length = new DataView(merged.buffer, merged.byteOffset + offset + 1, 4).getUint32(0, false);
            if (merged.byteLength - offset - HEADER_BYTES < length)
                break;
            const start = offset + HEADER_BYTES;
            frames.push({ end: (flags & END_STREAM_FLAG) !== 0, data: merged.slice(start, start + length) });
            offset = start + length;
        }
        this.#buffer = merged.slice(offset);
        return frames;
    }
    get pendingBytes() {
        return this.#buffer.byteLength;
    }
}
const CODE_TO_STATUS = {
    canceled: 499,
    invalid_argument: 400,
    deadline_exceeded: 504,
    not_found: 404,
    already_exists: 409,
    permission_denied: 403,
    resource_exhausted: 429,
    failed_precondition: 412,
    aborted: 409,
    out_of_range: 400,
    unimplemented: 501,
    internal: 500,
    unavailable: 503,
    data_loss: 500,
    unauthenticated: 401,
};
/** A Connect or HTTP failure with the HTTP-ish status Pi's error handling understands. */
export class ConnectError extends Error {
    code;
    status;
    /** Cursor's own error name from the error details, such as `ERROR_UNSUPPORTED_REGION`. */
    cursorError;
    constructor(code, message, status, cursorError) {
        super(message);
        this.name = "ConnectError";
        this.code = code;
        this.status = status ?? CODE_TO_STATUS[code] ?? 500;
        this.cursorError = cursorError;
    }
}
/** Cursor puts the readable reason in `details[].debug`; the top-level message is often just "Error". */
function describeDetails(record) {
    for (const detail of record.details ?? []) {
        const debug = detail.debug;
        const title = typeof debug?.details?.title === "string" ? debug.details.title : undefined;
        const text = typeof debug?.details?.detail === "string" ? debug.details.detail : undefined;
        const code = typeof debug?.error === "string" ? debug.error : undefined;
        const summary = [title, text].filter(Boolean).join(": ");
        if (!summary && !code)
            continue;
        return {
            message: code ? `${summary || code}${summary ? ` (${code})` : ""}` : summary,
            ...(code ? { cursorError: code } : {}),
        };
    }
    return {};
}
function errorFromJson(value, fallbackStatus) {
    const record = (value?.error ?? value);
    if (typeof record?.code !== "string")
        return undefined;
    const plain = typeof record.message === "string" && record.message && record.message !== "Error" ? record.message : undefined;
    const details = describeDetails(record);
    return new ConnectError(record.code, details.message ?? plain ?? record.code, fallbackStatus && fallbackStatus >= 400 ? fallbackStatus : undefined, details.cursorError);
}
/** The error an end-of-stream frame reports, or undefined for a clean end. */
export function parseEndStream(data) {
    if (data.byteLength === 0)
        return undefined;
    let json;
    try {
        json = JSON.parse(new TextDecoder().decode(data));
    }
    catch {
        return new ConnectError("internal", "Cursor sent an unreadable end-of-stream frame");
    }
    return json.error ? errorFromJson(json) : undefined;
}
/** Error for a non-2xx HTTP response, using the Connect error body when there is one. */
export function errorFromHttp(status, body) {
    try {
        const parsed = errorFromJson(JSON.parse(body), status);
        if (parsed)
            return parsed;
    }
    catch {
        // Not JSON.
    }
    const code = Object.entries(CODE_TO_STATUS).find(([, value]) => value === status)?.[0] ?? "unknown";
    return new ConnectError(code, body.trim() || `HTTP ${status}`, status);
}
//# sourceMappingURL=connect.js.map