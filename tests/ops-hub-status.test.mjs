import assert from "node:assert/strict";
import test from "node:test";
import {
  buildOpsStatus,
  formatAgo,
  HAVEN,
  opsTokenServes,
  ROB,
} from "../app/utils/ops-status.js";

const NOW = "2026-11-20T15:00:00.000Z";
const SOURCES = [
  {
    id: "catalog-todos",
    title: "Catalog to-dos",
    status: "current",
    freshnessDays: 3,
  },
  {
    id: "replacing-weaverse",
    title: "Replacing Weaverse",
    status: "historical",
    freshnessDays: 30,
  },
];

/** The state found on 2026-11-20: Rob signed in, nothing else set up. */
function today(overrides = {}) {
  return {
    now: NOW,
    store: true,
    googleLogin: true,
    cutover: false,
    encryptionKey: true,
    jobSecret: false,
    adminToken: true,
    requestEmail: false,
    poEmail: { ok: false, missing: ["RESEND_API_KEY"], invalid: [] },
    sessions: { [ROB]: "2026-11-20T14:00:00Z" },
    connections: {},
    artifacts: [
      {
        source_id: "catalog-todos",
        published_at: "2026-11-19T14:23:59Z",
        source_updated_at: "2026-11-15T12:00:00Z",
        withdrawn: false,
      },
    ],
    sources: SOURCES,
    care: {
      settings: {
        mode: "off",
        global_pause: false,
        live_rules: { "CARE-01": false, "CARE-02": false },
        send_hour: null,
        holidays: [],
        timezone: "America/New_York",
        from_name: "MODERNCRE8VE",
        excluded_item_patterns: ["wax", "oil", "gift card", "sample"],
        last_tick_at: null,
      },
      sender: null,
      templates: [],
      assets: [],
      accepted: 0,
    },
    comms: { records: 0, openTasks: 0 },
    pipeline: {
      openDeals: 2,
      websiteDeals: 2,
      lastWebsiteDealAt: "2026-11-17T10:00:00Z",
      personDeals: 0,
      havenReplies: 2,
    },
    requestForm: { lastRequestAt: null },
    ...overrides,
  };
}

const step = (list, title) => list.find((s) => s.title.startsWith(title));

test("today's state splits the open work between Haven and Rob", () => {
  const s = buildOpsStatus(today());
  assert.equal(step(s.haven, "Sign in").done, false);
  assert.equal(step(s.haven, "Connect care@").done, false);
  assert.match(
    step(s.haven, "Connect care@").waitingOn,
    /Rob adds the worker secret/,
  );
  assert.equal(step(s.haven, "Answer Reply needed").done, false);
  assert.equal(step(s.rob, "Turn on the email worker").done, false);
  assert.equal(
    step(s.rob, "Switch off the shared").waitingOn,
    "Haven signs in",
  );
  assert.equal(step(s.rob, "Retire the old ChatGPT hub").done, null);
  assert.equal(step(s.rob, "Refresh out-of-date").done, false);
  assert.match(step(s.rob, "Refresh out-of-date").text, /Catalog to-dos/);
  assert.equal(s.tally.emailsSent, 0);
  const care = s.areas.find((a) => a.id === "care");
  assert.equal(care.stage, 1);
  assert.equal(care.next.owner, "rob");
});

test("historical documents are never counted as out of date", () => {
  const s = buildOpsStatus(today());
  const docs = s.areas.find((a) => a.id === "documents");
  assert.doesNotMatch(docs.checks[1].text, /Replacing Weaverse/);
});

test("Haven's steps tick off from live facts and unblock Rob's pilot", () => {
  const approved = {
    active: true,
    approved_at: "2026-11-21T10:00:00Z",
    version: 1,
  };
  const base = today();
  const s = buildOpsStatus({
    ...base,
    jobSecret: true,
    sessions: { [ROB]: NOW, [HAVEN]: NOW },
    care: {
      ...base.care,
      sender: { send_as_ok: true, send_as_problem: null },
      templates: [
        { key: "CARE-01", ...approved },
        { key: "CARE-02", ...approved },
      ],
      assets: [
        { kind: "logistics_blank_pdf", ...approved },
        { kind: "care_signature", ...approved },
      ],
    },
  });
  assert.equal(step(s.haven, "Sign in").done, true);
  assert.equal(step(s.haven, "Connect care@").done, true);
  assert.equal(step(s.haven, "Approve the email content").done, true);
  assert.equal(step(s.rob, "Run the test pilot").waitingOn, null);
  assert.equal(step(s.rob, "Switch off the shared").waitingOn, null);
  const care = s.areas.find((a) => a.id === "care");
  assert.equal(care.stage, 2);
  assert.equal(care.next.owner, "haven");
  assert.match(care.next.text, /pilot/);
});

test("live mode with a sent email puts the email area in use", () => {
  const approved = { active: true, approved_at: NOW, version: 2 };
  const base = today();
  const s = buildOpsStatus({
    ...base,
    jobSecret: true,
    care: {
      ...base.care,
      settings: {
        ...base.care.settings,
        mode: "live",
        send_hour: 9,
        live_rules: { "CARE-01": true, "CARE-02": false },
      },
      sender: { send_as_ok: true },
      templates: [
        { key: "CARE-01", ...approved },
        { key: "CARE-02", ...approved },
      ],
      assets: [
        { kind: "logistics_blank_pdf", ...approved },
        { kind: "care_signature", ...approved },
      ],
      accepted: 3,
    },
  });
  const care = s.areas.find((a) => a.id === "care");
  assert.equal(care.stage, 4);
  assert.equal(care.next.owner, null);
  assert.equal(step(s.haven, "Choose the sending hour").done, true);
  assert.equal(s.decisions[0].value, "9:00 America/New_York");
});

test("unreadable sources become 'couldn't check', never false", () => {
  const s = buildOpsStatus(
    today({
      sessions: null,
      connections: null,
      artifacts: null,
      care: { error: "The automation tables haven't been created yet." },
      comms: { error: "The communications tables haven't been created yet." },
      pipeline: { error: "Ops storage request failed (500)." },
      requestForm: { error: "Couldn't read Shopify" },
    }),
  );
  assert.equal(step(s.haven, "Sign in").done, null);
  assert.equal(step(s.haven, "Connect care@").done, null);
  assert.equal(step(s.haven, "Answer Reply needed").done, null);
  assert.equal(s.tally.emailsSent, null);
  const tables = step(s.rob, "Create the missing hub tables");
  assert.equal(tables.done, false);
  assert.match(tables.text, /automation tables/);
  assert.match(tables.text, /communications tables/);
  assert.equal(s.decisions[0].value, "Couldn't read");
});

test("formatAgo", () => {
  assert.equal(formatAgo(null, NOW), "never");
  assert.equal(formatAgo("2026-11-20T01:00:00Z", NOW), "today");
  assert.equal(formatAgo("2026-11-19T10:00:00Z", NOW), "yesterday");
  assert.equal(formatAgo("2026-11-10T10:00:00Z", NOW), "10 days ago");
});

test("ops token source row: stored and refreshing, or static env, with the next expiry", async () => {
  const now = "2026-12-02T15:00:00.000Z";
  const facts = (opsToken) => ({ now, sources: [], opsToken });
  const row = (opsToken) =>
    buildOpsStatus(facts(opsToken))
      .areas.find((a) => a.id === "request-form")
      .checks.find((c) => c.label === "Ops token source");
  const base = {
    envToken: true,
    storeReady: true,
    canRefresh: true,
    stored: false,
    expiresAt: null,
    refreshExpiresAt: null,
    lastRefreshAt: null,
    refreshFailing: false,
    refreshRejected: false,
  };
  assert.equal(row(base).ok, false);
  assert.match(row(base).text, /Static OPS_ADMIN_API_TOKEN/);
  // No token at all: say whether the deployment could even read a seed.
  assert.match(
    row({ ...base, envToken: false }).text,
    /Nothing is seeded in the database this deployment reads/,
  );
  assert.match(
    row({ ...base, envToken: false, storeReady: false }).text,
    /OPS_CONNECTION_ENCRYPTION_KEY \(64 hex characters\)/,
  );
  const stored = {
    ...base,
    stored: true,
    expiresAt: "2026-12-02T15:40:00.000Z",
    refreshExpiresAt: "2027-03-02T14:40:00.000Z",
    lastRefreshAt: "2026-12-02T14:40:00.000Z",
    seededAt: "2026-11-30T10:00:00.000Z",
  };
  assert.equal(row(stored).ok, true);
  assert.equal(
    row(stored).text,
    "Stored and refreshing. Access token expires 2026-12-02 15:40 UTC. Last refresh 2026-12-02 14:40 UTC. Refresh token valid until 2027-03-02.",
  );
  // Seeded but not yet refreshed on Oxygen: not safe to turn expiry on.
  const seeded = row({
    ...stored,
    lastRefreshAt: null,
    seededAt: "2026-12-02T14:00:00Z",
  });
  assert.equal(seeded.ok, false);
  assert.match(
    seeded.text,
    /waiting for its first refresh.*Not refreshed yet \(seeded 2026-12-02 14:00 UTC\)/,
  );
  // A re-seed after the last refresh waits for a new refresh too.
  assert.equal(row({ ...stored, seededAt: "2026-12-02T14:45:00Z" }).ok, false);
  // No refresh for over a day: the hourly worker isn't running.
  const stale = row({ ...stored, lastRefreshAt: "2026-12-01T14:00:00.000Z" });
  assert.equal(stale.ok, false);
  assert.match(stale.text, /not refreshed for over 24 hours.*OPS_JOB_SECRET/);
  assert.equal(
    row({ ...stored, lastRefreshAt: null, seededAt: "2026-11-30T10:00:00Z" })
      .ok,
    false,
  );
  // Refresh token within 14 days of running out.
  const ending = row({ ...stored, refreshExpiresAt: "2026-12-12T00:00:00Z" });
  assert.equal(ending.ok, false);
  assert.match(ending.text, /refresh token runs out soon/);
  assert.match(
    row({ ...stored, expiresAt: "2026-12-02T09:00:00.000Z" }).text,
    /expired .* next request refreshes it/,
  );
  assert.equal(row({ ...stored, canRefresh: false }).ok, false);
  assert.match(
    row({ ...stored, refreshFailing: true, refreshRejected: true }).text,
    /Re-mint and seed/,
  );
  assert.equal(row({ ...base, stored: null }).ok, null);
  const facts2 = (opsToken, jobSecret) => ({ ...facts(opsToken), jobSecret });
  const robStep2 = (opsToken, jobSecret) =>
    buildOpsStatus(facts2(opsToken, jobSecret)).rob.find((s) =>
      s.title.startsWith("Move the ops Shopify token"),
    );
  assert.equal(robStep2(base, true).done, false);
  assert.equal(robStep2(stored, true).done, true);
  // The hourly worker is a prerequisite for switching on.
  assert.equal(robStep2(stored, false).done, false);
  assert.match(robStep2(stored, false).waitingOn, /OPS_JOB_SECRET/);
  const workerRow = (jobSecret) =>
    buildOpsStatus(facts2(stored, jobSecret))
      .areas.find((a) => a.id === "request-form")
      .checks.find((c) => c.label === "Hourly token refresh");
  assert.equal(workerRow(true).ok, true);
  assert.equal(workerRow(false).ok, false);
});

test("the form token row goes red once a stored token expires and can't refresh", () => {
  const now = "2026-12-02T15:00:00.000Z";
  const stored = {
    envToken: false,
    storeReady: true,
    canRefresh: true,
    stored: true,
    expiresAt: "2026-12-02T15:40:00.000Z",
    refreshExpiresAt: "2027-03-02T14:40:00.000Z",
    lastRefreshAt: "2026-12-02T14:40:00.000Z",
    seededAt: "2026-12-01T10:00:00.000Z",
    refreshFailing: false,
    refreshRejected: false,
  };
  const expired = { ...stored, expiresAt: "2026-12-02T14:00:00.000Z" };
  assert.equal(opsTokenServes(stored, now), true);
  assert.equal(opsTokenServes(expired, now), true);
  // Seeded before the client credentials reached Oxygen: fine for an hour.
  assert.equal(opsTokenServes({ ...stored, canRefresh: false }, now), true);
  assert.equal(opsTokenServes({ ...expired, canRefresh: false }, now), false);
  assert.equal(
    opsTokenServes(
      { ...expired, refreshFailing: true, refreshRejected: true },
      now,
    ),
    false,
  );
  // The static token is the fallback in every case.
  assert.equal(
    opsTokenServes({ ...expired, canRefresh: false, envToken: true }, now),
    true,
  );
  assert.equal(opsTokenServes({ ...stored, stored: null }, now), false);
  assert.equal(opsTokenServes(null, now), false);

  const area = (opsToken) =>
    buildOpsStatus({ now, sources: [], opsToken }).areas.find(
      (a) => a.id === "request-form",
    );
  const tokenRow = (opsToken) =>
    area(opsToken).checks.find(
      (c) => c.label === "Shopify token for saving requests",
    );
  assert.equal(tokenRow(stored).ok, true);
  const stuck = { ...expired, canRefresh: false };
  assert.equal(tokenRow(stuck).ok, false);
  assert.match(tokenRow(stuck).text, /expired and can't be refreshed/);
  assert.match(area(stuck).next.text, /OPS_SHOPIFY_CLIENT_ID/);
  assert.match(
    tokenRow({ ...stuck, stored: false }).text,
    /No ops token on Oxygen/,
  );
});

test("the request form is in use without the optional owner email", () => {
  const base = today();
  const working = buildOpsStatus({
    ...base,
    requestEmail: false,
    requestForm: { lastRequestAt: "2026-11-19T12:00:00Z" },
  });
  const area = working.areas.find((a) => a.id === "request-form");
  assert.equal(area.stage, 4);
  assert.match(area.next.text, /^Optional:/);
  assert.equal(step(working.rob, "Get the Request this piece form").done, true);

  const untested = buildOpsStatus(base);
  const before = untested.areas.find((a) => a.id === "request-form");
  assert.equal(before.stage, 2);
  assert.match(before.next.text, /test request/);
  assert.equal(
    step(untested.rob, "Get the Request this piece form").done,
    false,
  );
});
