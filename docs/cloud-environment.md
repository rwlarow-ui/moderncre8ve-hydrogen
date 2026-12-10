# Claude Code cloud environment

How this repo runs in Claude Code cloud sessions (claude.ai/code, `claude --cloud`).
Environments can only be created and edited in the claude.ai/code web UI.
Docs: https://code.claude.com/docs/en/cloud-environments

## What carries over automatically (it is in the clone)

- `CLAUDE.md`, `.claude/settings.json` (hooks, permissions), `.claude/skills/`, `.mcp.json`
- `scripts/cloud-session-start.sh` runs as a SessionStart hook. It does nothing locally. When `CLAUDE_CODE_REMOTE=true` it writes `.env` from the environment's variables, runs `npm ci` if needed, and runs `react-router typegen`.

## What does not carry over

- `.env`: gitignored. It is rebuilt from the environment variables listed below.
- `.claude/settings.local.json` and everything in `~/.claude`.
- Plugins (`enabledPlugins`) are not installed in the cloud VM.
- Mac-only tools: Desktop Commander, computer use, Claude in Chrome, iMessage, the built-in browser.
- furniture-studio concepts live in `~/.moderncre8ve/furniture-studio` on the Mac. The MCP server starts with an empty store. Concepts and renders saved in a cloud session are lost with the container. The fal MCP server (concept renders) is in `.mcp.json` but needs an OAuth sign-in a cloud session can't start; see ADR-0012 § Open items.
- Local-only docs, gitignored because the repo is public: `docs/xin-yean-order-memory-2026-11.md` is the full record of the first Xin Yean wholesale order (supplier contacts, payment and shipment identifiers, the supplier verification). It exists only on the owner's Mac. What a cloud session can rely on: the order is paid in full under DDP terms (costs are in `docs/xin-yean-order-cost-2026-11.md`), the supplier was verified as legitimate in November 2026, the container reached Long Beach on 2026-11-19, and door delivery is expected 2026-12-13 to 12-19. Still open: check on arrival whether the DT7258 desk and CW8137 Wishbone chair came in natural ash or walnut-stained ash. For contacts or tracking numbers, ask the owner.
- claude.ai connectors (Shopify, Google Drive, Gmail, Calendar…) can be enabled per cloud session. Their traffic goes through Anthropic, so they need no allowlist entries.

## Environment settings

Owner decision 2026-12-03: the environment carries the full set of credentials and unrestricted network on purpose, so cloud sessions can do what the Mac can. It is a personal environment (only the owner's sessions use it). Treat every cloud session as holding production write access.

**Name:** `moderncre8ve-hydrogen`

**Network access:** Unrestricted. (Until 2026-12-03 it was Limited with an allowlist; without `moderncre8ve.myshopify.com` on it every Admin and Storefront API call failed with a proxy 403.)

**Setup script.** It runs as root on Ubuntu 24.04 with Node 22 on PATH, each time a container is built fresh, and starts in the directory that holds the checkout (not inside it). Saved on the environment 2026-12-03; before that the environment had none. Likely cause of ops-dashboard failing with "Connection closed" at session start: it imports `jose`, and `node_modules` did not exist yet when the MCP servers launched. Confirmed 2026-12-04: a fresh session started with `node_modules` already in place and ops-dashboard connected (tech debt step 33):

```bash
#!/bin/bash
# Install the storefront's dependencies before Claude starts, so the
# ops-dashboard MCP server (needs node_modules) can connect.
# Best effort: the SessionStart hook repeats these steps if this fails.
if [ -d moderncre8ve-hydrogen ]; then
  (cd moderncre8ve-hydrogen && npm ci --no-audit --no-fund && npx react-router typegen) || true
fi
```

**Environment variables.** Anyone who uses the environment can read these values.

| Key | Copy? | Why |
|-----|-------|-----|
| `SESSION_SECRET` | New value | Generate a fresh one; don't reuse the local one |
| `PUBLIC_STORE_DOMAIN`, `PUBLIC_STOREFRONT_API_TOKEN`, `PUBLIC_STOREFRONT_ID`, `PUBLIC_CHECKOUT_DOMAIN`, `SHOP_ID` | Yes | Dev server / Storefront API (public-scope token) |
| `PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID`, `PUBLIC_CUSTOMER_ACCOUNT_API_URL` | Yes | Customer Account API (public) |
| `CUSTOM_COLLECTION_BANNER_METAFIELD` | Yes | Config, not secret |
| `OPS_ADMIN_API_TOKEN` | Yes | Static ops token, used by the ops-dashboard MCP and ops/trade code. Stops working once the ops app's "Admin API token expiry" is turned on (ADR-0011): after that the cloud MCP needs the stored expiring token, which lives in the production Ops database |
| `OPS_DASHBOARD_PASSWORD` | New value, optional | Only needed for `/ops` login on the cloud dev server. Don't reuse the production password |
| `SHOPIFY_ADMIN_API_TOKEN` | Yes (process env only) | Full admin write access, for admin scripts in `scripts/` run from the cloud. A script run here changes the live store |
| `SHOPIFY_CLI_PARTNERS_TOKEN` | Yes (process env only) | Deploy access. Deploys still go through Oxygen CI; don't deploy from a session |
| `OPS_SUPABASE_URL`, `OPS_SUPABASE_SECRET_KEY`, `OPS_GOOGLE_CLIENT_ID`, `OPS_GOOGLE_CLIENT_SECRET`, `OPS_APP_URL`, `OPS_INDIVIDUAL_LOGIN_ENABLED` | Yes (process env only) | Production ops hub settings. This is the production Ops database, not a copy |
| `PUBLIC_GOOGLE_GTM_ID` | Yes (process env only) | The live GA4 tag ID (`G-08LS6GEXG3` since 2026-12-10; update the cloud environment's copy when Oxygen changes). **Keep it out of `KEYS`:** in `.env` it would send cloud dev-server traffic to the live GA4 property |
| `PRIVATE_STOREFRONT_API_TOKEN`, `MOKKER_API_KEY`, `WEAVERSE_PROJECT_ID` | Yes (process env only) | Unused by current code; harmless, can be removed |
| `OPS_CONNECTION_ENCRYPTION_KEY`, `OPS_SHOPIFY_CLIENT_ID`, `OPS_SHOPIFY_CLIENT_SECRET` | **Not set yet** | Needed for the ops MCP to read and refresh the stored expiring ops token (tech debt step 30). Until then it runs on the static `OPS_ADMIN_API_TOKEN`. `NODE_USE_ENV_PROXY=1 npm run check:ops-token` shows which are missing and what to do next |
| `OPS_JOB_SECRET` | Not set | Only the hourly care-tick on Oxygen needs it |

"Process env only" means the variable is visible to `node scripts/...` and the MCP servers but is not written to `.env`, so the dev server does not see it. `scripts/cloud-session-start.sh` writes only its `KEYS` (the first six rows). Add a key to `KEYS` only when the cloud dev server needs it.

### Copying the values

Run this on the Mac, from the live clone. It puts the `.env` keys (the first six rows) on the clipboard with fresh cloud-only `SESSION_SECRET` and `OPS_DASHBOARD_PASSWORD` values, and no value is printed to the terminal. Paste the clipboard into the environment's variables box:

```bash
cd ~/Developer/my-hydrogen-storefront && { echo "SESSION_SECRET=$(openssl rand -hex 32)"; echo "OPS_DASHBOARD_PASSWORD=$(openssl rand -base64 18)"; grep -E '^(PUBLIC_STORE_DOMAIN|PUBLIC_STOREFRONT_API_TOKEN|PUBLIC_STOREFRONT_ID|PUBLIC_CHECKOUT_DOMAIN|PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID|PUBLIC_CUSTOMER_ACCOUNT_API_URL|SHOP_ID|CUSTOM_COLLECTION_BANNER_METAFIELD|OPS_ADMIN_API_TOKEN)=' .env; } | pbcopy
```

`OPS_ADMIN_API_TOKEN` is not in the local `.env` yet. Mint it first in your own terminal with `node scripts/get-admin-token.mjs --ops --static <client_id> <client_secret>`, which runs an OAuth flow and appends the token to `.env` (without `--static` the script seeds the expiring token into the Ops database and leaves `.env` alone). Check it with `node scripts/verify-ops-token.mjs`, then run the copy command. The process-env-only keys were added to the environment by hand.

## Verified 2026-12-03

Checked from a cloud session with read-only calls; no value was printed.

- Both Admin tokens, both Storefront tokens and the Ops Supabase key authenticate. `PUBLIC_GOOGLE_GTM_ID` equals the live ID.
- The static ops token had four scopes, `read_orders, write_orders, read_customers, write_customers`, and no `read_all_orders`: a query for orders before 2026-08-01 returned none with it and returned orders with the full Admin token. Superseded on 2026-12-04, below.

## Verified 2026-12-04

Checked from a cold-start cloud session with read-only calls; no value was printed.

- ops-dashboard connected at session start and `list_current_orders` returned orders (tech-debt step 33). The SessionStart hook printed only `wrote .env (11 keys)`; `node_modules` was already in place from the environment's setup script.
- The owner released a wider version of the ops app ("OPS HUB MCP") and re-minted the static ops token. Shopify updated the existing token in place, so the value did not change and no session restart was needed. It now reports 88 scopes, taken from the app's Dev Dashboard config and recorded in `app/utils/ops-app-scopes.js`, and `node scripts/verify-ops-token.mjs` passes against that list. This supersedes the four-scope finding of 2026-12-03 above: the token has `read_all_orders`, a query for orders before 2026-08-01 returns orders, and products and `production_po` metaobjects read without an access error.
- The set includes `write_products`, `write_themes`, `write_theme_code` and `write_metaobjects`, so the ops token is no longer a narrow credential; the owner chose to keep that set. The public forms and the ops-dashboard MCP run on it.
- No expiring ops token is stored yet (the `ops_admin_tokens` table is empty, tech-debt step 30), so the static token is the one in use everywhere. Once one is seeded it cannot be read from the cloud without `OPS_CONNECTION_ENCRYPTION_KEY`; check it on `/ops/status`, or run `NODE_USE_ENV_PROXY=1 npm run check:ops-token` in a session: it reads the status row (dates only, no token) and lists what is still missing.

## Outbound requests from Node

Cloud sessions reach the internet only through a proxy (`HTTPS_PROXY`). Node's `fetch` ignores it unless `NODE_USE_ENV_PROXY=1` is set. `.mcp.json` sets that for ops-dashboard and the healthcheck script sets it for itself; for any other script that calls Shopify, prefix it: `NODE_USE_ENV_PROXY=1 node scripts/...`. The variable does nothing where no proxy is set, so it is safe on the Mac.

## Side effects to know

- The Oxygen workflow runs on every push, so each branch a cloud session pushes builds an Oxygen preview deployment.
- The ops-dashboard MCP writes to the **live** store (notes and tags) even from the cloud.
- With `SHOPIFY_ADMIN_API_TOKEN` in the process environment, any admin script run in a cloud session writes to the live store too. Read what a script does before running it.
