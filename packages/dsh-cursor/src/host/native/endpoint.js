import { createHash } from "node:crypto";
import { SERVER_CONFIG_PATH, unaryJson } from "./wire.js";
const LISTED_TTL_MS = 10 * 60_000;
/** A failed or empty lookup is retried sooner than a listed host is refreshed. */
const MISS_TTL_MS = 60_000;
const LOOKUP_TIMEOUT_MS = 10_000;
function usableUrl(value) {
    if (typeof value !== "string")
        return undefined;
    try {
        const url = new URL(value);
        return (url.protocol === "https:" || url.protocol === "http:") && url.host ? value.replace(/\/+$/, "") : undefined;
    }
    catch {
        return undefined;
    }
}
/**
 * Finds the HTTP/2 agent host Cursor assigns an account (`ServerConfigService/GetServerConfig`),
 * cached per token. Falls back to the API host when Cursor lists none or the lookup fails.
 */
export class AgentHostResolver {
    #wire;
    #fetch;
    #cache = new Map();
    constructor(wire, fetchImpl) {
        this.#wire = wire;
        this.#fetch = fetchImpl;
    }
    /**
     * `fresh` skips the cache (after a region error). A fresh lookup that finds nothing keeps the
     * host already known rather than dropping back to the fallback.
     */
    async resolve(accessToken, options = {}) {
        if (this.#wire.agentBaseUrl)
            return { url: this.#wire.agentBaseUrl, source: "override" };
        const key = createHash("sha256").update(accessToken).digest("hex");
        const cached = this.#cache.get(key);
        if (!options.fresh && cached && Date.now() < cached.expires)
            return { url: cached.url, source: cached.source };
        let listed;
        try {
            const config = await unaryJson(SERVER_CONFIG_PATH, accessToken, this.#wire, {}, {
                timeoutMs: LOOKUP_TIMEOUT_MS,
                ...(options.signal ? { signal: options.signal } : {}),
                ...(this.#fetch ? { fetch: this.#fetch } : {}),
            });
            listed = usableUrl(config.agentUrlConfig?.agentUrl) ?? usableUrl(config.agentUrlConfig?.agentnUrl);
        }
        catch (error) {
            options.signal?.throwIfAborted();
            void error;
        }
        if (!listed && options.fresh && cached?.source === "server-config")
            return { url: cached.url, source: cached.source };
        const host = listed ? { url: listed, source: "server-config" } : { url: this.#wire.baseUrl, source: "fallback" };
        this.#cache.set(key, { ...host, expires: Date.now() + (listed ? LISTED_TTL_MS : MISS_TTL_MS) });
        return host;
    }
    clear() {
        this.#cache.clear();
    }
}
//# sourceMappingURL=endpoint.js.map