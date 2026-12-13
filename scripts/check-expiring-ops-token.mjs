#!/usr/bin/env node
/**
 * Where the expiring ops Admin token (ADR-0011) stands, seen from the
 * environment this runs in: a Mac shell, a cloud session, CI.
 *
 * Read-only. It calls one status RPC that returns dates and an error label,
 * never the sealed token, and it does not refresh anything. It prints which
 * settings are present by name only, never a value.
 *
 * Exit code 0 when readers here would use the stored expiring token, 1
 * otherwise. Switch-on order: docs/ops-hub-setup.md → Expiring ops Admin token.
 */
import { pathToFileURL } from "node:url";
import {
  opsTokenClientConfigured,
  opsTokenStoreConfigured,
} from "../app/utils/ops-admin-token.server.js";
import { hasOpsStore, opsRpc } from "../app/utils/ops-store.server.js";

const SETUP = 'docs/ops-hub-setup.md → "Expiring ops Admin token"';

const STORE_KEYS = ["OPS_SUPABASE_URL", "OPS_SUPABASE_SECRET_KEY"];
const READ_KEYS = ["OPS_CONNECTION_ENCRYPTION_KEY"];
const REFRESH_KEYS = [
  "OPS_SHOPIFY_CLIENT_ID",
  "OPS_SHOPIFY_CLIENT_SECRET",
  "PUBLIC_STORE_DOMAIN",
];

const missing = (env, keys) => keys.filter((key) => !env[key]);

/**
 * Ask the Ops database for the token's status row.
 * @returns {Promise<{ state: "no_store" | "sql_not_run" | "unreachable" | "ok", row?: any }>}
 */
export async function readStoredStatus(env, rpc = opsRpc) {
  if (!hasOpsStore(env)) {
    return { state: "no_store" };
  }
  try {
    const row = await rpc(env, "ops_admin_token_status", {});
    return { state: "ok", row: row ?? { stored: false } };
  } catch (error) {
    // PostgREST answers 404 for a function that doesn't exist.
    return {
      state: /\(404\)/.test(String(error?.message))
        ? "sql_not_run"
        : "unreachable",
    };
  }
}

/**
 * Turn the settings present and the status row into a checklist.
 * Pure: no network, no clock unless `now` is passed.
 *
 * @returns {{ lines: string[], source: "stored" | "static" | "none", next: string | null, ready: boolean }}
 */
export function buildExpiringTokenReport(
  env,
  status,
  { now = Date.now() } = {},
) {
  const lines = [];
  const mark = (ok, label, detail) =>
    lines.push(
      `${ok ? "ok  " : "todo"}  ${label}${detail ? `: ${detail}` : ""}`,
    );
  const names = (keys) => `missing ${keys.join(", ")}`;

  const storeMissing = missing(env, STORE_KEYS);
  mark(
    storeMissing.length === 0,
    "Ops database settings here",
    storeMissing.length ? names(storeMissing) : null,
  );

  const sqlApplied = status.state === "ok";
  if (status.state !== "no_store") {
    mark(
      sqlApplied,
      "Token SQL applied (scripts/sql/ops-admin-token.sql)",
      status.state === "sql_not_run"
        ? "the status function is not there"
        : status.state === "unreachable"
          ? "the Ops database did not answer; check the URL and secret key"
          : null,
    );
  }

  const row = sqlApplied ? status.row : null;
  const stored = Boolean(row?.stored);
  if (sqlApplied) {
    mark(
      stored,
      "Expiring token seeded",
      stored ? seededDetail(row, now) : "the ops_admin_tokens table is empty",
    );
  }

  const keyPresent = Boolean(env.OPS_CONNECTION_ENCRYPTION_KEY);
  const canRead = opsTokenStoreConfigured(env);
  mark(
    canRead,
    "This environment can read a stored token",
    canRead
      ? null
      : storeMissing.length
        ? names([...storeMissing, ...missing(env, READ_KEYS)])
        : keyPresent
          ? "OPS_CONNECTION_ENCRYPTION_KEY is not 64 hex characters"
          : names(READ_KEYS),
  );

  const refreshMissing = missing(env, REFRESH_KEYS);
  const canRefresh = opsTokenClientConfigured(env);
  mark(
    canRefresh,
    "This environment can refresh it",
    canRefresh ? null : names(refreshMissing),
  );

  const refreshRejected = row?.last_error === "rejected";
  if (stored && row.last_error) {
    mark(
      false,
      "Last refresh",
      refreshRejected
        ? "Shopify rejected it; re-mint and seed again"
        : `failed (${String(row.last_error).slice(0, 40)})`,
    );
  }

  const staticPresent = Boolean(env.OPS_ADMIN_API_TOKEN);
  lines.push(
    `info  Static OPS_ADMIN_API_TOKEN here: ${staticPresent ? "present (the fallback)" : "not set"}`,
  );

  // A stored token is usable here only if it can be decrypted, and it stays
  // usable past its hour only if this environment (or the hourly care-tick
  // on Oxygen) refreshes it.
  const ready = stored && canRead && !refreshRejected;
  const source = ready ? "stored" : staticPresent ? "static" : "none";
  lines.push(
    `info  Token readers here would use: ${
      source === "stored"
        ? "the stored expiring token"
        : source === "static"
          ? "the static token"
          : "nothing (no token available)"
    }`,
  );

  let next = null;
  if (status.state === "no_store") {
    next = `Add ${storeMissing.join(" and ")} to this environment's settings.`;
  } else if (status.state === "unreachable") {
    next =
      "Check OPS_SUPABASE_URL and OPS_SUPABASE_SECRET_KEY, then run this again.";
  } else if (status.state === "sql_not_run") {
    next = `Run scripts/sql/ops-admin-token.sql in the Ops Supabase SQL editor (step 1 of ${SETUP}).`;
  } else if (!stored) {
    next = `Mint and seed on the Mac: node scripts/get-admin-token.mjs --ops <client_id>, which asks for the client secret (steps 2-3 of ${SETUP}).`;
  } else if (refreshRejected) {
    next = `Re-mint and seed on the Mac (step 3 of ${SETUP}).`;
  } else if (!canRead) {
    next =
      "Add OPS_CONNECTION_ENCRYPTION_KEY (the same value as on Oxygen) to this environment's settings. Enter it there yourself; never paste it into a chat.";
  } else if (!canRefresh) {
    next = `Add ${refreshMissing.join(" and ")} to this environment's settings so it can refresh the token itself.`;
  }
  return { lines, source, next, ready: ready && canRefresh };
}

function seededDetail(row, now) {
  const parts = [];
  const day = (value) => `${new Date(value).toISOString().slice(0, 16)}Z`;
  if (row.seeded_at) {
    parts.push(`seeded ${day(row.seeded_at)}`);
  }
  if (row.last_refresh_at) {
    parts.push(`last refresh ${day(row.last_refresh_at)}`);
  }
  if (row.expires_at) {
    const lapsed = new Date(row.expires_at).getTime() <= now;
    parts.push(
      `access ${lapsed ? "expired" : "expires"} ${day(row.expires_at)}`,
    );
  }
  if (row.refresh_expires_at) {
    const lapsed = new Date(row.refresh_expires_at).getTime() <= now;
    parts.push(
      `refresh token ${lapsed ? "EXPIRED" : "good until"} ${day(row.refresh_expires_at)}`,
    );
  }
  return parts.join(", ") || "yes";
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const env = process.env;
  const status = await readStoredStatus(env);
  const report = buildExpiringTokenReport(env, status);
  console.log(
    "Expiring ops Admin token (ADR-0011), seen from this environment\n",
  );
  for (const line of report.lines) {
    console.log(line);
  }
  console.log(
    report.next
      ? `\nNext: ${report.next}`
      : "\nNothing left to do here. Finish the switch-on order (steps 4-6) on /ops/status.",
  );
  process.exitCode = report.ready ? 0 : 1;
}
