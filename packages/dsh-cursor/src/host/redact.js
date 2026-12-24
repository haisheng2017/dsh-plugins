/**
 * Removes known credential material from diagnostic text before it is attached
 * to an error or returned to the panel, and bounds the diagnostic's size.
 */
export function redactSecrets(text, secrets, limit = 512) {
    let result = typeof text === "string" ? text : String(text ?? "");
    const unique = [...new Set((secrets ?? []).filter(secret =>
        typeof secret === "string" && secret.length > 0))];
    unique.sort((left, right) => right.length - left.length);
    for (const secret of unique)
        result = result.split(secret).join("[redacted]");
    return limit > 0 ? result.slice(0, limit) : result;
}
