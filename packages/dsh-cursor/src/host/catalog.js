import { createHash } from "node:crypto";

const AUTO_ITEM = {
    id: "auto",
    displayName: "Auto",
    parameters: [],
    variants: [{
        params: [],
        displayName: "Auto",
        isDefault: true,
        legacySlug: "default",
    }],
    supportsImages: true,
    contextTokenLimit: 200_000,
};

function tokenKey(token) {
    return createHash("sha256").update(token).digest("hex");
}

/**
 * The Cursor account's model catalog. Kept in memory only: it contains no credential and is
 * cheap to fetch again after a restart. `auto` is supplied locally because Cursor's model list
 * exposes it under the wire id `default` instead of as an ordinary model entry.
 */
export class CursorModelCatalog {
    constructor(options) {
        this.native = options.native;
        this.credentials = options.credentials;
        this.ttlMs = options.ttlMs ?? 5 * 60 * 1000;
        this.items = [AUTO_ITEM];
        this.byId = new Map([[AUTO_ITEM.id, AUTO_ITEM]]);
        this.loadedAt = 0;
        this.loadedTokenKey = null;
        this.lastError = null;
        this.inflight = null;
    }

    get(id) {
        return this.byId.get(id);
    }

    list() {
        return this.items;
    }

    async load(options = {}) {
        const force = options.force === true;
        let credential = await this.credentials.accessToken({ signal: options.signal });
        const initialKey = tokenKey(credential.token);
        const fresh = this.loadedTokenKey === initialKey
            && Date.now() - this.loadedAt < this.ttlMs
            && this.items.length > 0;
        if (fresh && !force)
            return this.items;
        if (this.inflight !== null && !force)
            return await this.inflight;
        const load = (async () => {
            let fetched;
            try {
                fetched = await this.native.listModels(credential.token, options.signal);
            }
            catch (error) {
                const authRejected = error?.status === 401 || error?.code === "unauthenticated";
                if (!authRejected)
                    throw error;
                const refreshed = await this.credentials.accessToken({
                    forceRefresh: true,
                    signal: options.signal,
                });
                if (refreshed.token === credential.token)
                    throw error;
                credential = refreshed;
                fetched = await this.native.listModels(credential.token, options.signal);
            }
            const key = tokenKey(credential.token);
            const items = [
                AUTO_ITEM,
                ...fetched.filter(item => item.id !== "auto" && item.id !== "default"),
            ];
            this.items = items;
            this.byId = new Map(items.map(item => [item.id, item]));
            this.loadedAt = Date.now();
            this.loadedTokenKey = key;
            this.lastError = null;
            return items;
        })();
        const tracked = load.finally(() => {
            if (this.inflight === tracked)
                this.inflight = null;
        });
        // The caller gets `load`'s rejection; this handle only deduplicates and must not
        // become an unhandled rejection when a forced refresh replaces it.
        tracked.catch(() => {});
        this.inflight = tracked;
        try {
            return await load;
        }
        catch (error) {
            this.lastError = error;
            throw error;
        }
    }

    async ensureItem(id, signal) {
        const known = this.byId.get(id);
        if (known !== undefined)
            return known;
        try {
            await this.load({ signal });
        }
        catch {
            // A missing catalog must not hide the core route: core calls pass model ids
            // through, and Cursor can still resolve an ordinary id without its variant map.
        }
        return this.byId.get(id) ?? {
            id,
            displayName: id,
            parameters: [],
            variants: [],
        };
    }

    /** A failed refresh leaves the previous catalog usable and keeps its error for the panel. */
    errorText() {
        return this.lastError instanceof Error ? this.lastError.message : this.lastError === null ? null : String(this.lastError);
    }
}
