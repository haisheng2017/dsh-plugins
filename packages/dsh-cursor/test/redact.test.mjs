import test from "node:test";
import assert from "node:assert/strict";
import { keychainFailureMessage } from "../src/host/credentials.js";
import { redactSecrets } from "../src/host/redact.js";

test("redacts overlapping secrets and bounds diagnostic output", () => {
  assert.equal(
    redactSecrets("cmd -w TOKEN2 and TOKEN", ["TOKEN", "TOKEN2"]),
    "cmd -w [redacted] and [redacted]",
  );
  assert.equal(redactSecrets("x".repeat(600), [], 512), "x".repeat(512));
  assert.equal(redactSecrets("no secrets here", [undefined, ""]), "no secrets here");
});

test("keychain failure diagnostics do not echo credential arguments", () => {
  const token = "secret-token-value";
  const stderr = `security: unknown command "add-generic-password -U -a cursor-user -s cursor-access-token -w ${token}"\n`;
  const message = keychainFailureMessage(stderr, [token], 1);
  assert.equal(message.includes(token), false);
  assert.match(message, /\[redacted\]/);
});
