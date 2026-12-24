import test from "node:test";
import assert from "node:assert/strict";
import { cursorFailure, credentialFailure } from "../src/host/errors.js";

test("maps plan-restricted models to a stable unsupported-model failure", () => {
  const error = Object.assign(new Error("Model unavailable on Free: Free includes Grok 4.6."), { status: 429 });
  const failure = cursorFailure(error);
  assert.equal(failure.code, "MODEL_UNSUPPORTED");
  assert.equal(failure.failure.code, "MODEL_UNSUPPORTED");
  assert.equal(failure.failure.status, 429);
  assert.match(failure.message, /not available on this plan/);
});

test("maps authentication and true rate limits separately", () => {
  const auth = Object.assign(new Error("token expired"), { status: 401 });
  assert.equal(cursorFailure(auth).code, "AUTH");

  const limited = Object.assign(new Error("too many requests"), { status: 429 });
  assert.equal(cursorFailure(limited).code, "RATE_LIMIT");
  assert.equal(cursorFailure(limited).failure.status, 429);
});

test("maps Cursor context overflow to the harness compaction code", () => {
  const overflow = Object.assign(new Error("The conversation is too long for this model's context window"), { status: 400 });
  assert.equal(cursorFailure(overflow).code, "CONTEXT_WINDOW_EXCEEDED");
});

test("explains how to recover from a client-version rejection", () => {
  const error = Object.assign(new Error("Unsupported client version cli-2026.12.23-045d656"), { status: 400 });
  const failure = cursorFailure(error);
  assert.equal(failure.code, "CLIENT_UPGRADE_REQUIRED");
  assert.match(failure.message, /DSH_CURSOR_CLIENT_VERSION/);
});

test("keeps a missing-login credential failure actionable", () => {
  const error = Object.assign(new Error("No Cursor login was found."), {
    name: "CursorCredentialError",
    code: "ACCOUNT_SIGN_IN_REQUIRED",
  });
  const failure = credentialFailure(error);
  assert.equal(failure.code, "ACCOUNT_SIGN_IN_REQUIRED");
  assert.equal(failure.failure.code, "ACCOUNT_SIGN_IN_REQUIRED");
  assert.match(failure.message, /No Cursor login/);
});
