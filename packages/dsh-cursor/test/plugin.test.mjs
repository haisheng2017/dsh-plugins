import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import { apply, CHANNEL } from "../index.js";

function saveEnv(names) {
  return Object.fromEntries(names.map(name => [name, process.env[name]]));
}

function restoreEnv(saved) {
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

test("registers the Cursor provider and owner-only RPC, and reports a signed-out state", async () => {
  const root = await mkdtemp(join(tmpdir(), "dsh-cursor-plugin-test-"));
  const home = join(root, ".cursor");
  await mkdir(home, { recursive: true });
  const saved = saveEnv([
    "DSH_CURSOR_HOME",
    "AGENT_CLI_CREDENTIAL_STORE",
    "CURSOR_ACCESS_TOKEN",
    "CURSOR_REFRESH_TOKEN",
    "CURSOR_DPOP_KEY",
  ]);
  process.env.DSH_CURSOR_HOME = home;
  process.env.AGENT_CLI_CREDENTIAL_STORE = "file";
  delete process.env.CURSOR_ACCESS_TOKEN;
  delete process.env.CURSOR_REFRESH_TOKEN;
  delete process.env.CURSOR_DPOP_KEY;
  try {
    let adapter;
    let providerList;
    let registeredChannel;
    let rpcHandler;
    let disposer;
    const ctx = {
      llm: {
        registerAdapter(providers, value) {
          providerList = providers;
          adapter = value;
          return () => {};
        },
        listProviders() {
          return [{ id: "cursor", name: "Cursor" }];
        },
      },
      connection: {
        rpc: {
          handle(channel, handler) {
            registeredChannel = channel;
            rpcHandler = handler;
          },
        },
      },
      webServer: {},
      get(name) {
        return this[name];
      },
      inject(_names, callback) {
        callback(this);
      },
      effect(fn) {
        disposer = fn();
        return disposer;
      },
    };
    apply(ctx);
    assert.equal(registeredChannel, CHANNEL);
    assert.deepEqual(providerList, ["cursor"]);
    assert.equal(typeof adapter.listModels, "function");
    assert.equal(typeof adapter.stream, "function");
    assert.equal(typeof adapter.resolveModel, "function");

    const signal = new AbortController().signal;
    const denied = await rpcHandler("state", {}, signal, { principal: { kind: "reader" } });
    assert.equal(denied.ok, false);
    assert.equal(denied.error.code, "cursor/forbidden");

    const state = await rpcHandler("state", {}, signal, { principal: { kind: "owner" } });
    assert.equal(state.ok, true);
    assert.equal(state.value.loggedIn, false);
    assert.equal(state.value.problem, "not_logged_in");
    assert.deepEqual(state.value.models, []);
    assert.equal(state.value.usage, null);
    assert.equal(state.value.providerRegistered, true);
    assert.match(state.value.clientVersion, /^cli-/);

    const refreshed = await rpcHandler("refresh", {}, signal, { principal: { kind: "owner" } });
    assert.equal(refreshed.ok, true);
    assert.equal(refreshed.value.loggedIn, false);

    const unknownDefault = await rpcHandler("default", { model: "does-not-exist" }, signal, {
      principal: { kind: "owner" },
    });
    assert.equal(unknownDefault.ok, false);
    assert.equal(unknownDefault.error.code, "cursor/unknown-model");

    if (typeof disposer === "function") await disposer();
  }
  finally {
    restoreEnv(saved);
    await rm(root, { recursive: true, force: true });
  }
});

test("client bundle registers the sidebar and main panel without importing Harness Client packages", async () => {
  const client = await readFile(new URL("../client.js", import.meta.url), "utf8");
  assert.match(client, /window\.__ModuleLoader__\.load/);
  assert.match(client, /id: '@haisheng2017\/dsh-cursor'/);
  assert.match(client, /name: 'main'/);
  assert.match(client, /name: 'sidebar\.panellist'/);
  assert.doesNotMatch(client, /require\(['"]@deepseek-ai\//);
  assert.doesNotMatch(client, /document\.body/);
});

test("Chinese and English UI dictionaries have the same keys", async () => {
  const source = await readFile(new URL("../src/client/10-i18n.js", import.meta.url), "utf8");
  const context = { CUR: {} };
  vm.runInNewContext(`${source}\nthis.__dicts = CUR.dicts`, context);
  const en = Object.keys(context.__dicts.en).sort();
  const zh = Object.keys(context.__dicts.zh).sort();
  assert.deepEqual(zh, en);
  for (const locale of ["en", "zh"]) {
    for (const value of Object.values(context.__dicts[locale])) {
      assert.equal(typeof value, "string");
      assert.notEqual(value.trim(), "");
    }
  }
});
