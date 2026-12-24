import test from "node:test";
import assert from "node:assert/strict";
import { CursorAccountUsage, onDemandOf } from "../src/host/usage.js";

const NOW = 1_800_000_000_000;
const WIRE = {
  baseUrl: "https://api2.cursor.sh",
  clientVersion: "test-client",
};

function fakeFetch(responses) {
  const requests = [];
  const fetch = async (url, init) => {
    const method = String(url).split("/").at(-1);
    requests.push({
      method,
      body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
      headers: init?.headers,
    });
    const entry = responses[method];
    if (entry instanceof Error) throw entry;
    const { status = 200, body } = entry ?? {};
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => JSON.stringify(body ?? {}),
    };
  };
  return { fetch, requests };
}

function usage(overrides = {}) {
  return new CursorAccountUsage({
    credentials: {
      async accessToken() {
        return { token: "session-token" };
      },
    },
    wire: WIRE,
    now: () => NOW,
    ttlMs: 60_000,
    ...overrides,
  });
}

test("reads Cursor account usage and aggregates the 24-hour event counters", async () => {
  const { fetch, requests } = fakeFetch({
    GetCurrentPeriodUsage: {
      body: {
        billingCycleStart: String(NOW - 86_400_000),
        billingCycleEnd: String(NOW + 86_400_000),
        planUsage: { autoPercentUsed: 19, apiPercentUsed: 0, totalPercentUsed: 9.5 },
        spendLimitUsage: {
          individualUsed: 0,
          individualLimit: 0,
          limitType: "user",
        },
      },
    },
    GetPlanInfo: { body: { planInfo: { planName: "Free" }, isMerged: false } },
    GetHardLimit: { body: { noUsageBasedAllowed: true } },
    GetFilteredUsageEvents: {
      body: {
        totalUsageEventsCount: 2,
        usageEventsDisplay: [
          {
            tokenUsage: {
              inputTokens: 100,
              outputTokens: 20,
              cacheReadTokens: 30,
              cacheWriteTokens: 5,
            },
          },
          {
            tokenUsage: {
              inputTokens: 10,
              outputTokens: 1,
              cacheReadTokens: 2,
              cacheWriteTokens: 0,
            },
          },
        ],
      },
    },
  });
  const account = usage({ fetch });
  const report = await account.read();
  assert.equal(report.available, true);
  assert.equal(report.plan, "Free");
  assert.equal(report.merged, false);
  assert.deepEqual(report.period, {
    startedAt: new Date(NOW - 86_400_000).toISOString(),
    resetsAt: new Date(NOW + 86_400_000).toISOString(),
    cursorModelsPercent: 19,
    otherModelsPercent: 0,
    totalPercent: 9.5,
  });
  assert.deepEqual(report.onDemand, { kind: "disabled", usedDollars: 0, teamPool: false });
  assert.deepEqual(report.events, {
    total: 2,
    fetched: 2,
    complete: true,
    windowStart: new Date(NOW - 86_400_000).toISOString(),
    windowEnd: new Date(NOW).toISOString(),
    tokens: { input: 110, output: 21, cacheRead: 32, cacheWrite: 5 },
  });
  assert.deepEqual(report.problems, []);
  assert.equal(report.fetchedAt, new Date(NOW).toISOString());
  assert.equal(requests.length, 4);
  const eventRequest = requests.find(request => request.method === "GetFilteredUsageEvents");
  assert.deepEqual(eventRequest.body, {
    teamId: 0,
    startDate: String(NOW - 86_400_000),
    endDate: String(NOW + 60_000),
    page: 1,
    pageSize: 50,
  });
  assert.match(eventRequest.headers.authorization, /^Bearer /);
});

test("reports partial dashboard failures without discarding usable usage", async () => {
  const { fetch } = fakeFetch({
    GetCurrentPeriodUsage: { body: { planUsage: { totalPercentUsed: 50 } } },
    GetPlanInfo: { status: 500, body: { error: "plan unavailable" } },
    GetHardLimit: { body: { noUsageBasedAllowed: true } },
    GetFilteredUsageEvents: { body: { totalUsageEventsCount: 0, usageEventsDisplay: [] } },
  });
  const report = await usage({ fetch }).read();
  assert.equal(report.available, true);
  assert.equal(report.plan, null);
  assert.equal(report.period.totalPercent, 50);
  assert.equal(report.problems.length, 1);
  assert.equal(report.problems[0].source, "plan");
  assert.equal(report.problems[0].status, 500);
  assert.match(report.problems[0].message, /plan unavailable/);
});

test("caches a dashboard read and force refreshes it", async () => {
  const bodies = {
    GetCurrentPeriodUsage: { body: { planUsage: { autoPercentUsed: 1 } } },
    GetPlanInfo: { body: { planInfo: { planName: "Free" } } },
    GetHardLimit: { body: {} },
    GetFilteredUsageEvents: { body: { totalUsageEventsCount: 0, usageEventsDisplay: [] } },
  };
  const { fetch, requests } = fakeFetch(bodies);
  const account = usage({ fetch });
  await account.read();
  await account.read();
  assert.equal(requests.length, 4);
  await account.read({ force: true });
  assert.equal(requests.length, 8);
});

test("turns a credential failure into a reported problem", async () => {
  const report = await usage({
    credentials: {
      async accessToken() {
        throw new Error("No Cursor login was found.");
      },
    },
  }).read();
  assert.equal(report.available, false);
  assert.equal(report.plan, null);
  assert.equal(report.problems.length, 1);
  assert.equal(report.problems[0].source, "login");
  assert.match(report.problems[0].message, /No Cursor login/);
});

test("normalizes Cursor on-demand limits", () => {
  assert.deepEqual(
    onDemandOf(
      { spendLimitUsage: { limitType: "team", pooledLimit: "5000", pooledUsed: "1000" } },
      undefined,
    ),
    { kind: "fixed", usedDollars: 10, limitDollars: 50, teamPool: true },
  );
  assert.deepEqual(
    onDemandOf({ spendLimitUsage: { individualLimit: 2500, individualUsed: 500 } }, undefined),
    { kind: "fixed", usedDollars: 5, limitDollars: 25, teamPool: false },
  );
  assert.deepEqual(onDemandOf(undefined, { hardLimit: 2_147_483_647 }), {
    kind: "unlimited",
    usedDollars: 0,
    teamPool: false,
  });
  assert.deepEqual(onDemandOf(undefined, { noUsageBasedAllowed: true }), {
    kind: "disabled",
    usedDollars: 0,
    teamPool: false,
  });
});
