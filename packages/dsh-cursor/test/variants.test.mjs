import test from "node:test";
import assert from "node:assert/strict";
import { toCatalogItems } from "../src/host/native/discovery.js";
import { modelSelection, toCursorModel } from "../src/host/models.js";
import { flattenModelVariants } from "../src/host/variants.js";

function rawGrok() {
  const variants = [];
  for (const context of ["256k", "500k"]) {
    for (const fast of ["true", "false"]) {
      for (const effort of ["low", "medium", "high", "xhigh"]) {
        variants.push({
          parameterValues: [
            { id: "context", value: context },
            { id: "reasoning_effort", value: effort },
            { id: "fast", value: fast },
          ],
          isDefaultNonMaxConfig: context === "256k" && fast === "true" && effort === "high",
          legacySlug: `grok-4.7-${effort}${fast === "true" ? "-fast" : ""}-${context}`,
        });
      }
    }
  }
  return {
    name: "grok-4.7",
    clientDisplayName: "Grok 4.7",
    supportsAgent: true,
    supportsImages: false,
    contextTokenLimit: 256_000,
    parameterDefinitions: [
      {
        id: "context",
        name: "Context",
        parameterType: {
          enumParameter: {
            values: [
              { value: "256k", displayName: "256K" },
              { value: "500k", displayName: "500K" },
            ],
          },
        },
      },
      {
        id: "reasoning_effort",
        name: "Reasoning",
        parameterType: {
          enumParameter: {
            values: ["low", "medium", "high", "xhigh"].map(value => ({ value })),
          },
        },
      },
      {
        id: "fast",
        name: "Fast",
        parameterType: {
          booleanParameter: {
            values: [
              { value: "false" },
              { value: "true", displayName: "Fast", increasesModelCost: true },
            ],
          },
        },
      },
    ],
    variants,
  };
}

test("flattens non-reasoning parameters while keeping the base id for Cursor's default", () => {
  const items = toCatalogItems([rawGrok()], undefined);
  const byId = new Map(items.map(item => [item.id, item]));
  assert.deepEqual([...byId.keys()].sort(), [
    "grok-4.7",
    "grok-4.7[context=256k,fast=false]",
    "grok-4.7[context=500k,fast=false]",
    "grok-4.7[context=500k,fast=true]",
  ]);
  assert.equal(byId.get("grok-4.7").displayName, "Grok 4.7 · Fast · 256K");
  assert.equal(byId.get("grok-4.7[context=256k,fast=false]").displayName, "Grok 4.7 · Standard · 256K");
  assert.equal(byId.get("grok-4.7[context=500k,fast=false]").displayName, "Grok 4.7 · Standard · 500K");
  assert.equal(byId.get("grok-4.7[context=500k,fast=true]").displayName, "Grok 4.7 · Fast · 500K");

  for (const item of items) {
    const defaults = item.variants.filter(variant => variant.isDefault === true);
    assert.equal(defaults.length, 1);
    const params = new Map(defaults[0].params.map(param => [param.id, param.value]));
    assert.equal(params.get("reasoning_effort"), "high");
    assert.equal(item.variants.length, 4);
  }
  const base = byId.get("grok-4.7");
  assert.deepEqual(base.variants.find(variant => variant.isDefault).params, [
    { id: "context", value: "256k" },
    { id: "reasoning_effort", value: "high" },
    { id: "fast", value: "true" },
  ]);
  assert.equal(toCursorModel(base).contextWindow, 256_000);
  assert.equal(
    toCursorModel(byId.get("grok-4.7[context=500k,fast=true]")).contextWindow,
    500_000,
  );
});

test("a flat variant still uses DSH's reasoning effort against only its own variant group", () => {
  const items = toCatalogItems([rawGrok()], undefined);
  const byId = new Map(items.map(item => [item.id, item]));
  const item = byId.get("grok-4.7[context=500k,fast=true]");
  const selection = modelSelection(
    toCursorModel(item),
    "medium",
    { get: id => byId.get(id) },
  );
  assert.equal(selection.wireModelId, "grok-4.7-medium-fast-500k");
  assert.deepEqual(selection.selection.params, [
    { id: "context", value: "500k" },
    { id: "reasoning_effort", value: "medium" },
    { id: "fast", value: "true" },
  ]);
});

test("leaves models without non-reasoning parameters as single entries", () => {
  const item = {
    id: "deepseek",
    displayName: "DeepSeek",
    parameters: [
      {
        id: "reasoning_effort",
        displayName: "Reasoning",
        values: [{ value: "low" }, { value: "high" }],
      },
    ],
    variants: [
      {
        params: [{ id: "reasoning_effort", value: "low" }],
        legacySlug: "deepseek-low",
      },
      {
        params: [{ id: "reasoning_effort", value: "high" }],
        isDefault: true,
        legacySlug: "deepseek-high",
      },
    ],
  };
  const flat = flattenModelVariants([item]);
  assert.equal(flat.length, 1);
  assert.equal(flat[0], item);
  assert.equal(flat[0].id, "deepseek");
});
