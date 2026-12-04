#!/usr/bin/env node

/**
 * Verifies the ops hub Admin token: reports which token is in use (the stored,
 * refreshing expiring token from the Ops database, the static
 * OPS_ADMIN_API_TOKEN, or the SHOPIFY_ADMIN_API_TOKEN fallback), checks it
 * grants every scope the hub needs, compares its scopes with the recorded
 * ops app scope set (app/utils/ops-app-scopes.js), and makes one real orders
 * read. Never prints a token.
 *
 * A stored token is read and, when due, refreshed exactly as Oxygen does it
 * (app/utils/ops-admin-token.server.js), so this needs OPS_SUPABASE_URL,
 * OPS_SUPABASE_SECRET_KEY, OPS_CONNECTION_ENCRYPTION_KEY and, to refresh,
 * OPS_SHOPIFY_CLIENT_ID / OPS_SHOPIFY_CLIENT_SECRET in .env.
 *
 * Usage: node scripts/verify-ops-token.mjs
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  getOpsAdminToken,
  loadOpsAdminTokenStatus,
} from "../app/utils/ops-admin-token.server.js";
import { OPS_APP_SCOPES } from "../app/utils/ops-app-scopes.js";
import { OPS_REQUIRED_SCOPES } from "../app/utils/ops-dashboard.server.js";

const ENV_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "..", ".env");
const API_VERSION = "2026-01";

try {
  for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
    }
  }
} catch {}

const domain = process.env.PUBLIC_STORE_DOMAIN;
const ops = await getOpsAdminToken(process.env);
const credential =
  ops ??
  (process.env.SHOPIFY_ADMIN_API_TOKEN
    ? { token: process.env.SHOPIFY_ADMIN_API_TOKEN, source: "general" }
    : null);
const token = credential?.token;

if (!domain || !token) {
  console.error("PUBLIC_STORE_DOMAIN and an admin token are required.");
  process.exit(1);
}

async function graphql(query) {
  const res = await fetch(
    `https://${domain}/admin/api/${API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": token,
      },
      body: JSON.stringify({ query }),
    },
  );
  if (!res.ok) {
    throw new Error(`Admin API returned ${res.status}`);
  }
  const body = await res.json();
  if (body.errors?.length) {
    throw new Error(body.errors.map((e) => e.message).join("; "));
  }
  return body.data;
}

const { currentAppInstallation: install } = await graphql(
  "{ currentAppInstallation { app { title } accessScopes { handle } } }",
);
const granted = new Set(install.accessScopes.map((s) => s.handle));
const missing = OPS_REQUIRED_SCOPES.filter((s) => !granted.has(s));
// Drift from the recorded app scope set, in either direction.
const extra = [...granted].filter((s) => !OPS_APP_SCOPES.includes(s)).sort();
const notGranted = OPS_APP_SCOPES.filter((s) => !granted.has(s));
// Granted scopes the hub itself has no use for.
const beyondHub = [...granted].filter((s) => !OPS_REQUIRED_SCOPES.includes(s));

const SOURCE_LABEL = {
  stored: "stored expiring ops token (Ops database, refreshing)",
  env: "OPS_ADMIN_API_TOKEN (static, non-expiring)",
  general: "SHOPIFY_ADMIN_API_TOKEN (fallback)",
};
console.log(`Token in use: ${SOURCE_LABEL[credential.source]}`);
const stored = await loadOpsAdminTokenStatus(process.env);
if (stored.stored) {
  console.log(
    `Stored token: expires ${stored.expiresAt}; refresh token until ${stored.refreshExpiresAt ?? "unknown"}` +
      `${stored.refreshFailing ? " — LAST REFRESH FAILED" : ""}` +
      `${stored.canRefresh ? "" : " — can't refresh (OPS_SHOPIFY_CLIENT_ID/SECRET not set)"}`,
  );
} else if (stored.stored === null) {
  console.log(
    "Stored token: couldn't read (run scripts/sql/ops-admin-token.sql?)",
  );
}
console.log(`App: ${install.app.title}`);
console.log(`Scopes granted: ${granted.size}`);
console.log(
  `Missing required: ${missing.length ? missing.join(", ") : "none"}`,
);
console.log(`Beyond what the hub needs: ${beyondHub.length}`);
console.log(
  `Not in the recorded app scope set: ${extra.length ? extra.join(", ") : "none"}`,
);
console.log(
  `Recorded but not granted: ${notGranted.length ? notGranted.join(", ") : "none"}`,
);

let failed = missing.length > 0;
try {
  const data = await graphql(
    "{ orders(first: 1) { nodes { name customer { email } } } }",
  );
  console.log(`Orders read: ok (${data.orders.nodes.length} returned)`);
} catch (error) {
  failed = true;
  console.log(`Orders read: FAILED — ${error.message}`);
}

if (extra.length || notGranted.length) {
  console.log(
    "\nThis token's scopes differ from app/utils/ops-app-scopes.js. If this " +
      "is the full-scope fallback token, mint the ops token " +
      "(scripts/get-admin-token.mjs --ops). If the ops app has a new " +
      "version, update that file to match.",
  );
  failed = true;
}
process.exit(failed ? 1 : 0);
