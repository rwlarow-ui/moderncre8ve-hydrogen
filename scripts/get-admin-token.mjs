#!/usr/bin/env node

/**
 * One-time OAuth script to obtain a Shopify Admin API access token.
 *
 * Prerequisites:
 *   1. Create an app in the Shopify Dev Dashboard
 *   2. Set App URL to: https://localhost:3000
 *   3. Set Allowed redirection URL to: https://localhost:3000/callback
 *   4. Configure Admin API access scopes
 *
 * Usage:
 *   node scripts/get-admin-token.mjs <client_id> <client_secret>
 *   node scripts/get-admin-token.mjs --ops <client_id> [<client_secret>]
 *   node scripts/get-admin-token.mjs --ops --static <client_id> <client_secret>
 *
 * --ops requests only the scopes the ops hub needs, from the separate ops Dev
 * Dashboard app, so the broad token never ships to Oxygen. It asks Shopify for
 * an EXPIRING offline token (expiring=1: 1-hour access token + rotating 90-day
 * refresh token) and seeds it, sealed, into the Ops Supabase row the hub
 * refreshes (ADR-0011). Run scripts/sql/ops-admin-token.sql first. It needs
 * OPS_SUPABASE_URL, OPS_SUPABASE_SECRET_KEY and OPS_CONNECTION_ENCRYPTION_KEY
 * (the Oxygen values). Any not already in the environment are asked for on
 * stdin (secrets with hidden input), held in memory for this run only and
 * never written to disk, so they don't need to live in .env.
 * .env is not touched: the existing OPS_ADMIN_API_TOKEN stays as the
 * fallback until "Admin API token expiry" is turned on for the ops app.
 *
 * --ops --static is the old behaviour (non-expiring token appended to .env as
 * OPS_ADMIN_API_TOKEN). Rollback only: once token expiry is on, Shopify
 * rejects non-expiring tokens.
 *
 * Without --ops (the full-scope Claude2 token) nothing changed: it saves a
 * non-expiring SHOPIFY_ADMIN_API_TOKEN to .env.
 */

import { execSync } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:https";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import {
  opsTokenStoreConfigured,
  seedOpsAdminToken,
} from "../app/utils/ops-admin-token.server.js";
import { OPS_APP_SCOPES } from "../app/utils/ops-app-scopes.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ENV_PATH = resolve(__dirname, "..", ".env");
const SHOP = "moderncre8ve.myshopify.com";
const OPS_MODE = process.argv.includes("--ops");
const STATIC_MODE = process.argv.includes("--static");
const EXPIRING = OPS_MODE && !STATIC_MODE;
const ENV_KEY = OPS_MODE ? "OPS_ADMIN_API_TOKEN" : "SHOPIFY_ADMIN_API_TOKEN";
const SCOPES = OPS_MODE
  ? OPS_APP_SCOPES.join(",")
  : "write_products,read_products,write_online_store_navigation,read_online_store_navigation,write_files,read_files";
const REDIRECT_URI = "https://localhost:3000/callback";

const positionalArgs = process.argv
  .slice(2)
  .filter((arg) => arg !== "--ops" && arg !== "--static");
const clientId = positionalArgs[0];
let clientSecret = positionalArgs[1];

// --ops: the client secret may be left off the command line, so it never
// lands in shell history or the process list; it is then asked for below
// with hidden input.
if (!clientId || (!clientSecret && !OPS_MODE)) {
  console.error(
    "\nUsage: node scripts/get-admin-token.mjs <client_id> <client_secret>\n" +
      "       node scripts/get-admin-token.mjs --ops <client_id>   (asks for the secret, hidden)\n",
  );
  console.error(
    "Get these from Dev Dashboard → your app → Client credentials\n",
  );
  process.exit(1);
}

// The seed path needs the Ops database settings. Use them from the
// environment (or an existing .env) if present; otherwise ask on stdin and
// keep the answers in memory only. Nothing here is printed or written.
const localEnv = { ...readDotEnv(), ...process.env };
/** @type {any} */
let prompter = null;
if (OPS_MODE && !clientSecret) {
  clientSecret = await ask("Ops app client secret (hidden): ", {
    hidden: true,
  });
  if (!clientSecret) {
    console.error("\nNo client secret entered.\n");
    process.exit(1);
  }
}
if (EXPIRING) {
  const prompts = [
    ["OPS_SUPABASE_URL", "Ops Supabase project URL: ", false],
    ["OPS_SUPABASE_SECRET_KEY", "Ops Supabase secret key (hidden): ", true],
    [
      "OPS_CONNECTION_ENCRYPTION_KEY",
      "OPS_CONNECTION_ENCRYPTION_KEY, 64 hex (hidden): ",
      true,
    ],
  ];
  for (const [key, question, hidden] of prompts) {
    if (!localEnv[key]) {
      localEnv[key] = await ask(question, { hidden });
    }
  }
  if (!opsTokenStoreConfigured(localEnv)) {
    console.error(
      "\nThose Ops database settings aren't usable: the URL must be https and " +
        "the encryption key 64 hex characters (the same values as on Oxygen). " +
        "Run scripts/sql/ops-admin-token.sql first.\n",
    );
    process.exit(1);
  }
}
prompter?.close();

/** One line from stdin; `hidden` stops a terminal from echoing it. */
async function ask(question, { hidden = false } = {}) {
  // One interface and its line iterator for every question: the iterator
  // buffers lines, so piped answers aren't lost between questions.
  if (!prompter) {
    prompter = createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: Boolean(process.stdin.isTTY),
    });
    prompter.lines = prompter[Symbol.asyncIterator]();
  }
  process.stdout.write(question);
  // While a hidden answer is typed, echo nothing.
  prompter._writeToOutput = hidden
    ? () => {}
    : (text) => process.stdout.write(text);
  const { value } = await prompter.lines.next();
  prompter._writeToOutput = (text) => process.stdout.write(text);
  if (hidden || !process.stdin.isTTY) {
    process.stdout.write("\n");
  }
  return String(value ?? "").trim();
}

/**
 * Shopify's reason for refusing a token exchange, as ": code: description".
 * Reads only the `error` / `error_description` fields of a JSON body, strips
 * anything but plain printable text and caps the length, so a token or an
 * HTML error page can never end up in the terminal or the browser tab.
 */
async function describeOAuthError(res) {
  try {
    const body = JSON.parse(await res.text());
    const clean = (value) =>
      typeof value === "string"
        ? value.replace(/[^\w .,:;'()/-]/g, "").slice(0, 200)
        : "";
    const parts = [clean(body.error), clean(body.error_description)].filter(
      Boolean,
    );
    return parts.length ? `: ${parts.join(": ")}` : "";
  } catch {
    return "";
  }
}

function readDotEnv() {
  const out = {};
  try {
    for (const line of readFileSync(ENV_PATH, "utf8").split("\n")) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match) out[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
    }
  } catch {}
  return out;
}

// Generate self-signed cert for HTTPS localhost
function generateSelfSignedCert() {
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  // Use openssl to generate a self-signed cert (available on macOS)
  const keyPath = resolve(__dirname, ".tmp-key.pem");
  const certPath = resolve(__dirname, ".tmp-cert.pem");
  writeFileSync(keyPath, privateKey);

  execSync(
    `openssl req -new -x509 -key "${keyPath}" -out "${certPath}" -days 1 -subj "/CN=localhost" 2>/dev/null`,
  );

  const key = readFileSync(keyPath, "utf-8");
  const cert = readFileSync(certPath, "utf-8");

  // Clean up temp files
  try {
    execSync(`rm "${keyPath}" "${certPath}"`);
  } catch {}

  return { key, cert };
}

const nonce = randomBytes(16).toString("hex");
const { key, cert } = generateSelfSignedCert();

const authUrl =
  `https://${SHOP}/admin/oauth/authorize?` +
  `client_id=${clientId}` +
  `&scope=${SCOPES}` +
  `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
  `&state=${nonce}`;

const server = createServer({ key, cert }, async (req, res) => {
  if (!req.url?.startsWith("/callback")) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const url = new URL(req.url, "https://localhost:3000");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const shop = url.searchParams.get("shop");

  if (state !== nonce) {
    res.writeHead(400);
    res.end("State mismatch — possible CSRF. Try again.");
    server.close();
    return;
  }

  if (!code) {
    res.writeHead(400);
    res.end("No authorization code received.");
    server.close();
    return;
  }

  console.log(`\nReceived auth code from ${shop}. Exchanging for token...`);

  try {
    // --ops: form-encoded with expiring=1, as in Shopify's docs, for an
    // expiring offline token with a refresh token. This does not revoke the
    // existing non-expiring token, so the Oxygen fallback keeps working
    // meanwhile. The full-scope path sends the same request as before.
    const tokenRes = await fetch(
      `https://${shop}/admin/oauth/access_token`,
      OPS_MODE
        ? {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              Accept: "application/json",
            },
            body: new URLSearchParams({
              client_id: clientId,
              client_secret: clientSecret,
              code,
              ...(EXPIRING ? { expiring: "1" } : {}),
            }).toString(),
          }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              client_id: clientId,
              client_secret: clientSecret,
              code,
            }),
          },
    );

    if (!tokenRes.ok) {
      // Neither mode echoes the raw body, only Shopify's own error code and
      // description (e.g. invalid_client, invalid_request), which carry no
      // credential and say why the exchange was refused.
      const reason = await describeOAuthError(tokenRes);
      throw new Error(`Token exchange failed (${tokenRes.status})${reason}`);
    }

    const tokenBody = await tokenRes.json();
    const { access_token, scope } = tokenBody;

    console.log(`\nToken obtained! Granted scopes: ${scope}`);

    if (EXPIRING) {
      const seeded = await seedOpsAdminToken(
        { ...localEnv, PUBLIC_STORE_DOMAIN: shop },
        tokenBody,
      );
      console.log("Stored the expiring ops token in the Ops database.");
      console.log(`  Access token expires:  ${seeded.expiresAt}`);
      console.log(`  Refresh token expires: ${seeded.refreshExpiresAt}`);
      console.log(
        "\nNext: check /ops/status → Ops token source. Oxygen must already have " +
          "OPS_SHOPIFY_CLIENT_ID and OPS_SHOPIFY_CLIENT_SECRET (this app's client " +
          "credentials) and have been redeployed with them: without them the " +
          `stored token stops working when it expires (${seeded.expiresAt}), and with ` +
          "no static OPS_ADMIN_API_TOKEN the forms fail again. .env was not changed.",
      );
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(`
      <html><body style="font-family:system-ui;text-align:center;padding:60px">
        <h1>Expiring ops token stored</h1>
        <p>Scopes: <code>${scope}</code></p>
        <p>Check /ops/status, then you can close this tab.</p>
      </body></html>
    `);
      return;
    }

    // Check if already in .env
    if (existsSync(ENV_PATH)) {
      const envContent = readFileSync(ENV_PATH, "utf-8");
      if (envContent.includes(ENV_KEY)) {
        console.warn(`\nWARNING: ${ENV_KEY} already exists in .env.`);
        console.warn(
          "The new token will be appended — remove the old line manually.\n",
        );
      }
    }

    appendFileSync(
      ENV_PATH,
      `\n# Shopify Admin API (OAuth — ${new Date().toISOString().slice(0, 10)})\n${ENV_KEY}=${access_token}\n`,
    );
    console.log(`Token saved to .env as ${ENV_KEY}`);

    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(`
      <html><body style="font-family:system-ui;text-align:center;padding:60px">
        <h1>Admin API token obtained!</h1>
        <p>Scopes: <code>${scope}</code></p>
        <p>Token saved to <code>.env</code>. You can close this tab.</p>
      </body></html>
    `);
  } catch (err) {
    console.error("\nError exchanging token:", err.message);
    res.writeHead(500);
    res.end(`Token exchange failed: ${err.message}`);
  } finally {
    setTimeout(() => {
      server.close();
      process.exit(0);
    }, 1000);
  }
});

server.listen(3000, () => {
  console.log("\n========================================");
  console.log("  Shopify Admin API — OAuth Flow (HTTPS)");
  console.log("========================================\n");
  console.log(`Shop:   ${SHOP}`);
  console.log(`Scopes: ${SCOPES}`);
  if (OPS_MODE) {
    console.log(
      `Token:  ${EXPIRING ? "expiring (stored in the Ops database)" : "non-expiring (--static, saved to .env)"}`,
    );
  }
  console.log(`\nOpening browser...\n`);
  console.log(`If it doesn't open, visit:\n${authUrl}\n`);
  console.log(
    "NOTE: Your browser will show a security warning for the self-signed cert.",
  );
  console.log("Click 'Advanced' → 'Proceed to localhost' to continue.\n");

  try {
    execSync(`open "${authUrl}"`);
  } catch {}

  console.log(
    "Waiting for OAuth callback on https://localhost:3000/callback ...\n",
  );
});
