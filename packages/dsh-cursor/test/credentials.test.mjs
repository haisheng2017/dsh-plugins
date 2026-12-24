import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CursorCredentialStore } from "../src/host/credentials.js";

function jwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.signature`;
}

async function tempCursorHome() {
  const root = await mkdtemp(join(tmpdir(), "dsh-cursor-test-"));
  const home = join(root, ".cursor");
  await mkdir(home, { recursive: true });
  return { root, home };
}

test("no file login with a file-only store reports signed out", async () => {
  const { root, home } = await tempCursorHome();
  try {
    const store = new CursorCredentialStore({
      env: { DSH_CURSOR_HOME: home, AGENT_CLI_CREDENTIAL_STORE: "file" },
      home: root,
      platform: "linux",
    });
    assert.equal(await store.read(), null);
    const status = await store.status();
    assert.equal(status.loggedIn, false);
    assert.equal(status.source, null);
    assert.equal(status.problem, "not_logged_in");
  }
  finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("reads the local file login, email, source, and expiry", async () => {
  const { root, home } = await tempCursorHome();
  try {
    const exp = Math.floor(Date.now() / 1000) + 86_400;
    const token = jwt({ sub: "user_1", exp, type: "session" });
    const refresh = jwt({ sub: "user_1", exp: exp + 86_400, type: "refresh" });
    await writeFile(join(home, "auth.json"), JSON.stringify({ accessToken: token, refreshToken: refresh }));
    await writeFile(join(home, "cli-config.json"), JSON.stringify({
      authInfo: { email: "cursor@example.com" },
    }));
    const store = new CursorCredentialStore({
      env: { DSH_CURSOR_HOME: home, AGENT_CLI_CREDENTIAL_STORE: "file" },
      home: root,
      platform: "linux",
    });
    const current = await store.read();
    assert.equal(current.source, "file");
    assert.equal(current.accessToken, token);
    assert.equal(current.dpopBound, false);
    const status = await store.status();
    assert.equal(status.loggedIn, true);
    assert.equal(status.source, "file");
    assert.equal(status.email, "cursor@example.com");
    assert.equal(status.expiresAt, new Date(exp * 1000).toISOString());
    assert.equal(status.expired, false);
    assert.equal((await store.accessToken()).token, token);
  }
  finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("reports an expired access token before any provider request", async () => {
  const { root, home } = await tempCursorHome();
  try {
    const exp = Math.floor(Date.now() / 1000) - 60;
    const token = jwt({ sub: "user_1", exp, type: "session" });
    await writeFile(join(home, "auth.json"), JSON.stringify({ accessToken: token }));
    const store = new CursorCredentialStore({
      env: { DSH_CURSOR_HOME: home, AGENT_CLI_CREDENTIAL_STORE: "file" },
      home: root,
      platform: "linux",
    });
    const status = await store.status();
    assert.equal(status.loggedIn, true);
    assert.equal(status.expired, true);
    assert.equal(status.refreshable, false);
  }
  finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("marks a DPoP-bound login and still reports its source", async () => {
  const { root, home } = await tempCursorHome();
  try {
    const exp = Math.floor(Date.now() / 1000) + 86_400;
    const token = jwt({ sub: "user_1", exp });
    await writeFile(join(home, "auth.json"), JSON.stringify({
      accessToken: token,
      refreshToken: "session_rt_example",
      dpopKey: { kind: "hardware-p256" },
    }));
    const store = new CursorCredentialStore({
      env: { DSH_CURSOR_HOME: home, AGENT_CLI_CREDENTIAL_STORE: "file" },
      home: root,
      platform: "linux",
    });
    const status = await store.status();
    assert.equal(status.loggedIn, true);
    assert.equal(status.dpopBound, true);
    assert.match(status.hint, /DPoP/i);
  }
  finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("environment tokens override the local store", async () => {
  const { root, home } = await tempCursorHome();
  try {
    const token = jwt({ sub: "user_1", exp: Math.floor(Date.now() / 1000) + 86_400 });
    const store = new CursorCredentialStore({
      env: {
        DSH_CURSOR_HOME: home,
        AGENT_CLI_CREDENTIAL_STORE: "file",
        CURSOR_ACCESS_TOKEN: token,
      },
      home: root,
      platform: "linux",
    });
    const current = await store.read();
    assert.equal(current.source, "environment");
    assert.equal(current.accessToken, token);
    assert.equal((await store.accessToken()).token, token);
  }
  finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a stored API key is rejected instead of being sent as a session token", async () => {
  const { root, home } = await tempCursorHome();
  try {
    await writeFile(join(home, "auth.json"), JSON.stringify({ accessToken: "crsr_this_is_an_api_key" }));
    const store = new CursorCredentialStore({
      env: { DSH_CURSOR_HOME: home, AGENT_CLI_CREDENTIAL_STORE: "file" },
      home: root,
      platform: "linux",
    });
    await assert.rejects(
      () => store.read(),
      error => error.code === "INVALID_CREDENTIAL",
    );
    const status = await store.status();
    assert.equal(status.loggedIn, false);
    assert.equal(status.problem, "invalid_credential");
  }
  finally {
    await rm(root, { recursive: true, force: true });
  }
});
