# Ops Hub MCP

"Ops Hub MCP" names three different things in this project. This page says which is which, what the Claude connector does, and how to check it. Setup steps and definitions live in the files linked here; this page does not repeat them.

## Which one do you mean?

| Name | What it is | Home |
|---|---|---|
| **The Ops Hub connector** | The remote MCP server at `https://moderncre8ve.com/ops/bridge/mcp`, added in Claude as a custom connector. It reads and publishes hub documents. This is the one this page covers. | [`docs/ops-hub-setup.md`](../ops-hub-setup.md) § 4, ADR-0008 |
| **The ops Shopify app ("OPS HUB MCP")** | The Dev Dashboard app that issues the hub's expiring Admin token. It is a Shopify app, not an MCP server, despite its name. | [`CLAUDE.md`](../../CLAUDE.md) → Admin API Access, ADR-0011 |
| **`ops-dashboard`** | The local stdio MCP server in `.mcp.json`: orders, customers, products, rollout status and production POs. | `scripts/ops-dashboard-mcp.mjs` |

The full list of things called "Ops" or "Ops Hub", and the terms for hub documents (section, source, seed, revision, status, visibility, freshness), is in [`docs/vocabulary.md`](../vocabulary.md) → Ops Hub.

## The connector

It serves the documents shown in the hub's tabs (`/ops/*`). Each document sits in a **source**: a fixed slot such as `debt-register`, registered in `app/utils/ops-sources.server.js`.

| Tool | What it does |
|---|---|
| `list_context` | Returns every source the signed-in person may see, with its published document and revision. A source that has never been published has only its dated seed summary and starts at revision `0`. |
| `publish_context` | Replaces a source's document with a full text or Markdown export, up to 100,000 characters. Needs `sourceId`, `content`, `expectedRevision` and `sourceUpdatedAt`; `status` (`current`, `draft` or `historical`) is optional. |
| `withdraw_context` | Hides a source's published document and keeps its revision history. |

To publish:

1. Call `list_context` and note the source's current revision.
2. Call `publish_context` with that number as `expectedRevision` and the document's real update time as `sourceUpdatedAt`.
3. If the hub reports a revision conflict, someone else published in between. Read again before retrying.

Editing a Claude artifact or Doc does not update the hub. Nothing reaches it until `publish_context` is called.

What it cannot do: it has no tools for orders, customers, tasks, Gmail, Calendar, Shopify writes, PO actions or sending messages. For orders, customers and products, use `ops-dashboard`.

Owner-only sources such as `rob-todos` are private to the owner. This repository is public, so do not copy their contents into it.

Code: `app/routes/ops_.bridge.mcp.ts` (the endpoint, POST only) and `app/utils/ops-bridge.server.js` (tools and sign-in).

## Check that it works

| Check | How |
|---|---|
| The connector answers | In a Claude session that has the connector, ask for the Ops context registry (`list_context`). A list of sources means sign-in, the database and the source allowlist are all fine. |
| "Unknown source" (400) on every read | A source id is in the app and missing from the database allowlist. See [`docs/ops-hub-setup.md`](../ops-hub-setup.md) → Adding a context source. |
| Hub storage and settings | `node --env-file=.env scripts/check-ops-hub.mjs`. It reports whether each setting is present and whether the database answers, without printing credentials. |
| Tests | `npm run test:ops-hub` |
| Connector grants | Review or revoke them at `/ops/settings`. |
| The ops Admin token (the Shopify app, not the connector) | `npm run check:ops-token`, or `/ops/status` → Ops token source. Both are read-only. |

## Sources on 2026-12-18

A dated snapshot from `list_context`. Revisions change with every publish, and `rob-todos` is republished twice a day, so run `list_context` for the current state.

Published documents:

| Source | Section | Visibility | Status | Revision |
|---|---|---|---|---|
| `rob-todos` | todos | owner | current | 6 |
| `catalog-todos` | catalog | team | current | 15 |
| `wave-2-push-plan` | catalog | team | draft | 9 |
| `seo-visibility` | marketing | team | current | 5 |
| `trade-pipeline` | sales | team | current | 3 |
| `debt-register` | tech | team | current | 2 |
| `design-system` | brand | team | current | 5 |

Seed only, nothing published:

| Source | Section | Visibility | Status |
|---|---|---|---|
| `december-calendar` | marketing | team | draft |
| `catalog-cleanup` | catalog | team | historical |
| `daily-dashboard` | daily | owner | historical |
| `daybook` | daily | owner | historical |
| `brief-2026-11-12` | daily | owner | historical |
| `brief-2026-11-01` | daily | owner | historical |
| `replacing-weaverse` | tech | team | historical |
