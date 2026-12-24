/**
 * Cursor account usage through its private DashboardService endpoints.
 *
 * These reads use the same subscription access token as model requests. Every
 * endpoint is optional and read defensively: a failed read becomes a reported
 * problem while the others still contribute. The plugin only returns aggregate
 * counters and plan percentages, never account identifiers or usage-event IDs.
 */
import { createHash } from "node:crypto";
import { unaryJson } from "./native/wire.js";

const DASHBOARD = "/aiserver.v1.DashboardService";
const DASHBOARD_TIMEOUT_MS = 10_000;
const EVENT_WINDOW_MS = 24 * 60 * 60 * 1000;
const EVENT_PAGE_SIZE = 50;
const DEFAULT_USAGE_TTL_MS = 15_000;
const FAILURE_TTL_MS = 5_000;
/** Cursor reports an unlimited spend limit as the largest int32. */
const UNLIMITED = 2_147_483_647;

function number(value) {
    const parsed = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
    return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : undefined;
}

function iso(ms) {
    const value = number(ms);
    return value === undefined ? null : new Date(value).toISOString();
}

function tokenKey(token) {
    return createHash("sha256").update(token).digest("hex");
}

async function read(method, token, wire, body, options) {
    try {
        const value = await unaryJson(`${DASHBOARD}/${method}`, token, wire, body, {
            timeoutMs: DASHBOARD_TIMEOUT_MS,
            ...(options.signal ? { signal: options.signal } : {}),
            ...(options.fetch ? { fetch: options.fetch } : {}),
        });
        return { ok: true, value };
    }
    catch (error) {
        if (options.signal?.aborted)
            throw error;
        const status = error && typeof error === "object" && Number.isInteger(error.status)
            ? error.status
            : undefined;
        return {
            ok: false,
            ...(status === undefined ? {} : { status }),
            error: error instanceof Error ? error.message : String(error),
        };
    }
}

/**
 * Convert Cursor's spend-limit report into a displayable on-demand summary.
 * Cursor reports currency in cents; the public payload uses dollars.
 */
export function onDemandOf(period, hard) {
    const spend = period?.spendLimitUsage;
    const usedDollars = (number(spend?.individualUsed) ?? 0) / 100;
    if (spend?.limitType === "team") {
        const pool = number(spend.pooledLimit) ?? 0;
        if (pool > 0) {
            return {
                kind: "fixed",
                usedDollars: (number(spend.pooledUsed) ?? 0) / 100,
                limitDollars: pool / 100,
                teamPool: true,
            };
        }
    }
    const ownLimit = number(spend?.individualLimit);
    if (ownLimit !== undefined) {
        return ownLimit > 0
            ? { kind: "fixed", usedDollars, limitDollars: ownLimit / 100, teamPool: false }
            : { kind: "disabled", usedDollars, teamPool: false };
    }
    if (!hard)
        return spend
            ? { kind: "unknown", usedDollars, teamPool: false }
            : { kind: "unknown", teamPool: false };
    if (hard.noUsageBasedAllowed === true)
        return { kind: "disabled", usedDollars, teamPool: false };
    const limit = number(hard.hardLimit);
    if (limit !== undefined && limit >= UNLIMITED)
        return { kind: "unlimited", usedDollars, teamPool: false };
    return limit !== undefined && limit > 0
        ? { kind: "fixed", usedDollars, limitDollars: limit, teamPool: false }
        : { kind: "disabled", usedDollars, teamPool: false };
}

function periodSummary(period) {
    const usage = period.planUsage ?? {};
    return {
        startedAt: iso(period.billingCycleStart),
        resetsAt: iso(period.billingCycleEnd),
        cursorModelsPercent: number(usage.autoPercentUsed) ?? null,
        otherModelsPercent: number(usage.apiPercentUsed) ?? null,
        totalPercent: number(usage.totalPercentUsed) ?? null,
    };
}

function eventSummary(events, windowStart, windowEnd) {
    const list = Array.isArray(events.usageEventsDisplay)
        ? events.usageEventsDisplay.filter(event => event && typeof event === "object")
        : [];
    const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    for (const event of list) {
        const usage = event.tokenUsage ?? {};
        tokens.input += number(usage.inputTokens) ?? 0;
        tokens.output += number(usage.outputTokens) ?? 0;
        tokens.cacheRead += number(usage.cacheReadTokens) ?? 0;
        tokens.cacheWrite += number(usage.cacheWriteTokens) ?? 0;
    }
    const total = number(events.totalUsageEventsCount) ?? list.length;
    return {
        total,
        fetched: list.length,
        complete: total <= list.length,
        windowStart: iso(windowStart),
        windowEnd: iso(windowEnd),
        tokens,
    };
}

function failedReport(message, now, source = "login") {
    return {
        available: false,
        plan: null,
        merged: null,
        period: null,
        onDemand: null,
        events: null,
        problems: [{ source, message }],
        fetchedAt: new Date(now).toISOString(),
    };
}

export class CursorAccountUsage {
    constructor(options) {
        this.credentials = options.credentials;
        this.wire = options.wire;
        this.ttlMs = options.ttlMs ?? DEFAULT_USAGE_TTL_MS;
        this.now = options.now ?? (() => Date.now());
        this.fetch = options.fetch;
        this.cached = null;
        this.cachedKey = null;
        this.latestKey = null;
        this.expiresAt = 0;
        this.inflight = null;
        this.inflightKey = null;
    }

    /**
     * Read account usage. `force` bypasses the short cache so a manual refresh
     * always re-reads the dashboard. Aborts propagate; other failures become
     * part of the returned report.
     */
    async read(options = {}) {
        const force = options.force === true;
        if (options.signal?.aborted)
            throw options.signal.reason ?? new Error("Aborted");
        let credential;
        try {
            credential = await this.credentials.accessToken({ signal: options.signal });
        }
        catch (error) {
            if (options.signal?.aborted)
                throw error;
            return failedReport(error instanceof Error ? error.message : String(error), this.now());
        }
        const key = tokenKey(credential.token);
        const current = this.now();
        if (!force && this.cached !== null && this.cachedKey === key && current < this.expiresAt)
            return this.cached;
        if (this.inflight !== null && this.inflightKey === key)
            return await this.inflight;

        const load = this.#load(credential.token, options.signal, options.fetch ?? this.fetch);
        const tracked = load.finally(() => {
            if (this.inflight === tracked) {
                this.inflight = null;
                this.inflightKey = null;
            }
        });
        // The caller receives the load result; this handle only deduplicates.
        tracked.catch(() => {});
        this.latestKey = key;
        this.inflight = tracked;
        this.inflightKey = key;
        try {
            const report = await tracked;
            if (this.latestKey === key) {
                this.cached = report;
                this.cachedKey = key;
                this.expiresAt = this.now() + (report.problems.length === 0 ? this.ttlMs : FAILURE_TTL_MS);
            }
            return report;
        }
        catch (error) {
            if (options.signal?.aborted)
                throw error;
            return failedReport(error instanceof Error ? error.message : String(error), this.now(), "usage");
        }
    }

    async #load(token, signal, fetchImpl) {
        const now = this.now();
        const options = { signal, ...(fetchImpl ? { fetch: fetchImpl } : {}) };
        const [period, plan, hard, events] = await Promise.all([
            read("GetCurrentPeriodUsage", token, this.wire, {}, options),
            read("GetPlanInfo", token, this.wire, {}, options),
            read("GetHardLimit", token, this.wire, {}, options),
            read("GetFilteredUsageEvents", token, this.wire, {
                teamId: 0,
                startDate: String(now - EVENT_WINDOW_MS),
                endDate: String(now + 60_000),
                page: 1,
                pageSize: EVENT_PAGE_SIZE,
            }, options),
        ]);

        const problems = [];
        for (const [source, result] of [
            ["period", period],
            ["plan", plan],
            ["hardLimit", hard],
            ["events", events],
        ]) {
            if (!result.ok) {
                problems.push({
                    source,
                    ...(result.status === undefined ? {} : { status: result.status }),
                    message: result.error,
                });
            }
        }
        const planName = plan.ok && typeof plan.value?.planInfo?.planName === "string"
            ? plan.value.planInfo.planName.trim()
            : "";
        return {
            available: period.ok || plan.ok || hard.ok || events.ok,
            plan: planName || null,
            merged: plan.ok && typeof plan.value?.isMerged === "boolean" ? plan.value.isMerged : null,
            period: period.ok ? periodSummary(period.value) : null,
            onDemand: period.ok || hard.ok
                ? onDemandOf(period.ok ? period.value : undefined, hard.ok ? hard.value : undefined)
                : null,
            events: events.ok ? eventSummary(events.value, now - EVENT_WINDOW_MS, now) : null,
            problems,
            fetchedAt: new Date(now).toISOString(),
        };
    }
}
