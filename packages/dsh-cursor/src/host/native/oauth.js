import { createHash, randomBytes, randomUUID } from "node:crypto";
import { redactSecrets } from "../redact.js";
import { GET_ME_PATH, unaryJson } from "./wire.js";
const LOGIN_URL = "https://cursor.com/loginDeepControl";
const POLL_URL = "https://api2.cursor.sh/auth/poll";
const REFRESH_URL = "https://api2.cursor.sh/oauth/token";
/** OAuth client id the Cursor CLI renews its session with. */
const CLIENT_ID = "KbZUR41cY7W6zRSdpSUJ7I7mLYBKOCmB";
const POLL_FIRST_DELAY_MS = 1_000;
const POLL_MAX_DELAY_MS = 10_000;
const POLL_BACKOFF = 1.2;
const POLL_MAX_ATTEMPTS = 150;
const POLL_MAX_CONSECUTIVE_ERRORS = 3;
const EXPIRY_MARGIN_MS = 5 * 60_000;
const EMAIL_TIMEOUT_MS = 3_000;
function base64url(bytes) {
    return Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function createPkce() {
    const verifier = base64url(randomBytes(32));
    const challenge = base64url(createHash("sha256").update(verifier).digest());
    return { verifier, challenge };
}
export function loginUrl(challenge, uuid) {
    const params = new URLSearchParams({ challenge, uuid, mode: "login", redirectTarget: "cli" });
    return `${LOGIN_URL}?${params.toString()}`;
}
export function jwtPayload(token) {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1])
        return undefined;
    try {
        const json = Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
        const payload = JSON.parse(json);
        return payload && typeof payload === "object" ? payload : undefined;
    }
    catch {
        return undefined;
    }
}
/** Cursor session access tokens are JWTs; SDK API keys are not. */
export function isCursorAccessToken(token) {
    const header = token.split(".")[0];
    if (!header || token.split(".").length !== 3)
        return false;
    try {
        const parsed = JSON.parse(Buffer.from(header.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
        return typeof parsed.alg === "string";
    }
    catch {
        return false;
    }
}
/** When the harness should refresh: five minutes before the JWT's `exp`, or in an hour without one. */
export function tokenExpiry(token, now = Date.now()) {
    const exp = jwtPayload(token)?.exp;
    return typeof exp === "number" ? exp * 1000 - EXPIRY_MARGIN_MS : now + 3_600_000;
}
const defaultSleep = (ms, signal) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
        signal.removeEventListener("abort", onAbort);
        resolve();
    }, ms);
    const onAbort = () => {
        clearTimeout(timer);
        reject(signal.reason ?? new Error("aborted"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
});
export async function pollForTokens(uuid, verifier, signal, deps = {}) {
    const fetchImpl = deps.fetch ?? fetch;
    const sleep = deps.sleep ?? defaultSleep;
    let delay = POLL_FIRST_DELAY_MS;
    let errors = 0;
    for (let attempt = 0; attempt < POLL_MAX_ATTEMPTS; attempt++) {
        await sleep(delay, signal);
        signal.throwIfAborted();
        let response;
        try {
            const query = new URLSearchParams({ uuid, verifier });
            response = await fetchImpl(`${POLL_URL}?${query.toString()}`, { signal });
        }
        catch (error) {
            signal.throwIfAborted();
            if (++errors >= POLL_MAX_CONSECUTIVE_ERRORS) {
                throw new Error(`Cursor login polling failed: ${error.message ?? error}`);
            }
            continue;
        }
        errors = 0;
        if (response.status === 404) {
            delay = Math.min(delay * POLL_BACKOFF, POLL_MAX_DELAY_MS);
            continue;
        }
        if (!response.ok)
            throw new Error(`Cursor login polling failed with HTTP ${response.status}`);
        const data = (await response.json());
        if (!data.accessToken || !data.refreshToken)
            throw new Error("Cursor login returned no tokens");
        return { accessToken: data.accessToken, refreshToken: data.refreshToken };
    }
    throw new Error("Cursor login timed out waiting for the browser sign-in");
}
export async function refreshTokens(credential, signal, deps = {}) {
    const response = await (deps.fetch ?? fetch)(REFRESH_URL, {
        method: "POST",
        headers: {
            "content-type": "application/json",
            ...(deps.userAgent ? { "user-agent": deps.userAgent } : {}),
        },
        body: JSON.stringify({ grant_type: "refresh_token", client_id: CLIENT_ID, refresh_token: credential.refresh }),
        signal,
    });
    if (!response.ok) {
        const detail = redactSecrets(await response.text().catch(() => ""), [credential.refresh]);
        throw new Error(`Cursor token refresh failed (HTTP ${response.status})${detail ? `: ${detail}` : ""}`);
    }
    const data = (await response.json());
    // Cursor answers a session it won't renew with 200 and shouldLogout.
    if (data.shouldLogout === true)
        throw new Error("invalid_grant: Cursor ended this session; run /login cursor again");
    if (!data.access_token)
        throw new Error("Cursor token refresh returned no access token");
    // Cursor usually returns only a new access token; keep the refresh token unless it rotated.
    return { access: data.access_token, refresh: data.refresh_token || credential.refresh, expires: tokenExpiry(data.access_token) };
}
/** The account email, when Cursor's profile names the token's own subject. */
export async function accountEmail(accessToken, deps, signal) {
    const subject = jwtPayload(accessToken)?.sub;
    if (typeof subject !== "string")
        return undefined;
    const timeout = AbortSignal.timeout(EMAIL_TIMEOUT_MS);
    try {
        const me = await unaryJson(GET_ME_PATH, accessToken, deps.wire, {}, {
            signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
            ...(deps.fetch ? { fetch: deps.fetch } : {}),
        });
        return me.authId === subject && typeof me.email === "string" && me.email.trim() ? me.email.trim() : undefined;
    }
    catch {
        return undefined;
    }
}
async function login(interaction, deps) {
    const { verifier, challenge } = createPkce();
    const uuid = randomUUID();
    interaction.notify({
        type: "auth_url",
        url: loginUrl(challenge, uuid),
        instructions: "Sign in to Cursor in the browser. DeepSeek Harness waits for the sign-in to finish.",
    });
    interaction.notify({ type: "progress", message: "Waiting for the Cursor browser sign-in..." });
    const tokens = await pollForTokens(uuid, verifier, interaction.signal, deps);
    const email = await accountEmail(tokens.accessToken, deps, interaction.signal);
    return {
        type: "oauth",
        access: tokens.accessToken,
        refresh: tokens.refreshToken,
        expires: tokenExpiry(tokens.accessToken),
        ...(email ? { email } : {}),
    };
}
/**
 * `/login cursor` with a Cursor account: the same browser PKCE flow the Cursor CLI uses.
 * The resulting session token drives Cursor's own agent protocol, not the SDK.
 */
export function cursorAccountAuth(deps) {
    return {
        name: "Cursor account",
        isSubscription: true,
        loginLabel: "Sign in with your Cursor account",
        login: (interaction) => login(interaction, deps),
        async refresh(credential, signal) {
            const refreshed = await refreshTokens(credential, signal, deps);
            return { ...credential, ...refreshed, type: "oauth" };
        },
        async toAuth(credential) {
            return { apiKey: credential.access };
        },
    };
}
//# sourceMappingURL=oauth.js.map
