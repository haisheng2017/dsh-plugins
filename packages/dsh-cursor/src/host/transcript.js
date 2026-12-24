import { CUSTOM_TOOLS_SERVER } from "./config.js";
const HISTORY_TOOL_RESULT_BYTES = 8_000;
const CONTINUE_PROMPT = "Continue from where the conversation above leaves off.";
/** Cuts text to at most `maxBytes` UTF-8 bytes, on a character boundary, with a visible marker. */
export function truncateUtf8(text, maxBytes) {
    const bytes = Buffer.byteLength(text, "utf8");
    if (bytes <= maxBytes)
        return text;
    const marker = `\n\n[output truncated by DSH Cursor: ${bytes} bytes, showing the first ${maxBytes}]`;
    const budget = Math.max(0, maxBytes - Buffer.byteLength(marker, "utf8"));
    let cut = Buffer.from(text, "utf8").subarray(0, budget).toString("utf8");
    if (cut.endsWith("\uFFFD"))
        cut = cut.slice(0, -1);
    return cut + marker;
}
function contentParts(content) {
    return typeof content === "string" ? [{ type: "text", text: content }] : content;
}
function textOf(parts, imagePlaceholder) {
    return parts
        .map((part) => (part.type === "text" ? part.text : imagePlaceholder ? "[image]" : ""))
        .filter((text) => text !== "")
        .join("\n");
}
function renderAssistant(message) {
    const lines = [];
    for (const block of message.content) {
        if (block.type === "text" && block.text.trim())
            lines.push(`<assistant>\n${block.text}\n</assistant>`);
        if (block.type === "toolCall") {
            lines.push(`<tool_call name="${block.name}" id="${block.id}">\n${JSON.stringify(block.arguments)}\n</tool_call>`);
        }
    }
    return lines;
}
function renderToolResult(message) {
    const status = message.isError ? ' status="error"' : "";
    const text = truncateUtf8(textOf(message.content, true), HISTORY_TOOL_RESULT_BYTES);
    return `<tool_result name="${message.toolName}" id="${message.toolCallId}"${status}>\n${text}\n</tool_result>`;
}
/** Renders a DeepSeek Harness transcript (without system messages) as plain text for a fresh Cursor agent. */
export function renderHistory(messages) {
    const lines = [];
    for (const message of messages) {
        if (message.role === "user")
            lines.push(`<user>\n${textOf(contentParts(message.content), true)}\n</user>`);
        else if (message.role === "assistant")
            lines.push(...renderAssistant(message));
        else if (message.role === "toolResult")
            lines.push(renderToolResult(message));
    }
    return lines.join("\n\n");
}
function imagesOf(messages) {
    return messages.flatMap((message) => contentParts(message.content)
        .filter((part) => part.type === "image")
        .map((part) => ({ data: part.data, mimeType: part.mimeType })));
}
/** New user messages sent to an agent that already holds the earlier conversation. */
export function userMessagesToSdk(messages) {
    const text = messages.map((message) => textOf(contentParts(message.content), false)).join("\n\n");
    const images = imagesOf(messages);
    return { text: text || CONTINUE_PROMPT, ...(images.length > 0 ? { images } : {}) };
}
/**
 * First message for a fresh agent when the Cursor-side conversation can't be reused (first
 * turn, restart, fork, compaction, model switch, interrupted tool call): the earlier transcript
 * as context, then the trailing user messages as the actual request.
 */
export function rebuildMessage(transcript) {
    const messages = transcript.filter((message) => message.role !== "system");
    let start = messages.length;
    while (start > 0 && messages[start - 1]?.role === "user")
        start--;
    const history = messages.slice(0, start);
    const trailing = messages.slice(start);
    const request = trailing.length > 0 ? userMessagesToSdk(trailing) : { text: CONTINUE_PROMPT };
    if (history.length === 0)
        return request;
    const text = [
        "The conversation so far is reproduced below for context. Tool calls in it were already executed; do not repeat them unless needed.",
        `<conversation_history>\n${renderHistory(history)}\n</conversation_history>`,
        request.text,
    ].join("\n\n");
    return { ...request, text };
}
/** Converts a harness tool result into the custom-tool result shape the Cursor SDK expects. */
export function toolResultToSdk(message, maxBytes) {
    const text = truncateUtf8(textOf(message.content, false), maxBytes);
    const images = message.content
        .filter((part) => part.type === "image")
        .map((part) => ({ type: "image", data: part.data, mimeType: part.mimeType }));
    const content = [{ type: "text", text: text || (message.isError ? "Tool failed." : "(no output)") }];
    return { content: [...content, ...images], isError: message.isError };
}
/** JSON round-trip strips TypeBox symbols and undefined fields from tool schemas. */
export function toolInputSchema(tool) {
    const schema = JSON.parse(JSON.stringify(tool.parameters ?? {}));
    return typeof schema === "object" && schema !== null && !Array.isArray(schema)
        ? schema
        : { type: "object" };
}
/** The harness prompt plus a note on how harness tools are exposed, delivered as project rules. */
export function rulesText(systemPrompt, tools, server = CUSTOM_TOOLS_SERVER) {
    const names = tools.map((tool) => `\`${tool.name}\``).join(", ");
    const toolNote = tools.length
        ? `## Tool access\n\nYou are running as the model behind DeepSeek Harness. Cursor's built-in tools are disabled. The tools referred to above (${names}) are provided by the MCP server \`${server}\`; call them there. They run on the user's real machine, in the workspace reported to you, and the harness executes them under its own permissions.`
        : "## Tool access\n\nYou are running as the model behind DeepSeek Harness. No tools are available in this conversation; answer with text.";
    const prompt = systemPrompt.trim();
    return prompt ? `${prompt}\n\n${toolNote}\n` : `${toolNote}\n`;
}
//# sourceMappingURL=transcript.js.map
