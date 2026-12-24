export const PROVIDER_ID = "cursor";
export const PROVIDER_NAME = "Cursor";
export const API_ID = "cursor-agent";
export const BASE_URL = "https://api2.cursor.sh";
/** MCP server name under which DeepSeek Harness tools are advertised to Cursor. */
export const CUSTOM_TOOLS_SERVER = "dsh";
function intFromEnv(env, name, fallback, min) {
    const raw = env[name];
    if (raw === undefined || raw.trim() === "")
        return fallback;
    const value = Number(raw);
    if (!Number.isFinite(value))
        return fallback;
    return Math.max(min, Math.trunc(value));
}
export function loadConfig(env = process.env) {
    return {
        toolSettleMs: intFromEnv(env, "DSH_CURSOR_TOOL_SETTLE_MS", 250, 0),
        modelCacheTtlMs: intFromEnv(env, "DSH_CURSOR_MODEL_TTL_MS", 5 * 60 * 1000, 1_000),
        holdRunsBetweenTurns: env.DSH_CURSOR_HOLD_RUNS?.trim().toLowerCase() !== "0",
    };
}
//# sourceMappingURL=config.js.map
