/**
 * scripts/check-expiring-ops-token.mjs: the read-only checklist for the
 * expiring ops Admin token (ADR-0011, tech debt #21 step 30).
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildExpiringTokenReport,
  readStoredStatus,
} from "../scripts/check-expiring-ops-token.mjs";

const SECRETS = ["sb_secret_test", "client-secret-xyz", "shpat_static_env"];
const store = {
  OPS_SUPABASE_URL: "https://database.example.test",
  OPS_SUPABASE_SECRET_KEY: "sb_secret_test",
};
const full = {
  ...store,
  OPS_CONNECTION_ENCRYPTION_KEY: "a".repeat(64),
  OPS_SHOPIFY_CLIENT_ID: "client-id",
  OPS_SHOPIFY_CLIENT_SECRET: "client-secret-xyz",
  PUBLIC_STORE_DOMAIN: "moderncre8ve.myshopify.com",
  OPS_ADMIN_API_TOKEN: "shpat_static_env",
};
const NOW = Date.parse("2026-12-04T12:00:00Z");
const seeded = {
  stored: true,
  seeded_at: "2026-12-04T10:00:00Z",
  last_refresh_at: "2026-12-04T11:30:00Z",
  expires_at: "2026-12-04T12:30:00Z",
  refresh_expires_at: "2027-03-04T10:00:00Z",
  last_error: null,
};
const report = (env, status) =>
  buildExpiringTokenReport(env, status, { now: NOW });

test("no Ops database settings: says which names are missing", () => {
  const r = report({}, { state: "no_store" });
  assert.equal(r.ready, false);
  assert.equal(r.source, "none");
  assert.match(r.next, /OPS_SUPABASE_URL and OPS_SUPABASE_SECRET_KEY/);
});

test("SQL not applied points at step 1", () => {
  const r = report(full, { state: "sql_not_run" });
  assert.match(r.next, /ops-admin-token\.sql/);
  assert.equal(r.source, "static");
});

test("empty table (the 2026-12-04 cloud state): mint first, static in use", () => {
  const env = { ...store, OPS_ADMIN_API_TOKEN: "shpat_static_env" };
  const r = report(env, { state: "ok", row: { stored: false } });
  assert.equal(r.ready, false);
  assert.equal(r.source, "static");
  assert.match(r.next, /get-admin-token\.mjs --ops/);
  const text = r.lines.join("\n");
  assert.match(text, /ok {4}Token SQL applied/);
  assert.match(
    text,
    /todo {2}Expiring token seeded: the ops_admin_tokens table is empty/,
  );
  assert.match(text, /missing OPS_CONNECTION_ENCRYPTION_KEY/);
  assert.match(
    text,
    /missing OPS_SHOPIFY_CLIENT_ID, OPS_SHOPIFY_CLIENT_SECRET, PUBLIC_STORE_DOMAIN/,
  );
});

test("seeded but no key here: static still in use, next is the key", () => {
  const env = { ...store, OPS_ADMIN_API_TOKEN: "shpat_static_env" };
  const r = report(env, { state: "ok", row: seeded });
  assert.equal(r.source, "static");
  assert.match(r.next, /OPS_CONNECTION_ENCRYPTION_KEY/);
  assert.match(r.next, /never paste/);
});

test("a malformed key is called out without echoing it", () => {
  const env = { ...full, OPS_CONNECTION_ENCRYPTION_KEY: "not-hex-value" };
  const r = report(env, { state: "ok", row: seeded });
  const text = r.lines.join("\n");
  assert.match(text, /not 64 hex characters/);
  assert.ok(!text.includes("not-hex-value"));
});

test("readable but not refreshable: stored in use, not yet ready", () => {
  const { OPS_SHOPIFY_CLIENT_SECRET: _, ...env } = full;
  const r = report(env, { state: "ok", row: seeded });
  assert.equal(r.source, "stored");
  assert.equal(r.ready, false);
  assert.match(r.next, /OPS_SHOPIFY_CLIENT_SECRET/);
});

test("everything in place: ready, nothing next, dates shown", () => {
  const r = report(full, { state: "ok", row: seeded });
  assert.equal(r.ready, true);
  assert.equal(r.source, "stored");
  assert.equal(r.next, null);
  assert.match(
    r.lines.join("\n"),
    /refresh token good until 2027-03-04T10:00Z/,
  );
});

test("a rejected refresh falls back to static and asks for a re-mint", () => {
  const r = report(full, {
    state: "ok",
    row: { ...seeded, last_error: "rejected" },
  });
  assert.equal(r.ready, false);
  assert.equal(r.source, "static");
  assert.match(r.next, /Re-mint/);
});

test("no secret value ever appears in the report", () => {
  for (const status of [
    { state: "no_store" },
    { state: "sql_not_run" },
    { state: "unreachable" },
    { state: "ok", row: { stored: false } },
    { state: "ok", row: seeded },
  ]) {
    const r = report(full, status);
    const text = `${r.lines.join("\n")}\n${r.next}`;
    for (const secret of [...SECRETS, "a".repeat(64)]) {
      assert.ok(!text.includes(secret), `leaked in ${status.state}`);
    }
  }
});

test("readStoredStatus maps the database answers", async () => {
  assert.deepEqual(await readStoredStatus({}), { state: "no_store" });
  const calls = [];
  const ok = await readStoredStatus(store, async (_env, name, body) => {
    calls.push([name, body]);
    return { stored: false };
  });
  assert.deepEqual(ok, { state: "ok", row: { stored: false } });
  assert.deepEqual(calls, [["ops_admin_token_status", {}]]);
  const fail = (status) => async () => {
    throw new Error(`Ops storage request failed (${status}).`);
  };
  assert.equal((await readStoredStatus(store, fail(404))).state, "sql_not_run");
  assert.equal((await readStoredStatus(store, fail(401))).state, "unreachable");
});
