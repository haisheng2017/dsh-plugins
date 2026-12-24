import { execFile, spawn } from "node:child_process";
import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { isCursorAccessToken, jwtPayload, refreshTokens, tokenExpiry } from "./native/oauth.js";
import { redactSecrets } from "./redact.js";

const execFileAsync = promisify(execFile);
const ACCESS_TOKEN_SERVICE = "cursor-access-token";
const REFRESH_TOKEN_SERVICE = "cursor-refresh-token";
const KEYCHAIN_ACCOUNT = "cursor-user";
const REFRESH_ERROR_HINT = "Run `cursor-agent login` in a terminal to sign in again, then refresh here.";

function codedError(message, code, options) {
    const error = new Error(message, options);
    error.name = "CursorCredentialError";
    error.code = code;
    return error;
}

function trimToken(value) {
    if (typeof value !== "string")
        return undefined;
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
}

function tokenExpiresAt(token) {
    const exp = jwtPayload(token)?.exp;
    return typeof exp === "number" && Number.isFinite(exp) ? exp * 1000 : undefined;
}

/** A missing or unreadable Cursor login, without any token material in the message. */
export class CursorCredentialError extends Error {
    constructor(message, code = "ACCOUNT_SIGN_IN_REQUIRED", options) {
        super(message, options);
        this.name = "CursorCredentialError";
        this.code = code;
    }
}

/**
 * Reads the login cursor-agent already stored on this machine. Credentials never go to the
 * browser or into plugin configuration; only the host adapter and the sidebar status use them.
 */
export class CursorCredentialStore {
    constructor(options = {}) {
        this.env = options.env ?? process.env;
        this.home = options.home ?? homedir();
        this.platform = options.platform ?? process.platform;
        this.cursorHome = options.cursorHome ?? this.env.DSH_CURSOR_HOME ?? join(this.home, ".cursor");
        this.authPath = join(this.cursorHome, "auth.json");
        this.configPath = join(this.cursorHome, "cli-config.json");
        this.storeMode = options.storeMode ?? this.env.DSH_CURSOR_CREDENTIAL_STORE ?? this.env.AGENT_CLI_CREDENTIAL_STORE;
        this.userAgent = options.userAgent;
        this._refreshing = null;
        this._memory = null;
    }

    async _readJson(path) {
        try {
            return JSON.parse(await readFile(path, "utf8"));
        }
        catch (error) {
            if (error?.code === "ENOENT")
                return null;
            throw new CursorCredentialError(`Could not read ${path}. ${REFRESH_ERROR_HINT}`, "AUTH", { cause: error });
        }
    }

    async _readKeychain(service) {
        if (this.platform !== "darwin")
            return undefined;
        try {
            const { stdout } = await execFileAsync("/usr/bin/security", [
                "find-generic-password",
                "-s", service,
                "-a", KEYCHAIN_ACCOUNT,
                "-w",
            ], { encoding: "utf8", timeout: 8_000, maxBuffer: 1024 * 1024 });
            return trimToken(stdout);
        }
        catch (error) {
            const stderr = typeof error?.stderr === "string" ? error.stderr : "";
            if (/could not be found|item not found/i.test(stderr) || error?.code === 44)
                return undefined;
            throw new CursorCredentialError(
                "Could not read the Cursor login from the macOS login keychain. Unlock the keychain and allow access, or run `cursor-agent login` again.",
                "ACCOUNT_SIGN_IN_REQUIRED",
                { cause: error },
            );
        }
    }

    async _readFileStore() {
        const data = await this._readJson(this.authPath);
        if (!data || typeof data !== "object")
            return null;
        if (data.signedOut === true && !trimToken(data.accessToken))
            return null;
        const accessToken = trimToken(data.accessToken);
        const refreshToken = trimToken(data.refreshToken);
        if (!accessToken && !refreshToken)
            return null;
        return {
            accessToken,
            refreshToken,
            source: "file",
            dpopBound: Boolean(trimToken(data.dpopKey) || refreshToken?.startsWith("session_rt_")),
            path: this.authPath,
            fileData: data,
        };
    }

    async _readKeychainStore() {
        const accessToken = await this._readKeychain(ACCESS_TOKEN_SERVICE);
        const refreshToken = await this._readKeychain(REFRESH_TOKEN_SERVICE);
        if (!accessToken && !refreshToken)
            return null;
        const dpopKey = await this._readKeychain("cursor-dpop-key");
        return {
            accessToken,
            refreshToken,
            source: "keychain",
            dpopBound: Boolean(dpopKey || refreshToken?.startsWith("session_rt_")),
        };
    }

    async _readEnvironment() {
        const accessToken = trimToken(this.env.CURSOR_ACCESS_TOKEN);
        if (!accessToken)
            return null;
        return {
            accessToken,
            refreshToken: trimToken(this.env.CURSOR_REFRESH_TOKEN),
            source: "environment",
            dpopBound: Boolean(this.env.CURSOR_DPOP_KEY) || this.env.CURSOR_REFRESH_TOKEN?.startsWith("session_rt_"),
        };
    }

    async _readStored() {
        const fromEnv = await this._readEnvironment();
        if (fromEnv)
            return fromEnv;
        const fileOnly = typeof this.storeMode === "string" && this.storeMode.trim().toLowerCase() === "file";
        let fromFile = null;
        let fileError = null;
        try {
            fromFile = await this._readFileStore();
        }
        catch (error) {
            fileError = error;
        }
        if (fileOnly) {
            if (fileError)
                throw fileError;
            return fromFile;
        }
        if (this.platform !== "darwin") {
            if (fromFile)
                return fromFile;
            if (fileError)
                throw fileError;
            return null;
        }
        let fromKeychain = null;
        let keychainError = null;
        try {
            fromKeychain = await this._readKeychainStore();
        }
        catch (error) {
            keychainError = error;
        }
        if (fromKeychain && fromFile) {
            const keychainExpiry = tokenExpiresAt(fromKeychain.accessToken ?? fromKeychain.refreshToken ?? "") ?? 0;
            const fileExpiry = tokenExpiresAt(fromFile.accessToken ?? fromFile.refreshToken ?? "") ?? 0;
            return keychainExpiry >= fileExpiry ? fromKeychain : fromFile;
        }
        if (fromKeychain)
            return fromKeychain;
        if (fromFile)
            return fromFile;
        if (keychainError)
            throw keychainError;
        if (fileError)
            throw fileError;
        return null;
    }

    /**
     * The current login, including tokens. Callers other than the adapter use the public
     * status method, which strips them.
     */
    async read() {
        const stored = await this._readStored();
        if (!stored)
            return null;
        if (this._memory) {
            const storedExpiry = tokenExpiresAt(stored.accessToken ?? "") ?? 0;
            const memoryExpiry = tokenExpiresAt(this._memory.accessToken ?? "") ?? 0;
            if (memoryExpiry > storedExpiry) {
                return {
                    ...stored,
                    accessToken: this._memory.accessToken,
                    refreshToken: this._memory.refreshToken ?? stored.refreshToken,
                    source: this._memory.source ?? stored.source,
                    dpopBound: this._memory.dpopBound ?? stored.dpopBound,
                };
            }
        }
        if (!stored.accessToken && !stored.refreshToken)
            return null;
        if (stored.accessToken && !isCursorAccessToken(stored.accessToken)) {
            throw new CursorCredentialError(
                "The stored Cursor credential is not a Cursor session token. This plugin uses the subscription session from cursor-agent; an API key is not used.",
                "INVALID_CREDENTIAL",
            );
        }
        return stored;
    }

    async status() {
        const config = await this._readJson(this.configPath).catch(() => null);
        const email = typeof config?.authInfo?.email === "string" && config.authInfo.email.trim()
            ? config.authInfo.email.trim()
            : undefined;
        try {
            const stored = await this.read();
            if (!stored) {
                return {
                    loggedIn: false,
                    source: null,
                    email: email ?? null,
                    expiresAt: null,
                    expired: false,
                    dpopBound: false,
                    refreshable: false,
                    problem: "not_logged_in",
                    hint: REFRESH_ERROR_HINT,
                };
            }
            const expiresAtMs = tokenExpiresAt(stored.accessToken ?? stored.refreshToken ?? "");
            return {
                loggedIn: true,
                source: stored.source,
                email: email ?? null,
                expiresAt: expiresAtMs === undefined ? null : new Date(expiresAtMs).toISOString(),
                expired: expiresAtMs !== undefined && expiresAtMs <= Date.now(),
                dpopBound: stored.dpopBound === true,
                refreshable: Boolean(stored.refreshToken) && stored.dpopBound !== true,
                problem: null,
                hint: stored.dpopBound
                    ? "This login is bound to a DPoP key; the current access token works until it expires, after which sign in again with cursor-agent."
                    : null,
            };
        }
        catch (error) {
            return {
                loggedIn: false,
                source: null,
                email: email ?? null,
                expiresAt: null,
                expired: false,
                dpopBound: false,
                refreshable: false,
                problem: error?.code === "INVALID_CREDENTIAL" ? "invalid_credential" : "credential_unavailable",
                hint: error instanceof Error ? error.message : String(error),
            };
        }
    }

    async _persist(stored, tokens) {
        if (stored.source === "environment")
            return;
        if (stored.source === "file") {
            const current = (await this._readJson(this.authPath)) ?? stored.fileData ?? {};
            const next = {
                ...current,
                accessToken: tokens.accessToken,
                ...(tokens.refreshToken ? { refreshToken: tokens.refreshToken } : {}),
            };
            delete next.signedOut;
            await this._writeFileAtomic(this.authPath, `${JSON.stringify(next, null, 2)}\n`);
            return;
        }
        if (stored.source === "keychain" && this.platform === "darwin") {
            if (!keychainSafeToken(tokens.accessToken)
                || (tokens.refreshToken !== undefined && !keychainSafeToken(tokens.refreshToken))) {
                throw new Error("The refreshed Cursor token contains unexpected characters; it was not written to the keychain.");
            }
            // security -i reads commands from stdin, keeping the token out of the process argv.
            const commands = [
                `add-generic-password -U -a ${KEYCHAIN_ACCOUNT} -s ${ACCESS_TOKEN_SERVICE} -w ${tokens.accessToken}`,
                ...(tokens.refreshToken
                    ? [`add-generic-password -U -a ${KEYCHAIN_ACCOUNT} -s ${REFRESH_TOKEN_SERVICE} -w ${tokens.refreshToken}`]
                    : []),
            ].join("\n") + "\n";
            await runSecurityInteractive(commands, [tokens.accessToken, tokens.refreshToken]);
        }
    }

    async _writeFileAtomic(path, text) {
        await mkdir(dirname(path), { recursive: true });
        const temporary = `${path}.dsh-cursor-${process.pid}.tmp`;
        await writeFile(temporary, text, { mode: 0o600 });
        await rename(temporary, path);
        try {
            await chmod(path, 0o600);
        }
        catch {
            // Best effort on filesystems without POSIX modes.
        }
    }

    async _refresh(stored, signal) {
        if (!stored.refreshToken) {
            throw new CursorCredentialError(`The Cursor login has no refresh token. ${REFRESH_ERROR_HINT}`, "ACCOUNT_SIGN_IN_REQUIRED");
        }
        if (stored.dpopBound) {
            throw new CursorCredentialError(
                `The Cursor login is bound to a DPoP key, which this plugin does not manage. ${REFRESH_ERROR_HINT}`,
                "ACCOUNT_SIGN_IN_REQUIRED",
            );
        }
        let refreshed;
        try {
            refreshed = await refreshTokens({ refresh: stored.refreshToken }, signal, {
                ...(this.userAgent ? { userAgent: this.userAgent } : {}),
            });
        }
        catch (error) {
            throw new CursorCredentialError(
                `Cursor rejected the stored login while refreshing it: ${error instanceof Error ? error.message : String(error)}. ${REFRESH_ERROR_HINT}`,
                "AUTH",
                { cause: error },
            );
        }
        const next = {
            ...stored,
            accessToken: refreshed.access,
            refreshToken: refreshed.refresh || stored.refreshToken,
        };
        this._memory = next;
        try {
            await this._persist(stored, next);
            this._persistError = undefined;
        }
        catch (error) {
            // The refreshed session still works in this process; the cursor-agent store keeps
            // the previous credentials and the next refresh is tried from them again.
            this._persistError = error;
        }
        return next;
    }

    /**
     * Return an access token that is usable now. Near-expiry tokens are refreshed once across
     * concurrent requests. `forceRefresh` retries after an authentication rejection.
     */
    async accessToken(options = {}) {
        const signal = options.signal;
        const stored = await this.read();
        if (!stored)
            throw new CursorCredentialError(`No Cursor login was found. ${REFRESH_ERROR_HINT}`, "ACCOUNT_SIGN_IN_REQUIRED");
        const access = stored.accessToken;
        const refreshable = Boolean(stored.refreshToken) && !stored.dpopBound;
        const expired = access === undefined || tokenExpiry(access) <= Date.now();
        if (!expired && options.forceRefresh !== true)
            return { token: access, ...credentialMetadata(stored) };
        if (!refreshable) {
            if (access && !expired)
                return { token: access, ...credentialMetadata(stored) };
            throw new CursorCredentialError(
                stored.dpopBound
                    ? `The Cursor login is bound to a DPoP key and the access token has expired. ${REFRESH_ERROR_HINT}`
                    : `The Cursor login has expired and has no usable refresh token. ${REFRESH_ERROR_HINT}`,
                "ACCOUNT_SIGN_IN_REQUIRED",
            );
        }
        if (this._refreshing === null) {
            this._refreshing = this._refresh(stored, signal).finally(() => {
                this._refreshing = null;
            });
        }
        const fresh = await this._refreshing;
        return { token: fresh.accessToken, ...credentialMetadata(fresh) };
    }

    /** Last refresh persistence failure, if any; exposed for status diagnostics only. */
    persistenceWarning() {
        return this._persistError instanceof Error ? this._persistError.message : null;
    }
}

function keychainSafeToken(value) {
    return typeof value === "string" && /^[A-Za-z0-9._-]+$/.test(value);
}

function credentialMetadata(stored) {
    return {
        source: stored.source,
        dpopBound: stored.dpopBound === true,
        expiresAt: (() => {
            const value = tokenExpiresAt(stored.accessToken ?? "");
            return value === undefined ? null : new Date(value).toISOString();
        })(),
    };
}

export function keychainFailureMessage(stderr, secrets, code) {
    const detail = redactSecrets(stderr.trim(), secrets);
    return `Updating the Cursor login in the macOS keychain failed${detail ? `: ${detail}` : ` (security exit ${String(code)})`}`;
}

function runSecurityInteractive(commands, secrets = []) {
    return new Promise((resolve, reject) => {
        const child = spawn("/usr/bin/security", ["-i"], { stdio: ["pipe", "ignore", "pipe"] });
        let stderr = "";
        const timer = setTimeout(() => {
            child.kill("SIGKILL");
            reject(new Error("Updating the Cursor login in the macOS keychain timed out."));
        }, 8_000);
        timer.unref?.();
        child.stderr.setEncoding("utf8");
        child.stderr.on("data", chunk => {
            if (stderr.length < 4_096)
                stderr += chunk;
        });
        child.on("error", error => {
            clearTimeout(timer);
            reject(error);
        });
        child.on("close", code => {
            clearTimeout(timer);
            if (code === 0) {
                resolve();
                return;
            }
            reject(new Error(keychainFailureMessage(stderr, secrets, code)));
        });
        child.stdin.end(commands);
    });
}
