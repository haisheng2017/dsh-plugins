/**
 * Cursor request-image policy and model-facing handles.
 *
 * The DSH attachment service owns the durable normalized image. This module
 * chooses the request projection Cursor receives and keeps the textual handles
 * deterministic across runs and tool-call continuations.
 */

/** Request images are bounded to a 2048px edge and a 4 MiB hard encoded size. */
export const CURSOR_IMAGE_MAX_EDGE = 2048;
export const CURSOR_IMAGE_MAX_BYTES = 4 * 1024 * 1024;
export const CURSOR_IMAGE_TARGET_BYTES = 1024 * 1024;

/**
 * A route-independent rough visual-token estimate, matching the DSH pi-ai
 * heuristic. Cursor reports the exact prompt usage after the request.
 */
export const CURSOR_IMAGE_VISUAL_TOKENS = 1372;

function digest(ref) {
    const raw = String(ref?.attachmentId ?? "");
    return raw.startsWith("sha256:") ? raw.slice(7, 15) : raw.slice(0, 8);
}

function extension(mediaType) {
    switch (mediaType) {
        case "image/png": return ".png";
        case "image/jpeg": return ".jpg";
        case "image/webp": return ".webp";
        case "image/gif": return ".gif";
        default: return "";
    }
}

function imageIdentity(ref) {
    if (ref?.name === undefined)
        return String(ref?.attachmentId ?? "unknown image");
    return `${JSON.stringify(ref.name)} (${String(ref.attachmentId ?? "unknown")})`;
}

/** Route-owned target for one normalized attachment. */
export function imageTargetFor(ref) {
    const width = Number.isInteger(ref?.width) && ref.width > 0 ? ref.width : CURSOR_IMAGE_MAX_EDGE;
    const height = Number.isInteger(ref?.height) && ref.height > 0 ? ref.height : CURSOR_IMAGE_MAX_EDGE;
    return {
        width: Math.min(width, CURSOR_IMAGE_MAX_EDGE),
        height: Math.min(height, CURSOR_IMAGE_MAX_EDGE),
        maxImageBytes: CURSOR_IMAGE_MAX_BYTES,
        imageTargetBytes: CURSOR_IMAGE_TARGET_BYTES,
    };
}

function normalizedAccessText(ref, access) {
    const mediaType = ref?.mediaType ?? "image";
    return ` Normalized copy (read-only; may be resized or re-encoded): ${JSON.stringify(access.readonlyPath)} (${ref?.width ?? "?"}x${ref?.height ?? "?"}px, ${mediaType}).`
        + " Source dimensions, format, and byte size may differ."
        + ` Copy to a writable path ending in ${extension(mediaType) || "an image extension"} before editing.`;
}

/** Stable model-facing handle sent beside a native Cursor image. */
export function imageRequestHandleText(ref, version, access) {
    const preview = `Image ${imageIdentity(ref)}; request preview ${version.width}x${version.height}px.`;
    if (access === undefined)
        return `${preview} It may be resized or re-encoded; source dimensions, format, and byte size may differ.`;
    return preview + normalizedAccessText(ref, access);
}

/** Stable text for an image the model may not receive natively. */
export function textOnlyImageText(ref) {
    return `[image omitted because this model accepts text only; attachment sha256:${digest(ref)}]`;
}

/** Stable placeholder for an image marked offloaded by DeepSeek Harness. */
export function offloadedImageText(ref, access) {
    const identity = `image omitted to fit request image limits; ${imageIdentity(ref)}.`;
    if (access === undefined)
        return `[${identity} No local normalized image path is available; ask the user to attach it again if needed.]`;
    return `[${identity}${normalizedAccessText(ref, access)}]`;
}

function nonUserImageText(ref, version, access, place) {
    const preview = `image ${imageIdentity(ref)} (request preview ${version.width}x${version.height}px)`;
    const reason = ` Cursor's agent protocol accepts images from user messages only, so this ${place} image is not attached directly.`;
    return `[${preview}.${reason}${access === undefined ? " No local normalized image path is available; ask the user to attach it again if needed." : normalizedAccessText(ref, access)}]`;
}

/**
 * Cursor's historical tool-result shape carries text only. Keep an image
 * returned by a tool accessible through the normalized read-only path.
 */
export function toolResultImageText(ref, version, access) {
    return nonUserImageText(ref, version, access, "tool-result");
}

/** An assistant-history image cannot be replayed as a Cursor assistant image. */
export function assistantImageText(ref, version, access) {
    return nonUserImageText(ref, version, access, "assistant-history");
}
