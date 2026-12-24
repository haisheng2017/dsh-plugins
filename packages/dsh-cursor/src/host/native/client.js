import { fetchNativeModels } from "./discovery.js";
import { AgentHostResolver } from "./endpoint.js";
import { RunOpener } from "./transport.js";
import { runHeaders, wireConfig } from "./wire.js";

function transportMode(env) {
    const mode = (env.DSH_CURSOR_TRANSPORT || env.PI_CURSOR_TRANSPORT)?.trim().toLowerCase();
    return mode === "h1" || mode === "h2" ? mode : "auto";
}

/** Build the account-protocol client. `userAgent` identifies DeepSeek Harness on every request. */
export function createNativeClient(env = process.env, options = {}) {
    const wire = {
        ...wireConfig(env),
        ...(options.userAgent ? { userAgent: options.userAgent } : {}),
    };
    const opener = new RunOpener(transportMode(env));
    const hosts = new AgentHostResolver(wire);
    return {
        wire,
        oauth: { wire },
        resolveAgentHost: (accessToken, options) => hosts.resolve(accessToken, options),
        openRun: ({ accessToken, firstMessage, agentUrl, signal }) => opener.open({
            baseUrl: agentUrl,
            // RunSSE and BidiAppend are served by the API host.
            fallbackBaseUrl: wire.baseUrl,
            headers: runHeaders(accessToken, wire),
            firstMessage,
            ...(signal ? { signal } : {}),
        }),
        resetTransport: () => opener.resetFallback(),
        listModels: (accessToken, signal) => fetchNativeModels(accessToken, wire, signal ? { signal } : {}),
    };
}
