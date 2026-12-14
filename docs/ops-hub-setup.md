# Ops Hub: provider setup and activation

The code supports individual Google logins for **rob@moderncre8ve.com** and **haven@moderncre8ve.com**, a private Claude publishing connector, and Daily / Catalog / Marketing / Sales / Tech / Brand tabs. Both accounts have the same owner permissions across all Ops tabs and context sources. Google and Supabase must be configured before individual access can be tested. Do not paste credentials into chat or commit them.

## 1. Create the private database

1. Create a dedicated Supabase project for the Ops Hub. Choose a region appropriate for the business and review the selected plan before provisioning.
2. Run [`scripts/sql/ops-hub.sql`](../scripts/sql/ops-hub.sql) in its SQL editor. It is repeatable. It creates private tables and server-only RPC functions; anonymous and ordinary authenticated clients have no table or function access.
3. Save the project URL as `OPS_SUPABASE_URL` and its **server-side secret key** as `OPS_SUPABASE_SECRET_KEY`. A new `sb_secret_…` key or legacy service-role JWT works. Never use a publishable/anon key here, and never put the server key in a `PUBLIC_` variable.

This project stores revocable sign-in sessions, encrypted Google refresh tokens, context revisions, tasks, task history and Claude OAuth grants. Access is checked by the app and again by the document/task RPC functions. The key remains on the Oxygen server.

For the Customer Communications tab, also run [`scripts/sql/ops-hub-communications.sql`](../scripts/sql/ops-hub-communications.sql). See [ops-customer-communications.md](ops-customer-communications.md).

For the logistics email automation (CARE-01 / CARE-02), also run [`scripts/sql/ops-hub-care-automation.sql`](../scripts/sql/ops-hub-care-automation.sql) and follow [ops-care-automation.md](ops-care-automation.md).

For the Sales pipeline tab, also run [`scripts/sql/ops-hub-pipeline.sql`](../scripts/sql/ops-hub-pipeline.sql). See [ops-pipeline.md](ops-pipeline.md).

For the expiring ops Admin API token, also run [`scripts/sql/ops-admin-token.sql`](../scripts/sql/ops-admin-token.sql). See [Expiring ops Admin token](#expiring-ops-admin-token).

## 2. Create the Google web client

Use Google Cloud project `mindful-quasar-486518-r9`, or a dedicated project under the same business ownership.

1. Configure Google Auth Platform branding/audience for the business. If the project and both accounts are in the same Google Workspace, use Internal where available. Otherwise configure the consent application and test users for both approved email addresses. Follow Google's verification requirements before broader production use.
2. Create an OAuth client of type **Web application**.
3. Add this exact authorized redirect URI:
   `https://moderncre8ve.com/ops/auth/callback`
4. For local development, separately add:
   `http://localhost:3456/ops/auth/callback`
5. Save its client ID as `OPS_GOOGLE_CLIENT_ID` and secret as `OPS_GOOGLE_CLIENT_SECRET`. Set `OPS_APP_URL=https://moderncre8ve.com` in production; local development uses `http://localhost:3456`.

Sign-in requests only `openid email profile`. The server verifies Google's JWT signature, issuer, audience, nonce, expiry and verified email, and checks the two exact approved addresses. Other domain users are not admitted.

## 3. Configure Oxygen, then verify individual access

Set these variables in the Production environment, with secret values marked secret:

| Variable | Value |
| --- | --- |
| `OPS_APP_URL` | `https://moderncre8ve.com` |
| `OPS_SUPABASE_URL` | Dedicated database project URL |
| `OPS_SUPABASE_SECRET_KEY` | Server-side secret key |
| `OPS_GOOGLE_CLIENT_ID` | Google web client ID |
| `OPS_GOOGLE_CLIENT_SECRET` | Google web client secret |
| `OPS_INDIVIDUAL_LOGIN_ENABLED` | Initially `false` |

Deploy the implementation with those settings. Existing password sessions continue to support the old orders/PO routes during this transition; they cannot open any new tab, settings, private Google panel or bridge authorization page. The new tabs always require a named individual session.

Run `node --env-file=.env scripts/check-ops-hub.mjs` with the corresponding local settings. It checks storage and reports configuration readiness without printing credentials. It does not substitute for interactive sign-in.

In separate clean browser sessions:

1. Rob signs in through **Continue with Google**, then opens `/ops/daily` and `/ops/settings`.
2. Haven signs in, opens all shared sections and an order, and verifies her existing order-edit and PO approval controls.
3. Verify both accounts can open Tech and Daily, read/publish all context sources, and edit Daily tasks. Google mail/calendar connections stay scoped to the signed-in account; neither account uses the other’s OAuth token.
4. Verify private responses, including React Router `.data` requests, use `Cache-Control: private, no-store`.

After **both** logins are verified, set `OPS_INDIVIDUAL_LOGIN_ENABLED=true` and redeploy. This disables shared-password sign-in and rejects old shared-password sessions throughout Ops. Twelve-hour individual sessions are stored server-side and can be revoked in Account & connections. PO approvals record the named operator's email.

Do not enable the cutover flag before testing both accounts. A configuration-only rollback can restore the transitional order tools without making new tabs available to shared sessions.

## 4. Connect the Claude publisher

In Claude Pro/Max, add a custom remote MCP connector:

`https://moderncre8ve.com/ops/bridge/mcp`

The connector discovers OAuth metadata, registers a public client, and uses PKCE. Its browser consent page requires individual hub sign-in and displays the return address and requested permissions. Allow only the connector you intended to configure. Claude receives opaque, resource-bound context tokens; raw tokens are hashed in storage. Authorization codes are single-use; refresh tokens rotate; grants can be revoked from `/ops/settings`.

Tools:

| Tool | Purpose |
| --- | --- |
| `list_context` | Read permitted sources, full current publications and revisions. An unpublished source starts at revision `0`. |
| `publish_context` | Submit a full text/Markdown export, `sourceId`, `expectedRevision`, `sourceUpdatedAt` and optional `status` (`current`, `draft`, `historical`). |
| `withdraw_context` | Hide a publication while keeping its revision history. |

Example instruction to Claude:

> Read the current Ops context registry. Publish the full updated Catalog to-dos artifact to `catalog-todos` using the current expected revision and its actual update timestamp. Keep draft material marked draft. Do not change task statuses or publish unrelated sources.

Publishing occurs only when this tool is called. Direct canvas edits, source deletion in Claude, and artifact renames do not automatically reach the hub. Ask Claude to publish after edits or withdraw the corresponding source after removal. A revision conflict requires rereading the source before retrying. Successful duplicate submissions do not create extra revisions.

Open workspace tabs revalidate every minute while visible. Refresh pauses while an action form is open or focused, preserving editing state. Source age is based on its actual update timestamp, not merely the time it was copied into the hub.

The connector has **no** tools for Gmail, Calendar, Shopify writes, PO actions, social publication or sending messages. Both owners' grants can read/publish all registered context sources. Text is rendered as escaped React text; imported HTML or JavaScript does not execute.

### Initial content import

All 12 supplied artifact URLs are registered. Current panels contain dated supplied summaries; Marketing also has the dated December calendar draft found locally. They are labeled accordingly and do not claim full artifact synchronization. Publish each full artifact through the connector to replace its initial context. The two dated briefs remain historical.

## 5. Optional live connections

### Each owner's mail and calendar

Enable the Gmail API and Google Calendar API in the OAuth client's project. Configure the consent scopes for `gmail.readonly` and `calendar.events.readonly` in addition to basic identity scopes, following Google's audience/verification requirements. Generate 32 random bytes as a 64-character hex string with a secure generator and store it as the secret `OPS_CONNECTION_ENCRYPTION_KEY` in Oxygen. Redeploy.

Rob or Haven selects **Connect Google** on Daily or Account & connections. Both requested read-only grants and a refresh token are required. That token is encrypted with A256GCM before storage. It is never placed in a session cookie or returned to the browser. Each account connects and reads its own Google mail/calendar. Tokens are selected by the signed-in email. An unavailable source is shown as unavailable, not as an empty inbox/calendar.

The daybook reads up to 10 unread Primary messages and up to 50 primary-calendar events in the next seven days. No email is sent or marked read. Disconnecting removes the hub's token; the grant can additionally be revoked in Google Account security. Rotating the encryption key requires reconnecting Google.

### Shopify panels

Daily reuses the current-order reader and independently loads fully paid, non-cancelled order value since Monday 00:00 America/New_York. This is current order value including tax/shipping, not a net-sales or payout metric. Currencies remain separate. A 1,000-order scan cap is disclosed if reached. Catalog reads current Shopify statuses for the 64-product rollout scope and compares them with the deployed register; missing products are unavailable, not assumed Draft.

The active Admin token needs `read_products` for the Catalog panel, in addition to existing order/customer access. PO operations also require the existing metaobject-entry permissions. Do not rotate or remove the active token until the replacement has been verified for both order and PO operations.

### GitHub and SEO

For live repository issues and latest-main workflow status, add optional `OPS_GITHUB_READ_TOKEN`: a fine-grained, read-only token restricted to `rwlarow-ui/moderncre8ve-hydrogen`, with Issues and Actions read access. Redeploy. The repository debt register is an explicitly dated/deployed snapshot.

SEO context can be published from Claude immediately after connector setup. Scheduled numerical SEO ingestion from the separate truth-layer pipeline is **not wired in this release**; no charts imply that a pipeline or GA4 source has been connected. The live pipeline remains in `rwlarow-ui/moderncre8ve-seo-truth-layer`.

## Verification and upkeep

- `npm run test:ops-hub`: authentication/privacy tests, official MCP client/server integration, Postgres migration/permission/transaction tests, live-reader fixtures and existing PO/send regression tests.
- `npm run typecheck`, `npm run build` and targeted Biome checks.
- Verify the real Google login, consent and initial artifact publication after setup; tests use local cryptographic fixtures and Postgres, not live provider credentials.
- Review connector grants in Account & connections. Expired database rows can be periodically deleted by an administrator; they are rejected by expiry checks even before cleanup. Retain artifact/task history according to the business's retention policy.

Provider references: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [Supabase server secret keys](https://supabase.com/docs/guides/api/api-keys), [Claude custom remote MCP connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

## Existing deployments: equal owner access

Run `scripts/sql/ops-hub-owner-parity.sql` in the existing Supabase SQL editor **before** deploying the app role change. This repeatable transaction updates only the existing access-checking functions; it preserves sessions, publications, tasks, connection tokens, and server-only grants. Fresh projects use the updated `ops-hub.sql`.

Haven (`haven@moderncre8ve.com`) now has the same `owner` role as Rob. This includes all four formerly Rob-only context sources and Daily task read/write access. It does not share Rob’s live Gmail/Calendar token: each owner still connects their own Google account.

After deployment, refresh an existing individual session to pick up the role; the role is resolved from the approved account registry on every request. If Tech redirects to individual sign-in, sign in with the approved ModernCre8ve Google account. Legacy shared-password sessions only cover the transitional order/PO tools. Verify Tech with Haven’s actual account before treating her reported access failure as resolved.

## Existing deployments: Haven's sign-in address

Haven's Google account is `haven@moderncre8ve.com`. The hub first listed `havenmb@moderncre8ve.com`, and Google sign-in always reports an account's **primary** address, never an alias, so her sign-in was refused with "This Google account is not allowed to access Ops." (found 2026-11-15).

1. Run `scripts/sql/ops-hub-haven-email.sql` in the existing Supabase SQL editor **before** deploying the app change. It is one transaction and safe to reapply. It moves her sessions, Google connection, Claude connector grants and task ownership to `haven@`, and updates the database's own access check. Audit fields keep the address recorded at the time.
2. Deploy the app. It treats `havenmb@` as an alias of `haven@`, so either address signs in as the same person.
3. Haven signs in with **Continue with Google** and picks `haven@moderncre8ve.com`.

If the app is deployed first, Google sign-in succeeds but her tabs fail to load their data until the SQL runs. Fresh projects use the updated `ops-hub.sql`.

## Retired: Ops Hub status source

The `ops-hub-status` document (a snapshot of the rollout, published 2026-11-20) was withdrawn the same day and removed from the Tech tab once the live [Status tab](#status-tab) replaced it. Its ID stays in the database allowlist so its revision history remains valid; no SQL is needed to retire it.

## Adding a context source

Every ID in `OPS_SOURCES` (`app/utils/ops-sources.server.js`) must also be in the database allowlist. Each tab and `list_context` checks every visible source, so one unknown ID fails the whole read with "Unknown source" (400). This happened on 2026-11-20 when `wave-2-push-plan` shipped without its SQL.

1. Add the ID to the list in `scripts/sql/ops-hub-sources.sql`, `ops-hub.sql` and `ops-hub-owner-parity.sql`. `npm run test:ops-hub` fails if any of the three is missing an app source.
2. Run `scripts/sql/ops-hub-sources.sql` in the Ops Supabase SQL editor.
3. Deploy the app change.


## Rob's to-dos tab (`rob-todos`, December 2026)

`/ops/todos` shows Rob's checklist, the Claude Doc "Ops Hub to-dos: what needs Rob" (artifact `Hrzg53T6XdHe8XdTCwayXU`), as the owner-only `rob-todos` source. A scheduled Claude task refreshes the Doc twice a day and republishes it here with the connector's `publish_context`. It has no hub task list.

1. Run `scripts/sql/ops-hub-sources.sql` in the Ops Supabase SQL editor **before** deploying. It only adds `rob-todos` to the database's source allowlist and is safe to reapply. Until it runs, every tab and `list_context` fail with "Unknown source".
2. Deploy the app change.
3. The first scheduled run publishes revision 1. Until then the tab shows the dated initial summary and `/ops/status` counts it as out of date.

## Existing deployments: Wave 2 push plan source

The Catalog tab has a **Wave 2 single-push plan** source (`wave-2-push-plan`, status draft), the plan for releasing the 10 Wave 2 products in one push (artifact `DkRj6CT3n7XpCWrQNxAW6o`).

1. Run `scripts/sql/ops-wave-2-push-plan-source.sql` in the existing Supabase SQL editor **before** deploying. It only adds the ID to the database's source allowlist and is safe to reapply.
2. Deploy. If the app is deployed first, reading context fails with "Unknown source" until the SQL runs, because every visible source is checked when a tab or `list_context` loads.
3. Publish the plan's text to `wave-2-push-plan` with the connector. The artifact itself is private to Rob until he shares it with Haven from its page on claude.ai.

**Production status (2026-11-20):** the app change shipped first, in #208, so Ops reads failed with "Unknown source" until the SQL was run. The SQL was then run in the production Ops Supabase project, and `ops_check_source` now includes `wave-2-push-plan` (verified with `pg_get_functiondef`). Steps 1–2 are done for production; step 3 is still to do.

## Expiring ops Admin token

The ops Dev Dashboard app's Admin API token can be an **expiring** offline token: a 1-hour access token and a 90-day refresh token that rotates on every refresh ([ADR-0011](adr/0011-expiring-ops-admin-token.md)). The hub stores the pair encrypted in `ops_admin_tokens`, refreshes it shortly before it expires (and once on a 401), and serialises refreshes so two requests never rotate the same refresh token. With no stored token it uses the static `OPS_ADMIN_API_TOKEN`, so deploying the code alone changes nothing.

Every ops reader goes through `app/utils/ops-admin-token.server.js`: the public forms (still never the full-scope token), the ops dashboard and everything built on it (care automation, pipeline, live panels, status), the PO fallback, the ops-dashboard MCP server and `scripts/verify-ops-token.mjs`.

### Starting with no ops token on Oxygen

If the hourly worker's log shows `"opsToken":"none"`, Oxygen has neither token and the public forms answer 500. Don't mint a static token first: steps 1 to 3 below are the fix. The stored token alone makes the forms save. Then send one test "Request this piece" from the Warwick page with an email address that isn't a customer yet (the status row reads the newest `piece-request` customer by creation date, so an existing customer doesn't tick it). In this case there is no static token to fall back to, so do step 5 only after step 4 is green.

### Switch-on order

Do these in order. Don't turn on the Dev Dashboard setting until step 4 is green.

To see where you are at any point, run `node --env-file=.env scripts/check-expiring-ops-token.mjs` (`npm run check:ops-token` where the settings are already in the process environment, as in a cloud session). It is read-only: it asks the Ops database for the token's status row, which holds dates and an error label and never the token, lists which settings are present by name, says which token readers on that machine would use, and names the next step. It only sees the machine it runs on, so Oxygen's own state is still read from `/ops/status`.

1. **Run the SQL.** Run [`scripts/sql/ops-admin-token.sql`](../scripts/sql/ops-admin-token.sql) in the Ops Supabase SQL editor. It's additive and safe to reapply.
2. **Deploy.** Merge the change. Set `OPS_SHOPIFY_CLIENT_ID` and `OPS_SHOPIFY_CLIENT_SECRET` on Oxygen to the **ops** app's client credentials (Dev Dashboard → the ops app → Settings → Credentials; not Claude2). Redeploy so they take effect. `/ops/status` → Request this piece form → **Ops token source** now says "Static OPS_ADMIN_API_TOKEN".
   **Prerequisite: the hourly worker.** `OPS_JOB_SECRET` must be set in GitHub Actions secrets and on Oxygen (see [ops-care-automation.md](ops-care-automation.md)), and the "Logistics email worker" Action must have run successfully at least once. The care-tick is what refreshes the token hourly. Without it, only page traffic does, and 90 quiet days would let the refresh token lapse. `/ops/status` → **Hourly token refresh** shows whether the secret is set.
3. **Re-mint and seed.** On the Mac, run:
   ```bash
   node scripts/get-admin-token.mjs --ops <ops_client_id>
   ```
   Leave the client secret off the command line: the script then asks for it with hidden input, so it never lands in shell history (macOS zsh keeps lines that start with a space unless `HIST_IGNORE_SPACE` is set). The script also asks for the Ops Supabase project URL, its secret key and `OPS_CONNECTION_ENCRYPTION_KEY`, using the same values as on Oxygen. The two secrets are typed with hidden input, held in memory for that run only and never written to disk, so **don't put them in `.env`**. (If they are already in the environment, it uses those instead. If you ever do add them to `.env`, remove them afterwards.) Then approve in the browser. The script requests an expiring token (`expiring=1`), stores it encrypted in the Ops database and prints only the expiry dates. It doesn't change `.env`, and the existing static token keeps working. The access token it stores lasts one hour, so do step 2 (client credentials on Oxygen, redeployed) **before** this step: a token seeded without them works until that hour is up, then the forms fail again unless a static token is set. `/ops/status` then shows **Shopify token for saving requests** red with "expired and can't be refreshed".
4. **Verify on `/ops/status`.** **Ops token source** should say "Stored and refreshing", with the next expiry, and **Hourly token refresh** should be green. Right after seeding the row says "Stored, waiting for its first refresh on Oxygen"; it turns green only once Oxygen has refreshed the token since the seed, about an hour later. Also open the newest "Logistics email worker" run in GitHub Actions: its log line must show `"opsToken":"stored"` and `"opsTokenOk":true`. A red run with `"opsTokenProblem":"no_usable_stored_token"` means Oxygen can't read what was seeded (wrong `OPS_CONNECTION_ENCRYPTION_KEY` when seeding); `"opsToken":"env"` or `"none"` on a green run means the seed went to a different database. Rob's to-do "Move the ops Shopify token to expiring tokens" ticks off only when both rows are green.
5. **Only then turn on expiring tokens for the ops app.** Dev Dashboard → the ops app → Settings → **Admin API token expiry** → Turn on (the "Expiring access tokens" security measure). First, in the card's linked logs, filter Token type to "Offline, non-expiring" and confirm nothing recent still uses it. Shopify takes up to 30 minutes to enforce it. Leave "Enforced IP restrictions" **off**, because Oxygen has no fixed outgoing IPs.
6. **Re-check the forms and `/ops`** after 30 minutes. Send one test "Request this piece" and one contact message, open `/ops` (orders), a customer, Communications and `/ops/status`, and check the Dev Dashboard logs for rejected requests. Then remove the now-useless static `OPS_ADMIN_API_TOKEN` from Oxygen, `.env` and the cloud environment.

**Rollback:** turn the Dev Dashboard setting off. The static token works again within 30 minutes, as long as it wasn't removed.

### Upkeep

- The hourly care-tick (`.github/workflows/care-tick.yml`) refreshes the token when due, so the refresh token can't lapse in a quiet spell. Any form or `/ops` request also refreshes it.
- **A red "Logistics email worker" run with `"opsTokenOk": false`** in its log: the care-tick ran, but the stored token couldn't be kept alive (it answers 503). `opsTokenProblem` names the cause: `refresh_rejected` means re-run step 3; `no_usable_stored_token` means the refresh failed, so check `/ops/status`; `store_unreachable` means the Ops database couldn't be read.
- **"Not refreshed for over 24 hours"** on `/ops/status`: the hourly worker isn't running. Check `OPS_JOB_SECRET` and the Action's runs.
- **"Refresh token runs out soon"** (under 14 days left): the token hasn't refreshed for about 76 days. Fix the worker, or re-run step 3.
- `verify-ops-token.mjs` and the ops-dashboard MCP server use the stored token only if the Ops database settings are in their environment. Pass them for one run, for example `OPS_SUPABASE_URL=… OPS_SUPABASE_SECRET_KEY=… node scripts/verify-ops-token.mjs` (start the line with a space if your shell keeps history), rather than leaving them in `.env`.
- **"Shopify rejected its refresh token"** on `/ops/status`: re-run step 3. This happens if the app was reinstalled, re-minted without seeding, or not used for 90 days.
- **"No ops token" after a seed that printed "Stored the expiring ops token"**: the seed landed somewhere Oxygen doesn't read. The status row and the worker log's `opsTokenProblem` say which: `store_not_configured` means `OPS_CONNECTION_ENCRYPTION_KEY` (64 hex) or the Ops database settings are missing on Oxygen; `nothing_seeded` means the script used a different `OPS_SUPABASE_URL` (it takes one from the Mac's `.env` or shell without asking, if set); `sql_not_run` means the SQL isn't in Oxygen's database.
- **"It can't refresh"**: `OPS_SHOPIFY_CLIENT_ID` / `OPS_SHOPIFY_CLIENT_SECRET` are missing on Oxygen.
- **"Couldn't read the stored token"**: the SQL hasn't been run in this database.
- Rotating `OPS_CONNECTION_ENCRYPTION_KEY` makes the stored token unreadable. Re-run step 3 afterwards.
- Adding scopes (tech-debt step 19b) is the same step 3, with the scopes added to `app/utils/ops-app-scopes.js`, which `scripts/get-admin-token.mjs --ops` requests and `scripts/verify-ops-token.mjs` checks against. The list was widened on 2026-12-04 to match the released app version.

## Status tab

`/ops/status` is the live rollout checklist, split into **Haven's to-dos** and **Rob's to-dos**. Each step ticks itself off from the hub's own data every time the page loads: sign-ins, Google connections, the care@ sender, approved templates, PDF and signature, emails sent, the worker secret, the sign-in cutover flag, the PO and request-form email settings, the last saved "Request this piece", pipeline Reply needed tasks and document freshness. Steps the hub can't see (the old ChatGPT hub, Google scopes) show as "can't be checked". Below the lists are the email settings Haven decides and an area-by-area view.

It needs no setup of its own and only reads tables and settings that already exist. The **Ops token source** row reads `ops_admin_tokens` and says "Couldn't read" until `scripts/sql/ops-admin-token.sql` runs. Only booleans, counts and dates reach the browser. Rules are in `app/utils/ops-status.js` (tested in `tests/ops-hub-status.test.mjs`), reads in `app/utils/ops-status.server.js`.
