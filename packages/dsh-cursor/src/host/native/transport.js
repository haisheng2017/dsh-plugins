import http2 from "node:http2";
import { create, toBinary } from "@bufbuild/protobuf";
import { AsyncQueue } from "../async-queue.js";
import { ConnectError, encodeFrame, errorFromHttp, FrameParser } from "./connect.js";
import { BidiAppendRequestSchema, BidiRequestIdSchema } from "./gen/cursor_agent_pb.js";
import { BIDI_APPEND_PATH, RUN_PATH, RUN_SSE_PATH } from "./wire.js";
/** HTTP/2 itself failed (no ALPN, proxy, timeout), as opposed to Cursor answering with an error. */
export class TransportUnavailableError extends Error {
    constructor(message, options) {
        super(message, options);
        this.name = "TransportUnavailableError";
    }
}
const H2_RESPONSE_TIMEOUT_MS = 15_000;
const H1_STICKY_MS = 10 * 60_000;
const APPEND_TIMEOUT_MS = 60_000;
function isTransportFailure(error) {
    const code = String(error?.code ?? "");
    const text = `${code} ${error?.message ?? ""}`;
    return code.startsWith("ERR_HTTP2") || /alpn|h2 is not supported|nghttp2|protocol error/i.test(text);
}
function abortError() {
    return new ConnectError("canceled", "Request was aborted");
}
export function openHttp2Run(input, connect = http2.connect) {
    return new Promise((resolve, reject) => {
        if (input.signal?.aborted)
            return reject(abortError());
        const url = new URL(input.baseUrl);
        const events = new AsyncQueue();
        const parser = new FrameParser();
        let session;
        try {
            session = connect(url.origin);
        }
        catch (error) {
            return reject(new TransportUnavailableError(String(error.message ?? error), { cause: error }));
        }
        let opened = false;
        let closed = false;
        let status = 0;
        let errorBody = "";
        const cleanup = () => {
            clearTimeout(timer);
            input.signal?.removeEventListener("abort", onAbort);
        };
        const fail = (error) => {
            if (!opened) {
                opened = true;
                cleanup();
                session.destroy();
                reject(error instanceof ConnectError || !isTransportFailure(error)
                    ? error
                    : new TransportUnavailableError(error.message, { cause: error }));
            }
            else if (!closed) {
                events.push({ type: "error", error });
            }
        };
        const onAbort = () => fail(abortError());
        const timer = setTimeout(() => fail(new TransportUnavailableError(`No HTTP/2 response from Cursor in ${H2_RESPONSE_TIMEOUT_MS / 1000}s`)), H2_RESPONSE_TIMEOUT_MS);
        input.signal?.addEventListener("abort", onAbort, { once: true });
        session.on("error", fail);
        const request = session.request({
            ":method": "POST",
            ":path": url.pathname.replace(/\/+$/, "") + RUN_PATH,
            ...input.headers,
            te: "trailers",
        });
        const transport = {
            kind: "h2",
            events,
            write(message) {
                if (!closed && !request.writableEnded && !request.destroyed)
                    request.write(encodeFrame(message));
            },
            close() {
                if (closed)
                    return;
                closed = true;
                cleanup();
                try {
                    request.close(http2.constants.NGHTTP2_CANCEL);
                }
                catch {
                    // Already closed.
                }
                session.close();
            },
        };
        request.on("error", fail);
        request.on("response", (headers) => {
            status = Number(headers[":status"]);
            if (status === 200) {
                opened = true;
                cleanup();
                resolve(transport);
            }
        });
        request.on("data", (chunk) => {
            if (status !== 200) {
                errorBody += chunk.toString("utf8");
                return;
            }
            for (const frame of parser.push(chunk))
                events.push({ type: "frame", frame });
        });
        request.on("trailers", (trailers) => {
            const grpcStatus = trailers["grpc-status"];
            if (grpcStatus && grpcStatus !== "0") {
                events.push({
                    type: "error",
                    error: new ConnectError("unknown", String(trailers["grpc-message"] ?? `gRPC status ${grpcStatus}`)),
                });
            }
        });
        request.on("end", () => {
            if (status !== 200 && !opened)
                fail(errorFromHttp(status || 502, errorBody));
            else if (!closed)
                events.push({ type: "end" });
        });
        request.on("close", () => {
            if (!opened)
                fail(new TransportUnavailableError("The HTTP/2 stream closed before Cursor answered"));
            else if (!closed)
                events.push({ type: "end" });
        });
        request.write(encodeFrame(input.firstMessage));
    });
}
/**
 * The HTTP/1.1 variant: the server stream is `RunSSE`, and every client message, the run
 * request included, is a separate unary `BidiAppend` call numbered in order.
 */
export function openHttp1Run(input, fetchImpl = fetch) {
    return new Promise((resolve, reject) => {
        if (input.signal?.aborted)
            return reject(abortError());
        const controller = new AbortController();
        const signal = input.signal ? AbortSignal.any([input.signal, controller.signal]) : controller.signal;
        const requestId = create(BidiRequestIdSchema, { requestId: input.headers["x-request-id"] ?? "" });
        const events = new AsyncQueue();
        let seqno = 0n;
        let appends = Promise.resolve();
        let opened = false;
        let closed = false;
        const fail = (error) => {
            if (!opened) {
                opened = true;
                controller.abort();
                reject(error);
            }
            else if (!closed) {
                events.push({ type: "error", error });
            }
        };
        const append = async (message, number) => {
            if (closed)
                return;
            const body = toBinary(BidiAppendRequestSchema, create(BidiAppendRequestSchema, { requestId, appendSeqno: number, dataBinary: message }));
            const response = await fetchImpl(`${input.baseUrl}${BIDI_APPEND_PATH}`, {
                method: "POST",
                headers: { ...input.headers, "content-type": "application/proto" },
                body,
                signal: AbortSignal.any([signal, AbortSignal.timeout(APPEND_TIMEOUT_MS)]),
            });
            if (!response.ok)
                throw errorFromHttp(response.status, await response.text().catch(() => ""));
            await response.arrayBuffer().catch(() => undefined);
        };
        const transport = {
            kind: "h1",
            events,
            write(message) {
                if (closed)
                    return;
                const number = seqno++;
                appends = appends.then(() => append(message, number)).catch((error) => {
                    if (!closed && !signal.aborted)
                        fail(error);
                });
            },
            close() {
                if (closed)
                    return;
                closed = true;
                controller.abort();
            },
        };
        void (async () => {
            try {
                const response = await fetchImpl(`${input.baseUrl}${RUN_SSE_PATH}`, {
                    method: "POST",
                    headers: { ...input.headers, "x-cursor-streaming": "true", "accept-encoding": "identity" },
                    body: encodeFrame(toBinary(BidiRequestIdSchema, requestId)),
                    signal,
                });
                if (!response.ok)
                    throw errorFromHttp(response.status, await response.text().catch(() => ""));
                if (!response.body)
                    throw new ConnectError("internal", "Cursor RunSSE returned no body");
                opened = true;
                resolve(transport);
                const parser = new FrameParser();
                for await (const chunk of response.body) {
                    if (closed)
                        return;
                    for (const frame of parser.push(chunk))
                        events.push({ type: "frame", frame });
                }
                if (!closed)
                    events.push({ type: "end" });
            }
            catch (error) {
                if (closed)
                    return;
                fail(signal.aborted && input.signal?.aborted ? abortError() : error);
            }
        })();
        transport.write(input.firstMessage);
    });
}
/**
 * Opens a Run over HTTP/2, falling back to RunSSE + BidiAppend when HTTP/2 is unavailable
 * (and staying on HTTP/1.1 for a while after that).
 */
export class RunOpener {
    #h1Until = 0;
    #mode;
    #openH2;
    #openH1;
    constructor(mode = "auto", impl = {}) {
        this.#mode = mode;
        this.#openH2 = impl.openH2 ?? ((input) => openHttp2Run(input));
        this.#openH1 = impl.openH1 ?? ((input) => openHttp1Run(input));
    }
    async open(input) {
        const h1Input = input.fallbackBaseUrl ? { ...input, baseUrl: input.fallbackBaseUrl } : input;
        if (this.#mode === "h1" || (this.#mode === "auto" && Date.now() < this.#h1Until))
            return this.#openH1(h1Input);
        try {
            return await this.#openH2(input);
        }
        catch (error) {
            if (this.#mode === "h2" || !(error instanceof TransportUnavailableError))
                throw error;
            this.#h1Until = Date.now() + H1_STICKY_MS;
            return this.#openH1(h1Input);
        }
    }
    /** Tries HTTP/2 again on the next open (after a region error moved the account's host). */
    resetFallback() {
        this.#h1Until = 0;
    }
}
//# sourceMappingURL=transport.js.map
