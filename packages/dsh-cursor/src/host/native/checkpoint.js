import { createHash } from "node:crypto";
import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import { ConversationStateStructureSchema, } from "./gen/cursor_agent_pb.js";
/** How long a held HTTP/2 run or cached checkpoint may stay warm between Pi turns. */
export const DEFAULT_HELD_RUN_TTL_MS = 60 * 60 * 1000;
export function hashSystemPrompt(systemPrompt) {
    return createHash("sha256").update(systemPrompt).digest("hex");
}
export function mergeBlobStores(into, from) {
    for (const [key, value] of from)
        into.set(key, value);
}
export function checkpointBytes(structure) {
    return toBinary(ConversationStateStructureSchema, structure);
}
export function decodeCheckpoint(bytes) {
    return fromBinary(ConversationStateStructureSchema, bytes);
}
export function conversationStateFromCheckpoint(checkpoint, rootPromptMessagesJson) {
    const state = decodeCheckpoint(checkpoint);
    return create(ConversationStateStructureSchema, {
        ...state,
        rootPromptMessagesJson,
        mode: state.mode ?? 1,
    });
}
/** Pi sometimes sends several user turns in one request; Cursor's wire expects one message. */
export function followUpUserText(users) {
    return users
        .map((message) => {
        if (typeof message.content === "string")
            return message.content;
        return message.content
            .filter((part) => part.type === "text")
            .map((part) => part.text)
            .join("\n");
    })
        .filter((text) => text.trim())
        .join("\n\n");
}
//# sourceMappingURL=checkpoint.js.map