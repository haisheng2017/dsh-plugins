import test from "node:test";
import assert from "node:assert/strict";
import { CursorAdapter, addUsage, convertRequest, emptyUsage } from "../src/host/adapter.js";
import { CursorModelCatalog } from "../src/host/catalog.js";
import { modelSelection, toCursorModel } from "../src/host/models.js";
import { toCatalogItems } from "../src/host/native/discovery.js";
import {
  CURSOR_IMAGE_VISUAL_TOKENS,
  imageRequestHandleText,
  offloadedImageText,
  textOnlyImageText,
  toolResultImageText,
} from "../src/host/images.js";

const imageRef = {
  attachmentId: "sha256:0123456789abcdef",
  mediaType: "image/png",
  bytes: 123,
  width: 64,
  height: 48,
  name: "diagram.png",
};

test("converts harness history, reminders, tools, and tool calls", () => {
  const options = {
    system: "Base system prompt",
    messages: [
      { role: "system", content: [{ type: "text", text: "Leading system prompt" }] },
      {
        role: "developer",
        content: [
          { type: "text", text: "Tool set updated" },
          { type: "tool-addition", toolName: "read_file" },
          { type: "tool-removal", toolName: "old_tool" },
        ],
      },
      {
        role: "user",
        content: [
          { type: "text", text: "Inspect this" },
          { type: "image", attachment: imageRef },
        ],
      },
      {
        role: "assistant",
        source: { kind: "model", provider: "cursor", model: "auto" },
        content: [
          { type: "reasoning", text: "private reasoning" },
          { type: "text", text: "Calling a tool" },
          { type: "tool-call", id: "call_1", name: "read_file", arguments: '{"path":"README.md"}' },
        ],
      },
      {
        role: "tool",
        source: { kind: "tool", callId: "call_1" },
        toolCallId: "call_1",
        isError: false,
        content: [{ type: "text", text: "file contents" }],
      },
      { role: "system", content: [{ type: "text", text: "Mid-turn reminder" }] },
    ],
    tools: [
      {
        name: "read_file",
        description: "Read a file",
        parameters: { type: "object", properties: { path: { type: "string" } } },
      },
      {
        name: "deferred_tool",
        description: "Not loaded yet",
        deferLoading: true,
        parameters: { type: "object", properties: {} },
      },
    ],
  };

  const converted = convertRequest(options);
  assert.equal(converted.systemPrompt, "Base system prompt\n\nLeading system prompt");
  assert.deepEqual(converted.tools.map(tool => tool.name), ["read_file"]);

  const roles = converted.messages.map(message => message.role);
  assert.deepEqual(roles, ["user", "user", "assistant", "toolResult", "user"]);

  const developerReminder = converted.messages[0];
  assert.match(developerReminder.content[0].text, /Tool set updated/);
  assert.doesNotMatch(developerReminder.content[0].text, /old_tool/);

  const user = converted.messages[1];
  assert.deepEqual(user.content, [
    { type: "text", text: "Inspect this" },
    { type: "text", text: textOnlyImageText(imageRef) },
  ]);

  const assistant = converted.messages[2];
  assert.deepEqual(assistant.content, [
    { type: "text", text: "Calling a tool" },
    { type: "toolCall", id: "call_1", name: "read_file", arguments: { path: "README.md" } },
  ]);

  const toolResult = converted.messages[3];
  assert.equal(toolResult.role, "toolResult");
  assert.equal(toolResult.toolName, "read_file");
  assert.deepEqual(toolResult.content, [{ type: "text", text: "file contents" }]);
  assert.equal(toolResult.isError, false);
  assert.match(converted.messages[4].content[0].text, /Mid-turn reminder/);
});

test("prices Cursor auto images and exposes their read-only handle", async () => {
  const adapter = new CursorAdapter({
    env: {},
    resolveAttachments: () => ({
      imageHostPath: () => "/host/attachments/image.png",
    }),
    resolveImageAccess: () => ({ readonlyPath: "/workspace/image.png" }),
  });
  try {
    const pricing = adapter.imageRequestPricing("cursor", "auto");
    assert.ok(pricing);
    const [price] = pricing.priceImages([{ type: "image", attachment: imageRef }]);
    assert.equal(price.visualTokens, CURSOR_IMAGE_VISUAL_TOKENS);
    assert.match(price.text, /Normalized copy/);
    const [offloaded] = pricing.priceImages([{ type: "image", attachment: imageRef, offloaded: true }]);
    assert.equal(offloaded.visualTokens, 0);
    assert.match(offloaded.text, /omitted/);
    assert.equal(adapter.imageRequestPricing("other", "auto"), undefined);
    assert.deepEqual(adapter.imageRequestTarget("cursor", "auto", imageRef), {
      width: 64,
      height: 48,
      maxImageBytes: 4 * 1024 * 1024,
      imageTargetBytes: 1024 * 1024,
    });
  }
  finally {
    await adapter.dispose();
  }
});

test("forwards user images only when the model declares image input", () => {
  const version = {
    attachment: imageRef,
    data: Uint8Array.from([1, 2, 3, 4]),
    mediaType: "image/png",
    bytes: 4,
    width: 64,
    height: 48,
  };
  const versions = new Map([[imageRef.attachmentId, version]]);
  const options = {
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Inspect this" },
          { type: "image", attachment: imageRef },
        ],
      },
    ],
  };
  const converted = convertRequest(options, {
    supportsImages: true,
    versions,
    access: () => ({ readonlyPath: "/workspace/diagram.png" }),
  });
  assert.deepEqual(converted.messages[0].content, [
    { type: "text", text: "Inspect this" },
    { type: "text", text: imageRequestHandleText(imageRef, version, { readonlyPath: "/workspace/diagram.png" }) },
    { type: "image", data: Buffer.from(version.data).toString("base64"), mimeType: "image/png" },
  ]);
});

test("uses readable handles for offloaded and tool-result images", () => {
  const offloaded = convertRequest({
    messages: [
      {
        role: "user",
        content: [{ type: "image", attachment: imageRef, offloaded: true }],
      },
    ],
  }, {
    supportsImages: true,
    versions: new Map(),
    access: () => ({ readonlyPath: "/workspace/diagram.png" }),
  });
  assert.deepEqual(offloaded.messages[0].content, [
    { type: "text", text: offloadedImageText(imageRef, { readonlyPath: "/workspace/diagram.png" }) },
  ]);

  const tool = convertRequest({
    messages: [
      {
        role: "tool",
        toolCallId: "call_1",
        content: [
          { type: "text", text: "screenshot" },
          { type: "image", attachment: imageRef },
        ],
      },
    ],
  }, {
    supportsImages: true,
    versions: new Map(),
    access: () => ({ readonlyPath: "/workspace/diagram.png" }),
  });
  assert.deepEqual(tool.messages[0].content, [
    { type: "text", text: "screenshot" },
    { type: "text", text: toolResultImageText(imageRef, { width: 64, height: 48 }, { readonlyPath: "/workspace/diagram.png" }) },
  ]);
});

test("reports cache reads inside Cursor input usage as disjoint buckets", () => {
  const usage = emptyUsage();
  addUsage(usage, {
    inputTokens: 4652,
    outputTokens: 38,
    cacheReadTokens: 1152,
    cacheWriteTokens: 0,
    reasoningTokens: 37,
  });
  assert.deepEqual(usage, {
    inputTokens: 3500,
    outputTokens: 38,
    cacheReadTokens: 1152,
    cacheWriteTokens: 0,
    reasoningTokens: 37,
    totalTokens: 4690,
  });
});

test("bad tool arguments replay as an empty object instead of throwing", () => {
  const converted = convertRequest({
    messages: [
      { role: "user", content: [{ type: "text", text: "hi" }] },
      {
        role: "assistant",
        content: [
          { type: "tool-call", id: "call_bad", name: "write_file", arguments: "{not json" },
        ],
      },
    ],
  });
  assert.deepEqual(converted.messages[1].content[0], {
    type: "toolCall",
    id: "call_bad",
    name: "write_file",
    arguments: {},
  });
});

test("Auto maps to Cursor's wire id default", () => {
  const item = {
    id: "auto",
    displayName: "Auto",
    parameters: [],
    variants: [{ params: [], displayName: "Auto", isDefault: true, legacySlug: "default" }],
    contextTokenLimit: 200_000,
  };
  const catalog = new Map([[item.id, item]]);
  const model = toCursorModel(item);
  const selection = modelSelection(model, undefined, { get: id => catalog.get(id) });
  assert.equal(selection.selection.id, "auto");
  assert.deepEqual(selection.selection.params, undefined);
  assert.equal(selection.wireModelId, "default");
  assert.deepEqual(model.input, ["text"]);
  assert.deepEqual(toCursorModel({ ...item, supportsImages: true }).input, ["text", "image"]);
  assert.equal(model.contextWindow, 200_000);
  assert.equal(model.maxTokens, 32_000);
});

test("Cursor catalog discovery carries per-model image capability", () => {
  const items = toCatalogItems([
    {
      name: "vision",
      clientDisplayName: "Vision",
      supportsAgent: true,
      supportsImages: true,
      contextTokenLimit: 100_000,
      variants: [],
    },
    {
      name: "text",
      clientDisplayName: "Text",
      supportsAgent: true,
      supportsImages: false,
      contextTokenLimit: 100_000,
      variants: [],
    },
  ], undefined);
  const byId = new Map(items.map(item => [item.id, item]));
  assert.equal(byId.get("vision").supportsImages, true);
  assert.equal(byId.get("text").supportsImages, false);
});

test("Cursor catalog keeps parameter labels and cost flags", () => {
  const items = toCatalogItems([
    {
      name: "grok-x",
      clientDisplayName: "Grok X",
      supportsAgent: true,
      parameterDefinitions: [
        {
          id: "fast",
          name: "Fast",
          parameterType: {
            booleanParameter: {
              values: [
                { value: "false" },
                { value: "true", displayName: "Fast\u200b\u200b", increasesModelCost: true },
              ],
            },
          },
        },
        {
          id: "context",
          name: "Context",
          parameterType: {
            enumParameter: {
              values: [
                { value: "256k", displayName: "256K" },
                { value: "500k", displayName: "500K", increasesModelCost: true },
              ],
            },
          },
        },
      ],
      variants: [],
    },
  ], undefined);
  assert.deepEqual(items[0].parameters, [
    {
      id: "fast",
      displayName: "Fast",
      values: [
        { value: "false" },
        { value: "true", label: "Fast", increasesCost: true },
      ],
    },
    {
      id: "context",
      displayName: "Context",
      values: [
        { value: "256k", label: "256K" },
        { value: "500k", label: "500K", increasesCost: true },
      ],
    },
  ]);
});

test("catalog adds Auto, caches by login, and force-refreshes", async () => {
  let calls = 0;
  const native = {
    async listModels() {
      calls += 1;
      return [{ id: "m1", displayName: "Model One", parameters: [], variants: [] }];
    },
  };
  const credentials = {
    async accessToken() {
      return { token: "token-one" };
    },
  };
  const catalog = new CursorModelCatalog({ native, credentials, ttlMs: 60_000 });
  const first = await catalog.load();
  assert.deepEqual(first.map(item => item.id), ["auto", "m1"]);
  assert.equal(catalog.get("auto").supportsImages, true);
  await catalog.load();
  assert.equal(calls, 1);
  await catalog.load({ force: true });
  assert.equal(calls, 2);
  assert.equal((await catalog.ensureItem("m1")).id, "m1");
});

test("catalog refreshes once after an authentication rejection", async () => {
  let calls = 0;
  const native = {
    async listModels(token) {
      calls += 1;
      if (calls === 1) {
        const error = new Error("rejected");
        error.status = 401;
        throw error;
      }
      assert.equal(token, "token-two");
      return [{ id: "m1", displayName: "Model One", parameters: [], variants: [] }];
    },
  };
  let forced = 0;
  const credentials = {
    async accessToken(options = {}) {
      if (options.forceRefresh === true) {
        forced += 1;
        return { token: "token-two" };
      }
      return { token: "token-one" };
    },
  };
  const catalog = new CursorModelCatalog({ native, credentials, ttlMs: 60_000 });
  const items = await catalog.load();
  assert.equal(calls, 2);
  assert.equal(forced, 1);
  assert.deepEqual(items.map(item => item.id), ["auto", "m1"]);
});
