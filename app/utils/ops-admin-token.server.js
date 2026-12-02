/**
 * The ops Dev Dashboard app's Admin API token (ADR-0011).
 *
 * Shopify's expiring offline access tokens last an hour and come with a
 * refresh token (90 days, rotated on every refresh). This module is the one
 * place that hands out the ops token:
 *
 *  - A token seeded by `scripts/get-admin-token.mjs --ops` lives sealed
 *    (A256GCM, OPS_CONNECTION_ENCRYPTION_KEY) in the `ops_admin_tokens` row
 *    (scripts/sql/ops-admin-token.sql). It is refreshed a few minutes before
 *    it expires, and once more when the Admin API answers 401.
 *  - Refreshes are serialised across isolates by a database lease keyed on
 *    the refresh token's hash, so two requests can never both rotate the
 *    same refresh token. Requests never share a promise: on Oxygen a promise
 *    started by one request can be cancelled with it, stranding the other.
 *  - With no stored row (or no database), it returns the static
 *    OPS_ADMIN_API_TOKEN, so deploying this alone changes nothing.
 *
 * It never returns or falls back to SHOPIFY_ADMIN_API_TOKEN: callers that may
 * use the full-scope token add that fallback themselves. Nothing here logs a
 * token, a refresh token, or a Shopify response body.
 */
import { CompactEncrypt, compactDecrypt } from "jose";
import { hasOpsStore, opsRpc } from "./ops-store.server.js";

/** Refresh when the access token has less than this left. */
export const REFRESH_MARGIN_MS = 5 * 60_000;
/** How long an isolate trusts its copy of the row before re-reading it. */
const CACHE_MS = 60_000;
const LEASE_SECONDS = 30;
/** Back-off while another worker holds the refresh lease (~3.25 s total). */
const WAIT_STEPS_MS = [250, 500, 1000, 1500];

/** @type {{ key: string, at: number, stored: any } | null} */
let cache = null;
/** @type {{ hash: string, until: number } | null} */
let backoff = null;
const BACKOFF_MS = 30_000;

/** Tests only: forget the isolate's cached row and refresh back-off. */
export function resetOpsAdminTokenCache() {
  cache = null;
  backoff = null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function warn(message) {
  // Fixed strings and status codes only: never a token or a response body.
  console.warn(`[ops-admin-token] ${message}`);
}

function keyBytes(env) {
  const hex = env.OPS_CONNECTION_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(hex)) {
    return null;
  }
  return Uint8Array.from(hex.match(/../g), (s) => Number.parseInt(s, 16));
}

/** The database and encryption key a stored token needs. */
export function opsTokenStoreConfigured(env) {
  return hasOpsStore(env) && Boolean(keyBytes(env));
}

/** Client credentials the refresh grant needs on the server. */
export function opsTokenClientConfigured(env) {
  return Boolean(
    env.OPS_SHOPIFY_CLIENT_ID &&
      env.OPS_SHOPIFY_CLIENT_SECRET &&
      env.PUBLIC_STORE_DOMAIN,
  );
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

async function seal(env, accessToken, refreshToken) {
  return new CompactEncrypt(
    new TextEncoder().encode(
      JSON.stringify({
        access_token: accessToken,
        refresh_token: refreshToken,
      }),
    ),
  )
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(keyBytes(env));
}

async function unseal(env, jwe) {
  const { plaintext } = await compactDecrypt(jwe, keyBytes(env));
  return JSON.parse(new TextDecoder().decode(plaintext));
}

const toMs = (value) => (value ? Date.parse(value) : null);

/** Reads and decrypts the row; null when nothing is seeded. Throws on I/O. */
async function readStored(env) {
  const row = await opsRpc(env, "ops_admin_token_read", {});
  if (!row?.secret) {
    return null;
  }
  const secret = await unseal(env, row.secret);
  return {
    accessToken: secret.access_token,
    refreshToken: secret.refresh_token,
    refreshHash: row.refresh_token_hash,
    expiresAt: toMs(row.expires_at),
    refreshExpiresAt: toMs(row.refresh_expires_at),
  };
}

/** Cached per isolate for CACHE_MS. A failed read caches as "nothing stored". */
async function loadStored(env, now, { fresh = false } = {}) {
  const key = env.OPS_SUPABASE_URL;
  if (!fresh && cache && cache.key === key && now - cache.at < CACHE_MS) {
    return cache.stored;
  }
  let stored = null;
  try {
    stored = await readStored(env);
  } catch {
    warn(
      "stored token unavailable; using OPS_ADMIN_API_TOKEN (run scripts/sql/ops-admin-token.sql?)",
    );
  }
  cache = { key, at: now, stored };
  return stored;
}

function remember(env, now, stored) {
  cache = { key: env.OPS_SUPABASE_URL, at: now, stored };
}

const credentialFrom = (stored) => ({
  token: stored.accessToken,
  source: "stored",
  expiresAt: stored.expiresAt,
});

/** Builds the stored shape from a Shopify token response. */
function fromTokenResponse(body, now) {
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: now + (Number(body.expires_in) || 3600) * 1000,
    refreshExpiresAt: body.refresh_token_expires_in
      ? now + Number(body.refresh_token_expires_in) * 1000
      : null,
    scope: typeof body.scope === "string" ? body.scope : "",
  };
}

const iso = (ms) => (ms ? new Date(ms).toISOString() : null);

/**
 * Seeds (or replaces) the stored token from a Shopify token response that
 * carries a refresh token. Used by `scripts/get-admin-token.mjs --ops`.
 * Returns only dates and the scope, never a token.
 */
export async function seedOpsAdminToken(env, body, { now = Date.now() } = {}) {
  if (!opsTokenStoreConfigured(env)) {
    throw new Error(
      "OPS_SUPABASE_URL, OPS_SUPABASE_SECRET_KEY and OPS_CONNECTION_ENCRYPTION_KEY are required to store the token.",
    );
  }
  if (!body?.access_token || !body?.refresh_token) {
    throw new Error(
      "Shopify did not return an expiring token pair (was expiring=1 sent?).",
    );
  }
  const next = fromTokenResponse(body, now);
  await opsRpc(env, "ops_admin_token_seed", {
    p_secret: await seal(env, next.accessToken, next.refreshToken),
    p_refresh_hash: await sha256Hex(next.refreshToken),
    p_scope: next.scope,
    p_expires_at: iso(next.expiresAt),
    p_refresh_expires_at: iso(next.refreshExpiresAt),
  });
  cache = null;
  return {
    scope: next.scope,
    expiresAt: iso(next.expiresAt),
    refreshExpiresAt: iso(next.refreshExpiresAt),
  };
}

async function release(env, refreshHash, lockId, error) {
  try {
    await opsRpc(env, "ops_admin_token_release", {
      p_refresh_hash: refreshHash,
      p_lock_id: lockId,
      p_error: error,
    });
  } catch {
    warn("couldn't record the refresh failure");
  }
}

/**
 * Another worker holds the lease. While the current access token is still
 * valid (the usual case: refreshes start 5 minutes early) use it at once;
 * otherwise wait briefly for the rotated row to appear.
 */
async function waitForRotation(env, stored, options) {
  if (!options.force && stored.expiresAt > (options.now ?? Date.now)()) {
    return null;
  }
  for (const ms of options.waitSteps ?? WAIT_STEPS_MS) {
    await (options.sleep ?? sleep)(ms);
    let current = null;
    try {
      current = await readStored(env);
    } catch {
      return null;
    }
    if (current && current.refreshHash !== stored.refreshHash) {
      remember(env, (options.now ?? Date.now)(), current);
      return current;
    }
  }
  return null;
}

/** One refresh attempt. Resolves to the new stored shape, or null. */
async function refreshStored(env, stored, options) {
  const now = options.now ?? Date.now;
  const fetchImpl = options.fetchImpl ?? fetch;
  if (!opsTokenClientConfigured(env)) {
    // /ops/status reports this from the env; no database write per request.
    warn(
      "OPS_SHOPIFY_CLIENT_ID / OPS_SHOPIFY_CLIENT_SECRET not set; can't refresh",
    );
    return null;
  }
  const lockId = crypto.randomUUID();
  let claimed = false;
  try {
    claimed = await opsRpc(env, "ops_admin_token_claim", {
      p_refresh_hash: stored.refreshHash,
      p_lock_id: lockId,
      p_lease_seconds: LEASE_SECONDS,
    });
  } catch {
    warn("couldn't take the refresh lease");
    return null;
  }
  if (claimed !== true) {
    return waitForRotation(env, stored, options);
  }

  let response;
  try {
    response = await fetchImpl(
      `https://${env.PUBLIC_STORE_DOMAIN}/admin/oauth/access_token`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: new URLSearchParams({
          client_id: env.OPS_SHOPIFY_CLIENT_ID,
          client_secret: env.OPS_SHOPIFY_CLIENT_SECRET,
          grant_type: "refresh_token",
          refresh_token: stored.refreshToken,
        }).toString(),
        signal: AbortSignal.timeout(10_000),
      },
    );
  } catch {
    warn("refresh request didn't reach Shopify");
    await release(env, stored.refreshHash, lockId, "unavailable");
    return null;
  }
  if (!response.ok) {
    // 401 is terminal (expired, replaced or revoked refresh token: re-mint);
    // 429/5xx are transient and retried with the same refresh token later.
    const code =
      response.status === 401
        ? "rejected"
        : response.status === 429 || response.status >= 500
          ? "unavailable"
          : "failed";
    warn(`refresh failed (${response.status})`);
    await release(env, stored.refreshHash, lockId, code);
    return null;
  }
  let body;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!body?.access_token || !body?.refresh_token) {
    warn("refresh response had no token pair");
    await release(env, stored.refreshHash, lockId, "failed");
    return null;
  }
  const next = fromTokenResponse(body, now());
  next.refreshHash = await sha256Hex(next.refreshToken);
  try {
    const saved = await opsRpc(env, "ops_admin_token_save", {
      p_old_hash: stored.refreshHash,
      p_secret: await seal(env, next.accessToken, next.refreshToken),
      p_refresh_hash: next.refreshHash,
      p_scope: next.scope,
      p_expires_at: iso(next.expiresAt),
      p_refresh_expires_at: iso(next.refreshExpiresAt),
    });
    if (saved !== true) {
      warn("a newer token was stored first; using this one once");
    }
  } catch {
    // The refresh token we presented stays valid until the new one is used,
    // so the stored row still works; this request uses the new access token.
    warn("couldn't store the refreshed token");
  }
  remember(env, now(), next);
  return next;
}

async function refreshOnce(env, stored, options) {
  const now = (options.now ?? Date.now)();
  // After a failed attempt, give Shopify (or the other worker) a moment
  // instead of retrying on every Admin API call in this isolate.
  if (
    !options.force &&
    backoff?.hash === stored.refreshHash &&
    now < backoff.until
  ) {
    return null;
  }
  const next = await refreshStored(env, stored, options);
  backoff = next ? null : { hash: stored.refreshHash, until: now + BACKOFF_MS };
  return next;
}

/**
 * A usable ops Admin API token, or null when none is configured.
 *
 * @param {any} env
 * @param {{ fetchImpl?: typeof fetch, now?: () => number, force?: boolean,
 *   rejectedToken?: string, sleep?: (ms: number) => Promise<void>,
 *   waitSteps?: number[] }} [options]
 *   `force` + `rejectedToken`: the Admin API answered 401 to that token.
 * @returns {Promise<{ token: string, source: "stored" | "env", expiresAt?: number } | null>}
 */
export async function getOpsAdminToken(env, options = {}) {
  const now = (options.now ?? Date.now)();
  const fallback = env.OPS_ADMIN_API_TOKEN
    ? { token: env.OPS_ADMIN_API_TOKEN, source: "env" }
    : null;
  if (!opsTokenStoreConfigured(env)) {
    return fallback;
  }

  const stored = await loadStored(env, now, { fresh: options.force });
  if (!stored) {
    return fallback;
  }

  if (options.force) {
    // Someone already rotated past the rejected token: use theirs.
    if (options.rejectedToken && stored.accessToken !== options.rejectedToken) {
      return credentialFrom(stored);
    }
  } else if (stored.expiresAt - now > REFRESH_MARGIN_MS) {
    return credentialFrom(stored);
  }

  const next = await refreshOnce(env, stored, options);
  if (next) {
    return credentialFrom(next);
  }
  // Refresh failed or another worker is still busy: the current token is
  // still good until it expires (unless Shopify just rejected it).
  if (!options.force && stored.expiresAt > now) {
    return credentialFrom(stored);
  }
  return fallback;
}

/**
 * `fetch` with the ops token in X-Shopify-Access-Token. A 401 on a stored
 * token forces one refresh and one retry.
 *
 * @param {any} env
 * @param {string} url
 * @param {RequestInit & { headers?: Record<string, string> }} init
 * @param {{ fetchImpl?: typeof fetch, credential?: { token: string, source: string } | null } & Parameters<typeof getOpsAdminToken>[1]} [options]
 */
export async function fetchWithOpsAdminToken(env, url, init, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const credential =
    options.credential === undefined
      ? await getOpsAdminToken(env, options)
      : options.credential;
  if (!credential) {
    throw new Error("The ops Admin API token is not configured.");
  }
  const send = (token) =>
    fetchImpl(url, {
      ...init,
      headers: { ...init.headers, "X-Shopify-Access-Token": token },
    });
  const response = await send(credential.token);
  if (response.status !== 401 || credential.source !== "stored") {
    return response;
  }
  const retry = await getOpsAdminToken(env, {
    ...options,
    force: true,
    rejectedToken: credential.token,
  });
  if (!retry || retry.token === credential.token) {
    return response;
  }
  return send(retry.token);
}

/**
 * Non-secret token facts for /ops/status: booleans and ISO dates only.
 * `stored` is null when the table couldn't be read.
 */
export async function loadOpsAdminTokenStatus(env) {
  const base = {
    envToken: Boolean(env.OPS_ADMIN_API_TOKEN),
    storeReady: opsTokenStoreConfigured(env),
    canRefresh: opsTokenClientConfigured(env),
    stored: false,
    expiresAt: null,
    refreshExpiresAt: null,
    lastRefreshAt: null,
    seededAt: null,
    refreshFailing: false,
    refreshRejected: false,
  };
  if (!base.storeReady) {
    return base;
  }
  let row;
  try {
    row = await opsRpc(env, "ops_admin_token_status", {});
  } catch {
    return { ...base, stored: null };
  }
  if (!row?.stored) {
    return base;
  }
  const dateOrNull = (v) => (v ? new Date(v).toISOString() : null);
  return {
    ...base,
    stored: true,
    expiresAt: dateOrNull(row.expires_at),
    refreshExpiresAt: dateOrNull(row.refresh_expires_at),
    lastRefreshAt: dateOrNull(row.last_refresh_at),
    seededAt: dateOrNull(row.seeded_at),
    refreshFailing: Boolean(row.last_error),
    refreshRejected: row.last_error === "rejected",
  };
}

/**
 * The hourly care-tick's keep-alive (ADR-0011): refresh the stored token if
 * due, and say whether a usable stored token came out of it. `ok` is false
 * only when the stored token should be working and isn't: a seeded row
 * that couldn't be used or whose refresh Shopify rejected, or an Ops
 * database that can't be reached. Before a token is seeded (or before the
 * SQL is run) there is nothing to keep alive, so it stays ok.
 * Returns labels only, never a token.
 *
 * @returns {Promise<{ ok: boolean, source: "stored" | "env" | "none", problem: string | null }>}
 */
export async function opsTokenKeepAlive(env, options = {}) {
  let credential = null;
  try {
    credential = await getOpsAdminToken(env, options);
  } catch {
    credential = null;
  }
  const source = credential?.source ?? "none";
  if (!opsTokenStoreConfigured(env)) {
    // Not a failure (a static token needs no store), but with no token at
    // all the log should say why a seeded one can't be seen.
    return {
      ok: true,
      source,
      problem: source === "none" ? "store_not_configured" : null,
    };
  }
  let row;
  try {
    row = await opsRpc(env, "ops_admin_token_status", {});
  } catch (error) {
    // PostgREST answers 404 for a function that doesn't exist yet: the SQL
    // hasn't been run, so no token was ever seeded. Anything else means the
    // database couldn't be read.
    const missing = /\(404\)/.test(String(error?.message));
    return {
      ok: missing,
      source,
      problem: !missing
        ? "store_unreachable"
        : source === "none"
          ? "sql_not_run"
          : null,
    };
  }
  if (!row?.stored) {
    return {
      ok: true,
      source,
      problem: source === "none" ? "nothing_seeded" : null,
    };
  }
  if (row.last_error === "rejected") {
    return { ok: false, source, problem: "refresh_rejected" };
  }
  if (source !== "stored") {
    return { ok: false, source, problem: "no_usable_stored_token" };
  }
  return { ok: true, source, problem: null };
}
