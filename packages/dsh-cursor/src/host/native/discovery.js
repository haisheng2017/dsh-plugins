import { AVAILABLE_MODELS_PATH, USABLE_MODELS_PATH, unaryJson } from "./wire.js";
import { flattenModelVariants } from "../variants.js";
const clean = (text) => (text ?? "").replaceAll("\u200b", "").replace(/\s+/g, " ").trim();
function parameterValues(definition) {
    const type = definition.parameterType ?? {};
    const values = type.enumParameter?.values ?? type.booleanParameter?.values;
    if (values?.length) {
        return values.flatMap((value) => {
            if (typeof value.value !== "string")
                return [];
            const label = clean(value.displayName);
            return [{
                value: value.value,
                ...(label ? { label } : {}),
                ...(value.increasesModelCost === true ? { increasesCost: true } : {}),
            }];
        });
    }
    return type.booleanParameter ? [{ value: "false" }, { value: "true" }] : [];
}
function parameters(model) {
    return (model.parameterDefinitions ?? [])
        .filter((definition) => typeof definition.id === "string")
        .map((definition) => {
        const label = clean(definition.name ?? definition.displayName);
        return {
            id: definition.id,
            ...(label ? { displayName: label } : {}),
            values: parameterValues(definition),
        };
    });
}
/**
 * Converts Cursor's model picker (`AiService/AvailableModels`) into catalog entries, keeping
 * only agent-capable models and, when the account's usable list is known, the variants the
 * account is actually served.
 */
export function toCatalogItems(available, usable) {
    const items = [];
    for (const model of available) {
        if (!model.name || model.isHidden || model.isChatOnly || model.supportsAgent === false)
            continue;
        let variants = (model.variants ?? []).map((variant) => ({
            params: (variant.parameterValues ?? []).flatMap((param) => typeof param.id === "string" && typeof param.value === "string" ? [{ id: param.id, value: param.value }] : []),
            displayName: clean(variant.displayName) || clean(model.clientDisplayName) || model.name || "",
            ...(variant.isDefaultNonMaxConfig ? { isDefault: true } : {}),
            ...(variant.isMaxMode || model.supportsNonMaxMode === false ? { isMaxMode: true } : {}),
            ...(variant.legacySlug ? { legacySlug: variant.legacySlug } : {}),
        }));
        if (!variants.some((variant) => variant.isDefault)) {
            const fallback = (model.variants ?? []).findIndex((variant) => variant.isDefaultMaxConfig);
            const target = variants[fallback >= 0 ? fallback : 0];
            if (target)
                Object.assign(target, { isDefault: true });
        }
        if (usable) {
            const served = variants.filter((variant) => !variant.legacySlug || usable.has(variant.legacySlug));
            const anyServed = served.some((variant) => variant.legacySlug);
            if (anyServed)
                variants = served;
            else if (!usable.has(model.name) && variants.some((variant) => variant.legacySlug))
                continue;
        }
        const limit = model.supportsNonMaxMode === false ? model.contextTokenLimitForMaxMode : model.contextTokenLimit;
        items.push({
            id: model.name,
            displayName: clean(model.clientDisplayName) || model.name,
            parameters: parameters(model),
            variants,
            supportsImages: model.supportsImages === true,
            ...(limit && limit > 0 ? { contextTokenLimit: limit } : {}),
        });
    }
    return flattenModelVariants(items).sort((a, b) => a.id.localeCompare(b.id));
}
/** Cursor's model catalog for a session token: AvailableModels narrowed by GetUsableModels. */
export async function fetchNativeModels(accessToken, wire, options = {}) {
    const [available, usable] = await Promise.all([
        unaryJson(AVAILABLE_MODELS_PATH, accessToken, wire, { useModelParameters: true, doNotUseMarkdown: true, includeLongContextModels: true }, { ...options, timeoutMs: 30_000 }).catch((error) => ({ error })),
        unaryJson(USABLE_MODELS_PATH, accessToken, wire, {}, { ...options, timeoutMs: 10_000 }).catch((error) => ({ error })),
    ]);
    const usableModels = "error" in usable ? undefined : (usable.models ?? []);
    const usableIds = usableModels
        ? new Set(usableModels.flatMap((model) => [model.modelId, model.displayModelId]).filter((id) => !!id))
        : undefined;
    if (!("error" in available) && available.models?.length) {
        return toCatalogItems(available.models, usableIds?.size ? usableIds : undefined);
    }
    if (usableModels?.length) {
        return usableModels
            .filter((model) => !!model.modelId)
            .map((model) => ({
            id: model.modelId,
            displayName: clean(model.displayName) || model.modelId,
            supportsImages: model.supportsImages === true,
        }));
    }
    throw "error" in available ? available.error : "error" in usable ? usable.error : new Error("Cursor listed no models");
}
//# sourceMappingURL=discovery.js.map
