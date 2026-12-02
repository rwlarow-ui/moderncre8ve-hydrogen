/**
 * The ops Admin token (ADR-0011): stored expiring token, refresh before
 * expiry and on 401, serialised refreshes, env fallback, and no secret in
 * logs or browser-bound status. Runs the real SQL in PGlite.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  fetchWithOpsAdminToken,
  getOpsAdminToken,
  loadOpsAdminTokenStatus,
  opsTokenKeepAlive,
  resetOpsAdminTokenCache,
  seedOpsAdminToken,
  sha256Hex,
} from "../app/utils/ops-admin-token.server.js";
import { adminGraphql } from "../app/utils/ops-dashboard.server.js";
import { buildOpsStatus } from "../app/utils/ops-status.js";
import { upsertTaggedCustomer } from "../app/utils/trade-application.server.js";

const ENC_KEY = "a".repeat(64);
const SHOP = "moderncre8ve.myshopify.com";
const SECRETS = [
  "shpat_seed_access",
  "shprt_seed_refresh",
  "client-secret-xyz",
  "shpat_static_env",
];

const baseEnv = {
  OPS_SUPABASE_URL: "https://database.example.test",
  OPS_SUPABASE_SECRET_KEY: "sb_secret_test",
  OPS_CONNECTION_ENCRYPTION_KEY: ENC_KEY,
  OPS_SHOPIFY_CLIENT_ID: "client-id",
  OPS_SHOPIFY_CLIENT_SECRET: "client-secret-xyz",
  PUBLIC_STORE_DOMAIN: SHOP,
  OPS_ADMIN_API_TOKEN: "shpat_static_env",
};

async function freshDb({ withSql = true } = {}) {
  const db = new PGlite();
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  if (withSql) {
    const sql = readFileSync(
      new URL("../scripts/sql/ops-admin-token.sql", import.meta.url),
      "utf8",
    );
    await db.exec(sql);
    await db.exec(sql); // reapplying is safe
  }
  return db;
}

/**
 * A fake world: PGlite behind PostgREST-style RPC, and a Shopify that issues
 * rotating token pairs and accepts only the newest access token.
 */
function world(db, { refreshDelay = 0, refreshStatus = 200 } = {}) {
  const state = {
    refreshCalls: [],
    adminCalls: [],
    valid: new Set(["shpat_seed_access", "shpat_static_env"]),
    issued: 0,
    refreshStatus,
  };
  const handler = async (input, init = {}) => {
    const url = new URL(String(input?.url ?? input));
    if (url.hostname === "database.example.test") {
      const fn = url.pathname.replace("/rest/v1/rpc/", "");
      const args = Object.entries(JSON.parse(init.body || "{}"));
      try {
        const result = await db.query(
          `select ${fn}(${args.map(([k], i) => `${k} => $${i + 1}`).join(",")}) as value`,
          args.map(([, v]) => v),
        );
        return Response.json(result.rows[0].value);
      } catch (error) {
        // Like PostgREST: a function that doesn't exist yet is a 404.
        const missing = /function .* does not exist/.test(error.message);
        return Response.json(
          { message: error.message },
          { status: missing ? 404 : 400 },
        );
      }
    }
    if (url.hostname === SHOP && url.pathname === "/admin/oauth/access_token") {
      const form = new URLSearchParams(init.body);
      state.refreshCalls.push(Object.fromEntries(form));
      if (refreshDelay) {
        await new Promise((r) => setTimeout(r, refreshDelay));
      }
      if (state.refreshStatus === "network") {
        throw new TypeError("fetch failed");
      }
      if (state.refreshStatus !== 200) {
        return Response.json(
          { error: "invalid_request", echo: form.get("refresh_token") },
          { status: state.refreshStatus },
        );
      }
      state.issued += 1;
      const access = `shpat_refreshed_${state.issued}`;
      state.valid.add(access);
      return Response.json({
        access_token: access,
        refresh_token: `shprt_refreshed_${state.issued}`,
        expires_in: 3600,
        refresh_token_expires_in: 7776000,
        scope: "read_orders,write_orders",
      });
    }
    if (url.hostname === SHOP && url.pathname.endsWith("/graphql.json")) {
      const token = init.headers["X-Shopify-Access-Token"];
      state.adminCalls.push(token);
      if (!state.valid.has(token)) {
        return Response.json({ errors: "[API] Invalid" }, { status: 401 });
      }
      return Response.json({ data: { ok: true, token } });
    }
    throw new Error(`Unexpected fetch ${url}`);
  };
  return { state, handler };
}

async function withFetch(handler, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  resetOpsAdminTokenCache();
  try {
    return await fn();
  } finally {
    globalThis.fetch = original;
    resetOpsAdminTokenCache();
  }
}

/** Captures console output so tests can prove no secret is ever logged. */
async function captureLogs(fn) {
  const lines = [];
  const saved = {};
  for (const level of ["log", "info", "warn", "error", "debug"]) {
    saved[level] = console[level];
    console[level] = (...args) => lines.push(args.map(String).join(" "));
  }
  try {
    await fn();
  } finally {
    Object.assign(console, saved);
  }
  return lines;
}

const seed = (env, now, expiresIn = 3600) =>
  seedOpsAdminToken(
    env,
    {
      access_token: "shpat_seed_access",
      refresh_token: "shprt_seed_refresh",
      expires_in: expiresIn,
      refresh_token_expires_in: 7776000,
      scope: "read_orders,write_orders",
    },
    { now },
  );

test("falls back to the static env token when nothing is stored", async () => {
  // No database at all.
  assert.deepEqual(
    await getOpsAdminToken({ OPS_ADMIN_API_TOKEN: "shpat_static_env" }),
    { token: "shpat_static_env", source: "env" },
  );
  assert.equal(await getOpsAdminToken({}), null);

  // Table exists but nothing is seeded.
  const db = await freshDb();
  const { handler } = world(db);
  await withFetch(handler, async () => {
    const credential = await getOpsAdminToken(baseEnv);
    assert.deepEqual(credential, { token: "shpat_static_env", source: "env" });
  });

  // SQL not run yet: deploying alone changes nothing.
  // With no token at all, the log names why a stored one can't be seen.
  assert.deepEqual(await opsTokenKeepAlive({}), {
    ok: true,
    source: "none",
    problem: "store_not_configured",
  });
  const bare = await freshDb({ withSql: false });
  const logs = await captureLogs(() =>
    withFetch(world(bare).handler, async () => {
      const credential = await getOpsAdminToken(baseEnv);
      assert.equal(credential.source, "env");
      assert.equal(credential.token, "shpat_static_env");
      const status = await loadOpsAdminTokenStatus(baseEnv);
      assert.equal(status.stored, null);
    }),
  );
  assert.ok(logs.some((l) => l.includes("ops-admin-token")));
});

test("uses the stored token while it has time left, without refreshing", async () => {
  const db = await freshDb();
  const { state, handler } = world(db);
  await withFetch(handler, async () => {
    const t0 = Date.now();
    await seed(baseEnv, t0);
    const credential = await getOpsAdminToken(baseEnv, { now: () => t0 });
    assert.equal(credential.token, "shpat_seed_access");
    assert.equal(credential.source, "stored");
    assert.equal(state.refreshCalls.length, 0);
    // The sealed row holds no plaintext token.
    const { rows } = await db.query("select * from ops_admin_tokens");
    const dump = JSON.stringify(rows);
    for (const secret of SECRETS) {
      assert.ok(!dump.includes(secret));
    }
    assert.equal(
      rows[0].refresh_token_hash,
      await sha256Hex("shprt_seed_refresh"),
    );
  });
});

test("refreshes shortly before expiry and stores the rotated pair", async () => {
  const db = await freshDb();
  const { state, handler } = world(db);
  await withFetch(handler, async () => {
    const t0 = Date.now();
    await seed(baseEnv, t0, 4 * 60); // 4 minutes left: inside the margin
    const credential = await getOpsAdminToken(baseEnv, { now: () => t0 });
    assert.equal(credential.token, "shpat_refreshed_1");
    assert.equal(state.refreshCalls.length, 1);
    assert.deepEqual(state.refreshCalls[0], {
      client_id: "client-id",
      client_secret: "client-secret-xyz",
      grant_type: "refresh_token",
      refresh_token: "shprt_seed_refresh",
    });
    const { rows } = await db.query(
      "select refresh_token_hash, expires_at, last_refresh_at, refresh_lock_id from ops_admin_tokens",
    );
    assert.equal(
      rows[0].refresh_token_hash,
      await sha256Hex("shprt_refreshed_1"),
    );
    assert.ok(rows[0].expires_at.getTime() > t0 + 59 * 60_000);
    assert.ok(rows[0].last_refresh_at);
    assert.equal(rows[0].refresh_lock_id, null);

    // The next call (another isolate, cache cleared) uses the stored new
    // token and refreshes from the new refresh token only when due.
    resetOpsAdminTokenCache();
    const again = await getOpsAdminToken(baseEnv, { now: () => t0 });
    assert.equal(again.token, "shpat_refreshed_1");
    assert.equal(state.refreshCalls.length, 1);
    resetOpsAdminTokenCache();
    await getOpsAdminToken(baseEnv, { now: () => t0 + 58 * 60_000 });
    assert.equal(state.refreshCalls.length, 2);
    assert.equal(state.refreshCalls[1].refresh_token, "shprt_refreshed_1");
  });
});

test("a 401 from the Admin API forces one refresh and one retry", async () => {
  const db = await freshDb();
  const { state, handler } = world(db);
  await withFetch(handler, async () => {
    await seed(baseEnv, Date.now());
    state.valid.delete("shpat_seed_access"); // e.g. expired early or revoked
    const data = await adminGraphql(baseEnv, "{ ok }");
    assert.equal(data.token, "shpat_refreshed_1");
    assert.deepEqual(state.adminCalls, [
      "shpat_seed_access",
      "shpat_refreshed_1",
    ]);
    assert.equal(state.refreshCalls.length, 1);

    // A 401 on the static env token is not retried (nothing to refresh).
    resetOpsAdminTokenCache();
    state.adminCalls.length = 0;
    const response = await fetchWithOpsAdminToken(
      { OPS_ADMIN_API_TOKEN: "shpat_unknown", PUBLIC_STORE_DOMAIN: SHOP },
      `https://${SHOP}/admin/api/2026-01/graphql.json`,
      { method: "POST", headers: {}, body: "{}" },
    );
    assert.equal(response.status, 401);
    assert.deepEqual(state.adminCalls, ["shpat_unknown"]);
  });
});

test("concurrent requests rotate the refresh token exactly once", async () => {
  const db = await freshDb();
  const { state, handler } = world(db, { refreshDelay: 50 });
  await withFetch(handler, async () => {
    const t0 = Date.now();
    await seed(baseEnv, t0, 60);
    // A second module instance stands in for a second Oxygen isolate: it
    // has its own cache and back-off, and requests never share a promise,
    // so only the database lease keeps them from refreshing twice.
    const other = await import(
      "../app/utils/ops-admin-token.server.js?isolate=b"
    );
    const options = (now) => ({
      now: () => now,
      sleep: () => new Promise((r) => setTimeout(r, 30)),
      waitSteps: [1, 1, 1, 1, 1, 1],
    });

    // Expired: whoever loses the lease waits for the rotated row.
    const expired = options(t0 + 2 * 60_000);
    const results = await Promise.all([
      getOpsAdminToken(baseEnv, expired),
      getOpsAdminToken(baseEnv, expired),
      getOpsAdminToken(baseEnv, expired),
      other.getOpsAdminToken(baseEnv, expired),
      other.getOpsAdminToken(baseEnv, expired),
    ]);
    assert.equal(state.refreshCalls.length, 1);
    for (const r of results) {
      assert.equal(r.token, "shpat_refreshed_1");
      assert.equal(r.source, "stored");
    }

    // Due but still valid: losers don't wait, they use the current token.
    resetOpsAdminTokenCache();
    other.resetOpsAdminTokenCache();
    const due = options(t0 + 58 * 60_000);
    const [a, b] = await Promise.all([
      getOpsAdminToken(baseEnv, due),
      other.getOpsAdminToken(baseEnv, due),
    ]);
    assert.equal(state.refreshCalls.length, 2);
    assert.deepEqual([a.token, b.token].sort(), [
      "shpat_refreshed_1",
      "shpat_refreshed_2",
    ]);
    other.resetOpsAdminTokenCache();
  });
});

test("the database lease and conditional save stop a stale rotation", async () => {
  const db = await freshDb();
  const { handler } = world(db);
  await withFetch(handler, async () => {
    await seed(baseEnv, Date.now());
    const hash = await sha256Hex("shprt_seed_refresh");
    const call = async (sql, params) =>
      (await db.query(sql, params)).rows[0].value;
    const claim = (lock) =>
      call(
        "select ops_admin_token_claim(p_refresh_hash => $1, p_lock_id => $2, p_lease_seconds => 30) as value",
        [hash, lock],
      );
    assert.equal(await claim("00000000-0000-4000-8000-000000000001"), true);
    assert.equal(await claim("00000000-0000-4000-8000-000000000002"), false);
    // A claim keyed on a refresh token that is no longer stored never wins.
    assert.equal(
      await call(
        "select ops_admin_token_claim(p_refresh_hash => $1, p_lock_id => $2, p_lease_seconds => 30) as value",
        ["0".repeat(64), "00000000-0000-4000-8000-000000000003"],
      ),
      false,
    );
    const save = (oldHash, newHash) =>
      call(
        "select ops_admin_token_save(p_old_hash => $1, p_secret => 'x', p_refresh_hash => $2, p_scope => '', p_expires_at => now(), p_refresh_expires_at => null) as value",
        [oldHash, newHash],
      );
    assert.equal(await save(hash, "1".repeat(64)), true);
    // The second writer rotated the same old token: its save is refused.
    assert.equal(await save(hash, "2".repeat(64)), false);
    const { rows } = await db.query(
      "select refresh_token_hash, refresh_lock_id from ops_admin_tokens",
    );
    assert.equal(rows[0].refresh_token_hash, "1".repeat(64));
    assert.equal(rows[0].refresh_lock_id, null);
    // A lease left by a worker that died expires on its own.
    await db.query(
      "update ops_admin_tokens set refresh_lock_id = $1, refresh_lock_until = now() - interval '1 second'",
      ["00000000-0000-4000-8000-000000000009"],
    );
    assert.equal(
      await call(
        "select ops_admin_token_claim(p_refresh_hash => $1, p_lock_id => $2, p_lease_seconds => 30) as value",
        ["1".repeat(64), "00000000-0000-4000-8000-000000000004"],
      ),
      true,
    );
  });
});

test("a rejected refresh is recorded and falls back once the token expires", async () => {
  const db = await freshDb();
  const { state, handler } = world(db, { refreshStatus: 401 });
  await withFetch(handler, async () => {
    const t0 = Date.now();
    await seed(baseEnv, t0, 60);
    // Still valid for a minute: keep using it.
    const soon = await getOpsAdminToken(baseEnv, { now: () => t0 });
    assert.equal(soon.token, "shpat_seed_access");
    const status = await loadOpsAdminTokenStatus(baseEnv);
    assert.equal(status.refreshFailing, true);
    assert.equal(status.refreshRejected, true);
    // Lease released, so a re-mint or retry isn't blocked.
    const { rows } = await db.query(
      "select refresh_lock_id, last_error from ops_admin_tokens",
    );
    assert.equal(rows[0].refresh_lock_id, null);
    assert.equal(rows[0].last_error, "rejected");
    // Expired and unrefreshable: the static env token is all that's left.
    resetOpsAdminTokenCache();
    const later = await getOpsAdminToken(baseEnv, {
      now: () => t0 + 2 * 60_000,
    });
    assert.deepEqual(later, { token: "shpat_static_env", source: "env" });
    assert.equal(state.refreshCalls.length, 2);
  });
});

test("the public forms never use the full-scope token, stored or not", async () => {
  const db = await freshDb();
  const { state, handler } = world(db);
  await withFetch(handler, async () => {
    const fullOnly = {
      PUBLIC_STORE_DOMAIN: SHOP,
      SHOPIFY_ADMIN_API_TOKEN: "shpat_full_scope",
    };
    const submit = (env) =>
      upsertTaggedCustomer(env, { email: "a@b.co" }, { tag: "t", note: "n" });
    await assert.rejects(() => submit(fullOnly), /not configured/);
    // With a stored ops token and the full-scope token both present, the
    // forms still only send the ops token.
    await seed(baseEnv, Date.now());
    await submit({ ...baseEnv, SHOPIFY_ADMIN_API_TOKEN: "shpat_full_scope" })
      // The fake Admin API answers every query with { ok }, so the
      // customer step fails after the token was used; only the token matters.
      .catch(() => null);
    assert.ok(state.adminCalls.length > 0);
    assert.ok(state.adminCalls.every((t) => t === "shpat_seed_access"));
  });
});

test("no token or secret is logged or reaches the status page", async () => {
  const db = await freshDb();
  const browserBound = [];
  const logs = await captureLogs(async () => {
    for (const refreshStatus of [401, 500, 400, "network", 200]) {
      const { state, handler } = world(db, { refreshStatus });
      await withFetch(handler, async () => {
        const t0 = Date.now();
        await seed(baseEnv, t0, 60);
        await getOpsAdminToken(baseEnv, { now: () => t0 + 2 * 60_000 });
        state.valid.clear();
        await adminGraphql(baseEnv, "{ ok }").catch(() => null);
        const status = await loadOpsAdminTokenStatus(baseEnv);
        for (const [key, value] of Object.entries(status)) {
          assert.ok(
            value === null ||
              typeof value === "boolean" ||
              /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value),
            `${key} must be a boolean or a date`,
          );
        }
        browserBound.push(
          JSON.stringify(
            buildOpsStatus({
              now: new Date().toISOString(),
              opsToken: status,
              sources: [],
            }),
          ),
        );
      });
    }
    // Missing client credentials can't refresh: it says so without secrets.
    await withFetch(world(db).handler, async () => {
      const t0 = Date.now();
      await seed(baseEnv, t0, 60);
      const { OPS_SHOPIFY_CLIENT_SECRET: _s, ...noClient } = baseEnv;
      await getOpsAdminToken(noClient, { now: () => t0 });
      browserBound.push(
        JSON.stringify(await loadOpsAdminTokenStatus(noClient)),
      );
    });
  });
  assert.ok(logs.length > 0, "failures are logged");
  const everything = [...logs, ...browserBound].join("\n");
  for (const secret of [
    ...SECRETS,
    "shprt_refreshed",
    "shpat_refreshed",
    "sb_secret_test",
    ENC_KEY,
  ]) {
    assert.ok(!everything.includes(secret), `leaked ${secret}`);
  }
});

test("the care-tick keep-alive fails only when a seeded token can't be kept alive", async () => {
  // Nothing to keep alive yet: no database, SQL not run, or nothing seeded.
  assert.deepEqual(
    await opsTokenKeepAlive({ OPS_ADMIN_API_TOKEN: "shpat_static_env" }),
    { ok: true, source: "env", problem: null },
  );
  const bare = await freshDb({ withSql: false });
  await withFetch(world(bare).handler, async () => {
    assert.deepEqual(await opsTokenKeepAlive(baseEnv), {
      ok: true,
      source: "env",
      problem: null,
    });
  });
  const db = await freshDb();
  await withFetch(world(db).handler, async () => {
    assert.equal((await opsTokenKeepAlive(baseEnv)).ok, true);
  });

  // Seeded and refreshing: ok, and the refresh happens.
  const healthy = world(db);
  await withFetch(healthy.handler, async () => {
    const t0 = Date.now();
    await seed(baseEnv, t0, 60);
    const result = await opsTokenKeepAlive(baseEnv, { now: () => t0 });
    assert.deepEqual(result, { ok: true, source: "stored", problem: null });
    assert.equal(healthy.state.refreshCalls.length, 1);
  });

  // Seeded, expired, and Shopify rejects the refresh: the worker must fail
  // even though the static env token is still there as a fallback.
  const rejected = world(db, { refreshStatus: 401 });
  await withFetch(rejected.handler, async () => {
    const t0 = Date.now();
    await seed(baseEnv, t0, 60);
    const result = await opsTokenKeepAlive(baseEnv, {
      now: () => t0 + 2 * 60_000,
    });
    assert.deepEqual(result, {
      ok: false,
      source: "env",
      problem: "refresh_rejected",
    });
  });

  // Seeded, expired, refresh unavailable (5xx): no usable stored token.
  const down = world(db, { refreshStatus: 503 });
  await withFetch(down.handler, async () => {
    const t0 = Date.now();
    await seed(baseEnv, t0, 60);
    const result = await opsTokenKeepAlive(baseEnv, {
      now: () => t0 + 2 * 60_000,
    });
    assert.deepEqual(result, {
      ok: false,
      source: "env",
      problem: "no_usable_stored_token",
    });
  });

  // The Ops database itself is unreachable.
  const unreachable = async (input, init) => {
    const url = new URL(String(input?.url ?? input));
    if (url.hostname === "database.example.test") {
      return new Response("upstream down", { status: 503 });
    }
    return world(db).handler(input, init);
  };
  await withFetch(unreachable, async () => {
    assert.deepEqual(await opsTokenKeepAlive(baseEnv), {
      ok: false,
      source: "env",
      problem: "store_unreachable",
    });
  });
});
