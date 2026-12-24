import { randomUUID } from "node:crypto";
import { errorFromHttp } from "./connect.js";
export const CURSOR_API_URL = "https://api2.cursor.sh";
export const RUN_PATH = "/agent.v1.AgentService/Run";
export const RUN_SSE_PATH = "/agent.v1.AgentService/RunSSE";
export const BIDI_APPEND_PATH = "/aiserver.v1.BidiService/BidiAppend";
export const AVAILABLE_MODELS_PATH = "/aiserver.v1.AiService/AvailableModels";
export const USABLE_MODELS_PATH = "/agent.v1.AgentService/GetUsableModels";
export const GET_ME_PATH = "/aiserver.v1.DashboardService/GetMe";
export const SERVER_CONFIG_PATH = "/aiserver.v1.ServerConfigService/GetServerConfig";
/**
 * Cursor gates protocol features on the announced CLI build, so this must track a released
 * `cursor-agent` version. Override with DSH_CURSOR_CLIENT_VERSION when Cursor rejects it.
 */
export const DEFAULT_CLIENT_VERSION = "cli-2026.12.23-045d656";
/** Disables Cursor's own tools so only MCP calls (harness tools) reach the client. */
export const ALLOWED_TOOLS_HEADER = "x-cursor-agent-allowed-tools";
export const ALLOWED_TOOLS = "mcp_tool_call,get_mcp_tools_tool_call";
const trimUrl = (url) => url.replace(/\/+$/, "");
export function wireConfig(env = process.env) {
    return {
        baseUrl: trimUrl(env.DSH_CURSOR_API_BASE_URL || env.PI_CURSOR_API_BASE_URL || CURSOR_API_URL),
        ...(env.DSH_CURSOR_AGENT_BASE_URL || env.PI_CURSOR_AGENT_BASE_URL
            ? { agentBaseUrl: trimUrl(env.DSH_CURSOR_AGENT_BASE_URL || env.PI_CURSOR_AGENT_BASE_URL) }
            : {}),
        clientVersion: env.DSH_CURSOR_CLIENT_VERSION || env.PI_CURSOR_CLIENT_VERSION || DEFAULT_CLIENT_VERSION,
    };
}
export function clientHeaders(accessToken, wire) {
    return {
        authorization: `Bearer ${accessToken}`,
        "connect-protocol-version": "1",
        "x-cursor-client-type": "cli",
        "x-cursor-client-version": wire.clientVersion,
        "x-ghost-mode": "true",
        ...(wire.userAgent ? { "user-agent": wire.userAgent } : {}),
    };
}
export function runHeaders(accessToken, wire, requestId = randomUUID()) {
    return {
        ...clientHeaders(accessToken, wire),
        "content-type": "application/connect+proto",
        "x-request-id": requestId,
        [ALLOWED_TOOLS_HEADER]: ALLOWED_TOOLS,
    };
}
/** Unary Connect call with a JSON body. */
export async function unaryJson(path, accessToken, wire, body, options = {}) {
    const deadline = AbortSignal.timeout(options.timeoutMs ?? 15_000);
    const response = await (options.fetch ?? fetch)(`${wire.baseUrl}${path}`, {
        method: "POST",
        headers: { ...clientHeaders(accessToken, wire), "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: options.signal ? AbortSignal.any([options.signal, deadline]) : deadline,
    });
    const text = await response.text();
    if (!response.ok)
        throw errorFromHttp(response.status, text);
    return (text ? JSON.parse(text) : {});
}
//# sourceMappingURL=wire.js.map
