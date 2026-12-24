import { API_ID, BASE_URL, PROVIDER_ID } from "./config.js";
const ZERO_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const DEFAULT_CONTEXT_WINDOW = 200_000;
const DEFAULT_MAX_TOKENS = 32_000;
const REASONING_PARAMETER_IDS = ["effort", "reasoning", "reasoning_effort"];
const THINKING_TOGGLE_ID = "thinking";
const LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];

export function isReasoningParameterId(id) {
    return id === THINKING_TOGGLE_ID || REASONING_PARAMETER_IDS.includes(id);
}
/** Used before the first catalog fetch (offline startup, or no key yet). */
export const BASELINE_MODEL_ITEMS = [{ id: "composer-2", displayName: "Composer 2" }];
/**
 * Encodes the Cursor parameters for one harness reasoning effort as `id=value` pairs joined by `;`.
 * The thinking-level map is kept with the model metadata so the selection stays recoverable.
 */
export function encodeParams(params) {
    return params.map((param) => `${param.id}=${param.value}`).join(";");
}
export function decodeParams(encoded) {
    return encoded
        .split(";")
        .map((pair) => pair.trim())
        .filter((pair) => pair.includes("="))
        .map((pair) => {
        const index = pair.indexOf("=");
        return { id: pair.slice(0, index), value: pair.slice(index + 1) };
    });
}
function findParameter(item, id) {
    return item.parameters?.find((parameter) => parameter.id === id);
}
function findValue(parameter, ...candidates) {
    if (!parameter)
        return undefined;
    for (const candidate of candidates) {
        const match = parameter.values.find((value) => value.value.toLowerCase() === candidate);
        if (match)
            return match.value;
    }
    return undefined;
}
function isBooleanParameter(parameter) {
    return findValue(parameter, "true") !== undefined && findValue(parameter, "false") !== undefined;
}
export function defaultParams(item) {
    const variant = item.variants?.find((entry) => entry.isDefault) ?? item.variants?.[0];
    return (variant?.params ?? []).map((param) => ({ id: param.id, value: param.value }));
}
/**
 * Maps harness reasoning effort ids onto Cursor's `effort` / `reasoning` / `reasoning_effort` values
 * and the boolean `thinking` toggle. Levels the model cannot express map to null.
 */
export function buildThinkingLevelMap(item) {
    const effort = REASONING_PARAMETER_IDS.map((id) => findParameter(item, id)).find((entry) => entry !== undefined);
    const toggleParameter = findParameter(item, THINKING_TOGGLE_ID);
    const toggle = isBooleanParameter(toggleParameter) ? toggleParameter : undefined;
    if (!effort && !toggle)
        return undefined;
    const map = {};
    for (const level of LEVELS) {
        const params = [];
        if (level === "off") {
            const offValue = findValue(effort, "none", "off");
            if (toggle)
                params.push({ id: toggle.id, value: findValue(toggle, "false") });
            else if (effort && offValue)
                params.push({ id: effort.id, value: offValue });
            map.off = params.length > 0 ? encodeParams(params) : null;
            continue;
        }
        if (toggle)
            params.push({ id: toggle.id, value: findValue(toggle, "true") });
        if (effort) {
            const value = level === "xhigh" ? findValue(effort, "xhigh", "extra-high") : findValue(effort, level);
            if (value === undefined) {
                map[level] = null;
                continue;
            }
            params.push({ id: effort.id, value });
        }
        else if (level !== "high") {
            // A bare on/off toggle exposes a single "on" level.
            map[level] = null;
            continue;
        }
        map[level] = encodeParams(params);
    }
    return map;
}
export function parseContextWindow(value) {
    if (!value)
        return undefined;
    const match = /^(\d+(?:\.\d+)?)\s*([km])?$/i.exec(value.trim());
    if (!match)
        return undefined;
    const amount = Number(match[1]);
    const unit = match[2]?.toLowerCase();
    const multiplier = unit === "m" ? 1_000_000 : unit === "k" ? 1_000 : 1;
    const result = Math.round(amount * multiplier);
    return Number.isFinite(result) && result > 0 ? result : undefined;
}
export function toCursorModel(item) {
    const thinkingLevelMap = buildThinkingLevelMap(item);
    const contextParam = defaultParams(item).find((param) => param.id === "context")?.value;
    const contextWindow = parseContextWindow(contextParam) ?? item.contextTokenLimit ?? DEFAULT_CONTEXT_WINDOW;
    return {
        id: item.id,
        name: item.displayName || item.id,
        api: API_ID,
        provider: PROVIDER_ID,
        baseUrl: BASE_URL,
        input: item.supportsImages === true ? ["text", "image"] : ["text"],
        cost: { ...ZERO_COST },
        reasoning: thinkingLevelMap !== undefined,
        ...(thinkingLevelMap ? { thinkingLevelMap } : {}),
        contextWindow,
        maxTokens: Math.min(DEFAULT_MAX_TOKENS, contextWindow),
    };
}
/** Catalog entries seen in this process, keyed by model id, for default variant parameters. */
export class ModelCatalog {
    #items = new Map();
    update(items) {
        for (const item of items)
            this.#items.set(item.id, item);
    }
    get(id) {
        return this.#items.get(id);
    }
    get size() {
        return this.#items.size;
    }
}
/**
 * Builds the Cursor model selection: the catalog's default variant, overridden by the parameters
 * encoded for an explicitly requested reasoning effort. Without one the provider default is used.
 */
export function modelSelection(model, reasoning, catalog) {
    const item = catalog?.get(model.id);
    const params = new Map();
    for (const param of item ? defaultParams(item) : [])
        params.set(param.id, param.value);
    const level = reasoning;
    const encoded = level === undefined ? undefined : model.thinkingLevelMap?.[level];
    if (typeof encoded === "string") {
        for (const param of decodeParams(encoded))
            params.set(param.id, param.value);
    }
    const list = [...params].map(([id, value]) => ({ id, value }));
    const variant = item?.variants?.find((entry) => entry.params.length === list.length && entry.params.every((param) => params.get(param.id) === param.value));
    const selection = {
        id: model.id,
        ...(list.length > 0 ? { params: list } : {}),
        ...(variant?.isMaxMode ? { maxMode: true } : {}),
    };
    // Cursor's own Run takes the variant's wire id, falling back to the default variant's.
    const defaultVariant = item?.variants?.find((entry) => entry.isDefault) ?? item?.variants?.[0];
    const wireModelId = variant?.legacySlug ?? defaultVariant?.legacySlug;
    return {
        selection,
        ...(typeof encoded === "string" ? { providerThinkingLevel: level } : {}),
        ...(wireModelId ? { wireModelId } : {}),
    };
}
//# sourceMappingURL=models.js.map
