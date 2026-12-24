import { isReasoningParameterId } from "./models.js";

const FIXED_PARAMETER_PRIORITY = ["fast", "context"];

function fixedParams(variant) {
    return (variant.params ?? []).filter(param =>
        typeof param?.id === "string"
        && typeof param?.value === "string"
        && !isReasoningParameterId(param.id));
}

function canonicalKey(params) {
    return [...params]
        .sort((left, right) => left.id.localeCompare(right.id))
        .map(param => `${param.id}=${param.value}`)
        .join(",");
}

function reasoningKey(variant) {
    const params = (variant.params ?? []).filter(param =>
        typeof param?.id === "string"
        && typeof param?.value === "string"
        && isReasoningParameterId(param.id));
    return canonicalKey(params);
}

function parameterOf(item, id) {
    return item.parameters?.find(parameter => parameter.id === id);
}

function valueLabel(item, id, value) {
    const parameter = parameterOf(item, id);
    const entry = parameter?.values?.find(candidate => candidate.value === value);
    if (typeof entry?.label === "string" && entry.label !== "")
        return entry.label;
    if (id === "fast")
        return value === "false" ? "Standard" : "Fast";
    const hasTrue = parameter?.values?.some(candidate => candidate.value === "true") === true;
    const hasFalse = parameter?.values?.some(candidate => candidate.value === "false") === true;
    if (hasTrue && hasFalse)
        return value === "true" ? "On" : "Off";
    return value;
}

function fixedLabel(item, fixed) {
    const values = new Map(fixed.map(param => [param.id, param.value]));
    const labels = [];
    for (const id of FIXED_PARAMETER_PRIORITY) {
        if (!values.has(id))
            continue;
        const value = values.get(id);
        values.delete(id);
        if (id === "fast" || id === "context")
            labels.push(valueLabel(item, id, value));
        else
            labels.push(`${parameterOf(item, id)?.displayName || id}: ${valueLabel(item, id, value)}`);
    }
    for (const [id, value] of values) {
        if (id === "fast" || id === "context")
            labels.push(valueLabel(item, id, value));
        else
            labels.push(`${parameterOf(item, id)?.displayName || id}: ${valueLabel(item, id, value)}`);
    }
    return labels;
}

function flatDisplayName(item, fixed) {
    const base = item.displayName || item.id;
    const labels = fixedLabel(item, fixed);
    return labels.length > 0 ? `${base} · ${labels.join(" · ")}` : base;
}

/**
 * Turns Cursor's parameter variants into independent flat model entries. Every
 * non-reasoning parameter combination becomes a model; reasoning parameters
 * remain selectable through DSH's own reasoning-effort control.
 *
 * The model id for the variant Cursor marks as default stays the original base
 * id, so existing sessions keep working; other combinations get a deterministic
 * `base[param=value,...]` id.
 */
export function flattenModelVariants(items) {
    const flat = [];
    for (const item of items) {
        if (!Array.isArray(item.variants) || item.variants.length === 0) {
            flat.push(item);
            continue;
        }
        const groups = new Map();
        for (const variant of item.variants) {
            const fixed = fixedParams(variant);
            const key = canonicalKey(fixed);
            let group = groups.get(key);
            if (group === undefined) {
                group = { key, fixed, variants: [] };
                groups.set(key, group);
            }
            group.variants.push(variant);
        }
        if (![...groups.values()].some(group => group.fixed.length > 0)) {
            flat.push(item);
            continue;
        }
        const baseDefault = item.variants.find(variant => variant.isDefault === true) ?? item.variants[0];
        const baseKey = canonicalKey(fixedParams(baseDefault));
        const baseReasoning = reasoningKey(baseDefault);
        for (const group of groups.values()) {
            const isBaseGroup = group.key === baseKey;
            let chosen = isBaseGroup ? baseDefault : undefined;
            if (chosen === undefined || !group.variants.includes(chosen))
                chosen = group.variants.find(variant => reasoningKey(variant) === baseReasoning);
            if (chosen === undefined)
                chosen = group.variants.find(variant => variant.isDefault === true) ?? group.variants[0];
            const variants = group.variants.map(variant => {
                const { isDefault: _default, ...rest } = variant;
                return variant === chosen ? { ...rest, isDefault: true } : rest;
            });
            flat.push({
                ...item,
                id: isBaseGroup ? item.id : `${item.id}[${group.key}]`,
                displayName: flatDisplayName(item, group.fixed),
                variants,
            });
        }
    }
    return flat;
}
