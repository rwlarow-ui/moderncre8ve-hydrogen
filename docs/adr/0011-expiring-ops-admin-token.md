# ADR-0011: Expiring Admin API token for the ops app

**Status:** Accepted. Built 2026-12-02. The owner turns on "Admin API token expiry" for the ops app only after the switch-on steps in [`docs/ops-hub-setup.md`](../ops-hub-setup.md#expiring-ops-admin-token) are done and verified.
**Date:** 2026-12-02
**Decider:** Rob LaRow (owner)
**Builds on:** ADR-0008 (Ops identities; the A256GCM connection encryption), ADR-0010 (the hourly care-tick worker)

## Context

The ops Dev Dashboard app (scopes `read_orders, read_all_orders, write_orders, read_customers, write_customers`; not the full-scope "Claude2" app) has one **non-expiring** offline token, minted once by `scripts/get-admin-token.mjs --ops` and pasted into Oxygen as `OPS_ADMIN_API_TOKEN`. Every ops reader used it directly: the public forms (`trade-application.server.js`, used by trade, contact and Request this piece), the ops dashboard and everything built on its `adminGraphql` (care automation, pipeline, live panels, `/ops/status`), the PO fallback in `production-po.server.js`, the ops-dashboard MCP server and `verify-ops-token.mjs`.

The Dev Dashboard now offers a security setting that makes Shopify reject non-expiring tokens for an app. Turning it on today would break all of the above.

### What Shopify's docs say (checked 2026-12-02 on shopify.dev)

From "Access tokens", "Migrate to expiring offline access tokens", "Authenticate a standalone or API-only app" and the changelog posts of 2025-12-10, 2026-11-16 and 2026-11-19:

- **Lifetimes.** An expiring offline access token lasts 1 hour (`expires_in: 3600`). Its refresh token lasts 90 days when issued (`refresh_token_expires_in: 7776000`). Read both from the response rather than hard-coding them.
- **Getting one.** Add `expiring=1` to the authorization code grant's `POST https://{shop}/admin/oauth/access_token`. The response adds `refresh_token`, `expires_in` and `refresh_token_expires_in`.
- **Refreshing.** `POST https://{shop}/admin/oauth/access_token` with `client_id`, `client_secret`, `grant_type=refresh_token` and `refresh_token` (form-encoded). Every refresh returns a new access token **and a new refresh token** with a fresh 90-day expiry. Store both and use the new refresh token next time.
- **Rotation grace.** The refresh token you presented stays usable until the earliest of: you use the newer one, a new token acquisition (authorization code or token exchange) for the store, 30 days after its first use, or its original 90-day expiry. The previous access token stays valid until its own `expires_in` runs out. So a lost refresh response doesn't strand the store, and timeouts, network errors, 429s and 5xx are retried with the refresh token you still hold.
- **Terminal errors.** An expired, replaced or otherwise invalid refresh token gets `401 {"error":"invalid_request"}`: re-authorize. Shopify's guidance is to refresh "a few minutes before" expiry and on a 401, and to refresh one store at a time, because two concurrent refreshes can leave one of the two new pairs already invalid.
- **Existing non-expiring tokens.** Getting an expiring token with the authorization code grant does **not** invalidate the existing non-expiring token. A token-exchange migration (`subject_token_type=urn:shopify:params:oauth:token-type:offline-access-token`, `expiring=1`) does invalidate it, permanently.
- **The setting.** Dev Dashboard → app → Settings → **Admin API token expiry** → Turn on. It applies to every store the app is installed on and rejects Admin API requests that use a non-expiring offline token with `403` and an error containing "Non-expiring access tokens are no longer accepted for the Admin API". It doesn't migrate, revoke or delete tokens, doesn't touch the Storefront API, takes up to 30 minutes, and can be turned off again. Before turning it on, the card links to the app's GraphQL/REST logs, which can be filtered to Token type "Offline, non-expiring" to find stragglers. Shopify hides the card for legacy custom apps migrated from the Shopify admin.
- **Deadlines.** Custom and merchant-created apps made before 2026-12-01 may keep non-expiring tokens; this change is voluntary hardening, not a deadline fix.
- **A fresh OAuth install isn't strictly required** (the token-exchange migration exists), but we re-run the authorization code grant with `expiring=1`. It leaves the current static token working as a fallback until the setting is turned on.

## Decision

1. **One module hands out the ops token:** `app/utils/ops-admin-token.server.js`. `getOpsAdminToken(env)` returns `{ token, source: "stored" | "env" }` or null. `fetchWithOpsAdminToken()` sends it and, on a `401` for a stored token, forces one refresh and retries once. It never returns `SHOPIFY_ADMIN_API_TOKEN`: callers that may use the full-scope token (the ops dashboard, POs) add that fallback themselves, and the public forms still never do.
2. **Storage.** One row in a new `ops_admin_tokens` table (`scripts/sql/ops-admin-token.sql`, additive and repeatable). The access and refresh tokens are sealed together as an A256GCM JWE under the existing `OPS_CONNECTION_ENCRYPTION_KEY`, so the database alone holds no usable token. Expiry dates, the refresh token's SHA-256, the scope and the last error code sit beside it in plain columns for `/ops/status`.
3. **When to refresh.** When less than 5 minutes are left, and once on a 401. Each isolate keeps its copy of the row for up to 60 s, so a paginated ops read makes one database read, not one per page. After a failed refresh an isolate waits 30 s before trying again, and keeps using the current access token while it is still valid.
4. **Serialising refreshes.** Oxygen requests are separate isolates and PostgREST calls are separate transactions, so a Postgres advisory lock can't be held across the Shopify round trip. Instead:
   - `ops_admin_token_claim(refresh_hash, lock_id, 30 s)` sets a lease only if the stored refresh token is still the one the caller holds and no other lease is live. Exactly one caller wins.
   - The winner refreshes, then `ops_admin_token_save(old_hash, …)` stores the new pair only if the stored hash is still `old_hash`, so a stale writer can never overwrite a newer pair. Failures call `ops_admin_token_release`, which records the error and frees the lease.
   - Losers poll the row for up to about 3 s and use the rotated token. If the lease holder dies, the lease expires on its own after 30 s.
   - Within one isolate, concurrent callers share one in-flight refresh promise.
   - If the save itself fails after Shopify rotated, nothing is lost: the stored refresh token stays usable until the new one is used, and this request uses the new access token.
5. **Fallback.** With no database, no encryption key, no table (SQL not run) or no seeded row, the module returns the static `OPS_ADMIN_API_TOKEN`. Deploying the code alone changes nothing. If a stored token can't be refreshed and has expired, it also falls back to the static token. That works until the setting is turned on, and `/ops/status` shows the failure either way.
6. **Refresh credentials on Oxygen:** `OPS_SHOPIFY_CLIENT_ID` and `OPS_SHOPIFY_CLIENT_SECRET`, the ops app's client credentials. Without them a stored token works until it expires and `/ops/status` says it can't refresh.
7. **Seeding:** `scripts/get-admin-token.mjs --ops` now sends `expiring=1` and seeds the row (`seedOpsAdminToken`) using `OPS_SUPABASE_URL`, `OPS_SUPABASE_SECRET_KEY` and `OPS_CONNECTION_ENCRYPTION_KEY` from the local `.env`. It doesn't touch `.env`. `--ops --static` keeps the old non-expiring path for rollback only, and the full-scope path is unchanged. Re-minting replaces the row, since a new authorization code grant retires every older refresh token anyway. Tech-debt step 19b (adding metaobject and product-read scopes) is the same command with the scopes added.
8. **Keep-alive:** the hourly care-tick (`/ops/jobs/care-tick`, ADR-0010) calls `getOpsAdminToken` first, so the token rotates at least hourly once that worker is on, and a quiet spell can't let the 90-day refresh token lapse. It returns only the source label.
9. **Local tools:** `scripts/ops-dashboard-mcp.mjs` and `scripts/verify-ops-token.mjs` go through the same module, so with the Ops database settings in `.env` they use (and refresh) the stored token. Without them they use the static token, which stops working once the setting is on.
10. **Status:** `/ops/status` → Request this piece form → **Ops token source** shows "Stored and refreshing" with the access token's next expiry and the refresh token's expiry, or "Static OPS_ADMIN_API_TOKEN", or why refreshing fails. Rob's to-do "Move the ops Shopify token to expiring tokens" ticks off from it. Only booleans and ISO dates leave the server (`loadOpsAdminTokenStatus`, via `ops_admin_token_status()`, which never selects the sealed secret).
11. **Logging:** fixed messages and HTTP status codes only. No token, refresh token, client secret or Shopify response body is ever logged or returned. `tests/ops-hub-admin-token.test.mjs` checks this across success, 401, 400, 5xx and network-failure refreshes.

## Consequences

- After switch-on, `OPS_ADMIN_API_TOKEN` is dead weight: requests that fall back to it get `403`. Remove it from Oxygen (and from `.env` and the cloud environment) once the stored token is verified, so a refresh failure fails loudly instead of quietly.
- Cloud sessions (`docs/cloud-environment.md`) only carry `OPS_ADMIN_API_TOKEN`. After switch-on, the ops-dashboard MCP in a cloud session needs the Ops database settings and client credentials, or it stops working.
- If the refresh token is ever rejected (`401`, for example if the app was reinstalled or someone re-minted without seeding), re-run `get-admin-token.mjs --ops`. Until then the forms and `/ops` fail. `/ops/status` names the cause.
- Rotating `OPS_CONNECTION_ENCRYPTION_KEY` makes the stored row unreadable. Re-mint and seed afterwards, as for Google connections.
- "Enforced IP restrictions" stays off for this app: Oxygen has no fixed outgoing IPs.

## Alternatives considered

- **Token-exchange migration of the existing token (Shopify's option 2):** no browser step, but it permanently invalidates the static token at once, which removes the safety net during rollout. Kept as a fallback if the OAuth flow can't be run.
- **Application-only access tokens (client credentials with a signed client assertion):** no refresh token to store, but it needs a key pair and client-assertion signing in the Worker, and the docs aim it at public apps' per-store installs. More moving parts than one stored row.
- **Postgres advisory lock:** can't span separate PostgREST requests, see Decision 4.
- **Refresh from GitHub Actions only, writing an Oxygen env var:** env vars only change on deploy, so it would need an hourly redeploy.
