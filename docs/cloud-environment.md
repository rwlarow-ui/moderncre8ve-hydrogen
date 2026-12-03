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
- furniture-studio concepts live in `~/.moderncre8ve/furniture-studio` on the Mac. The MCP server starts with an empty store.
- Local-only docs, gitignored because the repo is public: `docs/xin-yean-order-memory-2026-11.md` is the full record of the first Xin Yean wholesale order (supplier contacts, payment and shipment identifiers, the supplier verification). It exists only on the owner's Mac. What a cloud session can rely on: the order is paid in full under DDP terms (costs are in `docs/xin-yean-order-cost-2026-11.md`), the supplier was verified as legitimate in November 2026, the container reached Long Beach on 2026-11-19, and door delivery is expected 2026-12-13 to 12-19. Still open: check on arrival whether the DT7258 desk and CW8137 Wishbone chair came in natural ash or walnut-stained ash. For contacts or tracking numbers, ask the owner.
- claude.ai connectors (Shopify, Google Drive, Gmail, Calendar…) can be enabled per cloud session. Their traffic goes through Anthropic, so they need no allowlist entries.

## Environment settings

This section is the intended setup. The live environment differs: see "Actual state, checked 2026-12-03" below before relying on it.

**Name:** `moderncre8ve-hydrogen`

**Network access:** Limited, with "Allow package managers" on. Allowed domains:

```
moderncre8ve.myshopify.com
*.myshopify.com
shopify.com
*.shopify.com
cdn.shopify.com
moderncre8ve.com
checkout.moderncre8ve.com
*.o2.myshopify.dev
```

**Setup script.** It runs as root on Ubuntu 24.04 with Node 22 on PATH, each time a container is built fresh, and starts in the directory that holds the checkout (not inside it). Saved on the environment 2026-12-03; before that the environment had none. Likely cause of ops-dashboard failing with "Connection closed" at session start: it imports `jose`, and `node_modules` did not exist yet when the MCP servers launched. Inferred, not observed, and the script is unproven until a fresh session starts on the environment (tech debt step 33):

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
| `OPS_ADMIN_API_TOKEN` | Yes | Scoped static ops token (orders and customers only), used by the ops-dashboard MCP and ops/trade code. Stops working once the ops app's "Admin API token expiry" is turned on (ADR-0011): after that the cloud MCP needs the stored expiring token, which lives in the production Ops database |
| `OPS_DASHBOARD_PASSWORD` | New value, optional | Only needed for `/ops` login on the cloud dev server. Don't reuse the production password |
| `SHOPIFY_ADMIN_API_TOKEN` | **No** | Full admin write access. Keep it on the Mac only. Without it, production-PO sending (`production-po.server.js`) and admin-token scripts in `scripts/` fail in the cloud; the ops dashboard uses `OPS_ADMIN_API_TOKEN` |
| `SHOPIFY_CLI_PARTNERS_TOKEN` | **No** | Deploy access. Deploys go through Oxygen CI |
| `OPS_SUPABASE_*`, `OPS_GOOGLE_*`, `OPS_APP_URL`, `OPS_INDIVIDUAL_LOGIN_ENABLED` | **No** | Production ops hub secrets and login |
| `PUBLIC_GOOGLE_GTM_ID` | **No** | Would send dev traffic to the live GA4 property. When it's unset, the dev server simply loads no GA4 |
| `MOKKER_API_KEY`, `WEAVERSE_PROJECT_ID`, `PRIVATE_STOREFRONT_API_TOKEN` | **No** | Unused or dead |

When you add a key to the table, also add it to `KEYS` in `scripts/cloud-session-start.sh`.

### Copying the values

Run this on the Mac, from the live clone. It puts the approved keys on the clipboard with fresh cloud-only `SESSION_SECRET` and `OPS_DASHBOARD_PASSWORD` values, and no value is printed to the terminal. Paste the clipboard into the environment's variables box:

```bash
cd ~/Developer/my-hydrogen-storefront && { echo "SESSION_SECRET=$(openssl rand -hex 32)"; echo "OPS_DASHBOARD_PASSWORD=$(openssl rand -base64 18)"; grep -E '^(PUBLIC_STORE_DOMAIN|PUBLIC_STOREFRONT_API_TOKEN|PUBLIC_STOREFRONT_ID|PUBLIC_CHECKOUT_DOMAIN|PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID|PUBLIC_CUSTOMER_ACCOUNT_API_URL|SHOP_ID|CUSTOM_COLLECTION_BANNER_METAFIELD|OPS_ADMIN_API_TOKEN)=' .env; } | pbcopy
```

`OPS_ADMIN_API_TOKEN` is not in the local `.env` yet. Mint it first in your own terminal with `node scripts/get-admin-token.mjs --ops --static <client_id> <client_secret>`, which runs an OAuth flow and appends the token to `.env` (without `--static` the script seeds the expiring token into the Ops database and leaves `.env` alone). Check it with `node scripts/verify-ops-token.mjs`, then run the copy command.

## Actual state, checked 2026-12-03

The live environment has drifted from the settings above. Checked from a cloud session with read-only calls; no value was printed.

- **Network access is Unrestricted**, not Limited, so the allowed-domains list above is not in force. (Earlier the same day it was Limited without `moderncre8ve.myshopify.com`, which made every Admin and Storefront API call fail with a proxy 403.)
- **Twelve variables marked "No" above are set:** `SHOPIFY_ADMIN_API_TOKEN`, `SHOPIFY_CLI_PARTNERS_TOKEN`, `OPS_SUPABASE_URL`, `OPS_SUPABASE_SECRET_KEY`, `OPS_GOOGLE_CLIENT_ID`, `OPS_GOOGLE_CLIENT_SECRET`, `OPS_APP_URL`, `OPS_INDIVIDUAL_LOGIN_ENABLED`, `PUBLIC_GOOGLE_GTM_ID` (the live ID), `MOKKER_API_KEY`, `WEAVERSE_PROJECT_ID`, `PRIVATE_STOREFRONT_API_TOKEN`. Both Admin tokens, both Storefront tokens and the Supabase key authenticate. Whether they stay is an owner decision: tech debt #21.
- **They reach the process environment, not `.env`.** `scripts/cloud-session-start.sh` writes only its `KEYS`. So `node scripts/...` and the MCP servers see them, while the dev server (which reads `.env`) does not: it still loads no GA4 and has no Ops database settings.
- **Not set:** `OPS_CONNECTION_ENCRYPTION_KEY`, `OPS_SHOPIFY_CLIENT_ID`, `OPS_SHOPIFY_CLIENT_SECRET`, `OPS_JOB_SECRET`. Without the first, the stored expiring ops token cannot be decrypted here, so the cloud MCP still runs on the static `OPS_ADMIN_API_TOKEN`.
- The static ops token's scopes are `read_orders, write_orders, read_customers, write_customers`. It has no `read_all_orders`, so orders older than 60 days are not readable with it (confirmed: a query for orders before 2026-08-01 returns none with this token and returns orders with the full Admin token). ADR-0011 lists `read_all_orders` for the ops app, so the static token predates that scope or it was never granted.

## Outbound requests from Node

Cloud sessions reach the internet only through a proxy (`HTTPS_PROXY`). Node's `fetch` ignores it unless `NODE_USE_ENV_PROXY=1` is set. `.mcp.json` sets that for ops-dashboard and the healthcheck script sets it for itself; for any other script that calls Shopify, prefix it: `NODE_USE_ENV_PROXY=1 node scripts/...`. The variable does nothing where no proxy is set, so it is safe on the Mac.

## Side effects to know

- The Oxygen workflow runs on every push, so each branch a cloud session pushes builds an Oxygen preview deployment.
- The ops-dashboard MCP writes to the **live** store (notes and tags) even from the cloud.
