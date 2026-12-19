# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project: ModernCre8ve Hydrogen Storefront

Handcrafted modern furniture (mid-century, Scandinavian, Japandi) — moderncre8ve.com rebuild.

- **Store:** moderncre8ve.myshopify.com. The 64-product catalog rollout scope has 41 Active (the 4 protected products, 9 released in five batches Nov 9–12, 3 Wave 2 products activated Dec 4, and 25 the owner activated Dec 16; the 28 from December are recorded as owner-directed releases and tagged `request-only`), 22 Draft and 1 Archived (verified 2026-12-19); this is not the whole-store count. See `docs/catalog-rollout-2026-11/`.
- **Template:** forked from a third-party Hydrogen furniture theme; the hosted page builder was replaced by an in-repo page builder (`app/page-builder/`)
- **Repo:** github.com/rwlarow-ui/moderncre8ve-hydrogen
- **Source of truth:** this repo's `main` is what's live in production. Note that the Oxygen workflow is `on: [push]`, so a push to **any** branch also builds an Oxygen deployment (non-`main` branches get preview environments). `github.com/rwlarow-ui/moderncre8ve-storefront` is an **archived** earlier fork — never edit it or review against it. On the owner's Mac the live clone is `~/Developer/my-hydrogen-storefront` (moved out of `~/Desktop` on 2026-11-22 because iCloud Drive offloaded `.git` objects and hung `git fetch` — keep it out of iCloud-synced folders). `~/Desktop/my-hydrogen-storefront 2` is a **symlink** to that `~/Developer` clone, not a separate copy — git commands run there operate on the same working tree. There is no longer a local clone of the archived fork (the old `~/my-hydrogen-storefront` path was removed in the 2026-11-22 cleanup); the archived fork is only the `moderncre8ve-storefront` GitHub repo above — never edit it. ADRs live in `docs/adr/` here, numbered in sequence. The tech debt register is `docs/tech-debt-2026-10.md`
- **Deploy target:** Shopify Oxygen
- **Vocabulary:** what the project's terms mean (Held vs Draft vs Unlisted, wave vs batch, the things called "Ops Hub") and where each list of open work lives: `docs/vocabulary.md`. A fact has one home; link to it
- **Status:** Phases 1–5 complete. **Live in production** — `moderncre8ve.com` resolves to the Hydrogen storefront on Oxygen (`powered-by: Shopify, Oxygen, Hydrogen`).

### Links
| Resource | URL |
|----------|-----|
| Live site | https://moderncre8ve.com (the old `moderncre8ve-v2-6aebe5cb62e16d9300dd.o2.myshopify.dev` environment URL has returned 404 since at least 2026-12-03 — don't use it for checks) |
| Shopify Admin | https://admin.shopify.com/store/moderncre8ve/hydrogen/1000097972 |

### Store Knowledge
- **Lead times:** All furniture 12–16 weeks (handcrafted to order). Wax products ship in 3–5 business days.
- **Newsletter:** Uses Shopify Customer API (`/api/customer`). Klaviyo was removed in v1.3.6.
- **Delivery:** White glove in-home delivery with assembly for 95%+ of orders.
- **Sales channels:** live products may be on Online Store, MODERNCRE8VE (Hydrogen), Microsoft Copilot, Meta AI, and Google AI Mode and Gemini (owner decision 2026-12-09; before that the rule was Online Store and Hydrogen only). Those AI channels sell outside the site's cart, so the `request-only` tag does not stop an order placed through them. **Request-only products are the exception: MODERNCRE8VE (Hydrogen) only, never Online Store** (owner decision 2026-12-19). On Online Store a `checkout.moderncre8ve.com/cart/<variant>:1` link opened a live checkout at the listed price, bypassing the site's cart guard; off it, the link returns 410. All 32 request-only products were taken off Online Store that day, and all 164 variant links then returned 410. When a product gets the `request-only` tag, exclude it from Online Store and every channel but Hydrogen. Still open: a direct Storefront API `cartCreate` with the public token, and any Shopify Catalog / AI channel listing, which the claude.ai Shopify connector can't see.

### Branding
Fonts, logo files and the color palette live in the `brand` skill (`.claude/skills/brand/`).

### Product photos
Fixing the photos already on products and collections (upscale, 2560 square white hero cutout, centred gallery crops in one shared shape, watermark removal, room scenes from a real cutout, alt text) and publishing them after owner approval lives in the `product-photos` skill (`.claude/skills/product-photos/`). One manifest per product under `docs/product-photos/`; tests: `npm run test:product-photos`. The furniture itself is never generated or redrawn.

### Pricing
Price checks against replica and designer-inspired listings, and how they feed the rollout's price/margin approval, live in the `pricing-positioning` skill (`.claude/skills/pricing-positioning/`). The imported Xin Yean seating line's benchmark is `docs/marketing/chair-pricing-research-2026-12.md`; it is evidence only until the owner approves prices.

### Key Files
| File | Purpose |
|------|---------|
| `app/page-builder/theme-schema.server.ts` | Theme settings (colors, fonts, footer, social links) |
| `app/page-builder/global-style.tsx` | Global CSS driven by theme settings |
| `app/utils/seo.server.ts` | SEO config (title templates, org schema) |
| `app/page-builder/pages/index.ts` | Page handle / template → composition mapping |
| `app/sections/main-product/index.tsx` | Product page template (lead time, variants, ATC) |
| `app/styles/app.css` | Global styles, font-face, CSS custom properties |
| `app/root.tsx` | Root layout, font preloads |

### Admin API Access
- **Token:** `SHOPIFY_ADMIN_API_TOKEN` in `.env` (full admin write scopes — local scripts only; keep it out of Oxygen once the ops token is live)
- **Ops hub token:** separate Dev Dashboard app ("OPS HUB MCP"). Since 2026-12-04 it is **broad, not narrow** (owner decision): 88 scopes including orders, customers, products, metaobjects, publications, content and theme writes, so treat it like the full admin token. The hub itself needs only `read_orders, read_all_orders, write_orders, read_customers, write_customers`. With the legacy install flow off, Shopify grants the scopes in the app's Dev Dashboard config, not the ones `get-admin-token.mjs` asks for. Preferred over `SHOPIFY_ADMIN_API_TOKEN` by the hub and the ops MCP server. It's an **expiring** offline token (1-hour access + rotating 90-day refresh), stored encrypted in the Ops Supabase `ops_admin_tokens` row and refreshed by `app/utils/ops-admin-token.server.js`, which every ops reader goes through. Oxygen needs `OPS_SHOPIFY_CLIENT_ID` / `OPS_SHOPIFY_CLIENT_SECRET` to refresh it. The static `OPS_ADMIN_API_TOKEN` is only the fallback while no token is stored (ADR-0011). Mint and seed with `node scripts/get-admin-token.mjs --ops <client_id>`: it asks for the client secret and the Ops Supabase settings on stdin and never writes them to disk, so keep them out of `.env`. Check with `/ops/status` → Ops token source, or `npm run check:ops-token` (read-only; what the machine it runs on can see, and the next step). The hourly care-tick (`OPS_JOB_SECRET`) keeps it refreshed and is a prerequisite for switching on. Switch-on order: `docs/ops-hub-setup.md` → Expiring ops Admin token
- **App:** "Claude2" in Shopify Dev Dashboard (Client ID: `fd5964839bc3fb47703bafb47d25d3fc`)

### Google Analytics / GTM
- **GA4 tag ID:** Oxygen's `PUBLIC_GOOGLE_GTM_ID` must be `G-08LS6GEXG3`, the Google tag for property `251836602`. Its hits arrive on the property's stream as `G-G4Q4Z6MM4B`, which is the ID reports show. **Don't** set the variable to `G-G4Q4Z6MM4B`: tested 2026-12-10, `gtag('config', 'G-G4Q4Z6MM4B')` sends nothing, which is why GA4 has no events from `moderncre8ve.com` up to that date. **Never** set it to `G-R1KFYYKE48` (Weaverse demo).
- Stream, Google Cloud project, service account and the SEO Truth Layer (runs from a separate repo) are in the `analytics-ga4` skill (`.claude/skills/analytics-ga4/`).

### MCP Servers
Configured in `.mcp.json`: **ops-dashboard** (local stdio server, `scripts/ops-dashboard-mcp.mjs` — Shopify Admin order/customer tooling, which can write tags and ops notes, plus read-only product, catalog-rollout and production-PO lookups: `list_products`, `get_product_detail`, `get_catalog_rollout_status`, `list_production_pos`, `get_production_po`) and **furniture-studio** (local stdio server, `scripts/furniture-studio-mcp.mjs` — parametric furniture concepts in eight forms (cabinet vanity, slab-side apron desk, platform bed with floating nightstands, faceted-front tall cabinet, credenza on a splayed leg base, slat-headboard platform bed, panel-headboard bed with nightstands, frame-top bed with a floating headboard): template, revisions, design checks, cut list / cost, CSV/DXF/OpenSCAD/CadQuery study exports, render prompts; no network access, files under `~/.moderncre8ve/furniture-studio` or `$FURNITURE_STUDIO_DIR`). Its model, `app/utils/furniture-studio.js`, also drives the `/ops/design` tab; tests: `npm run test:furniture`. Owner sketches for future forms, with which ones are built: `docs/furniture-studio/README.md`. New ideas (photo, sketch, catalog product, owner's 3D model, exported JSON) go from intake to a merged PR by `docs/furniture-studio/workflow.md` (ADR-0013): one committed concept folder per idea under `docs/furniture-studio/concepts/`, continued with `import_concept`, never a fresh `save_concept`. **Units (owner rule):** everything shop-facing is imperial — build packs, cut sheets, shop plans, drawings, render prompts and dimensions you quote to the owner are in inches (nearest 1/16; prompts to the nearest 1/2), and summaries add the metric value alongside, e.g. `63 1/8 in (1604 mm)`. The `/ops/design` length inputs take inches too (`2 3/16`, `2-3/16`, `2.1875`, or `55 mm`) and store exact mm. The model, its parameters (MCP tools included) and the CAD study exports (CSV / DXF / OpenSCAD / CadQuery / STEP) stay in mm. Apron and bed concepts also get a shop **build pack** (`app/utils/furniture-build-pack*.js`: inch cut list, drawer boxes for side-mount slides or, with the apron's `undermount` = 1, Blum TANDEM 563H undermounts, an optional lift-out divider tray per drawer (`trayRows` × `trayCols`), nested 3/4 ply / 1/4 luan / 1/4 tray-ply sheets, printable cut sheet, CNC DXF, GLB) in the tab's Build pack view and via the MCP tools `get_build_pack` / `export_cnc_dxf` / `export_3d`; STEP/STL go through `scripts/furniture-studio-export-step.py`, which needs CadQuery (set `FURNITURE_STUDIO_PYTHON` to a venv python that has it). **fal** (remote HTTP server `https://mcp.fal.ai/mcp`, OAuth per user via `/mcp` — never put a fal key in the repo or `.env`) generates concept renders from furniture-studio prompts; every generation spends fal credits, so ask first. Workflow: the `fal-render` skill.
Figma, Shopify (Storefront API), Shopify Dev and Ahrefs were all removed from `.mcp.json`; the claude.ai Shopify connector covers Admin API access.
Composer and Crypto.com servers visible in sessions are from another project — irrelevant here.

> **Ahrefs (informational):** The Ahrefs MCP connection was removed (was a stdio server in `.mcp.json`). Historical Ahrefs keyword data (March 2026) still informs SEO copy — see the comment in `app/utils/collection-seo-descriptions.ts` — and `AhrefsBot`/`AhrefsSiteAudit` crawl directives remain in `app/routes/[robots.txt].tsx`. Neither depends on the live MCP connection.

## Architecture

**Shopify Hydrogen** storefront with **React Router v7** (not Remix) and an in-repo page builder — page compositions are TypeScript modules, not hosted data.

### Critical: React Router, Not Remix
```js
// CORRECT
import { useLoaderData, Link, Form } from 'react-router';
// WRONG — never use
import { useLoaderData, Link, Form } from '@remix-run/react';
```

### Page Builder Data Flow
- A route loader calls `loadPage({ context, request }, { type, handle })` and renders the result with `<PageContent pageData={pageData} />`
- Compositions live in `app/page-builder/pages/` as typed modules; `getPageDefinition()` maps a page type / handle to one
- A section's props are `schema defaults → the item's saved data`, so a field added to a schema after a page was authored still arrives with its default. Prefer **destructuring defaults** (e.g. `showLeadTime = true`) anyway
- PAGE compositions are per-handle; PRODUCT/COLLECTION/BLOG/ARTICLE/ALL_PRODUCTS/COLLECTION_LIST are templates shared by every resource of that type. A Shopify page with no bespoke composition falls back to `app/page-builder/pages/page.ts`, which renders its admin content
- Sections may export a `loader`; it runs server-side during `loadPage` and its result arrives as the `loaderData` prop
- `useThemeSettings()` reads the settings the root loader resolved from `theme-schema.server.ts` — the single source of truth for theme values

### Troubleshooting
- **"Something's wrong here." right after the homepage loads** (the `generic-error.tsx` boundary): first load the site in an incognito window with extensions off. The 2026-10-09 report was an extension in the owner's normal profile — the page was fine in incognito and in clean automated sessions. Production hides the real error, so ask for the DevTools console output before changing code.
- **Logo sizing:** `public/logo.png` / `logo-alt.png` are tall 500×599 stacked wordmarks (downsized from 3004×3600 in #30 — keep them small, they load on every page), so the logo must be height-constrained by the header (`app/components/logo.tsx`), not just width-constrained, or it overflows the nav.
- **Typecheck:** `npm run typecheck` and `npm run build` both pass (the 2 `MoneyV2`/`CurrencyCode` errors in `app/sections/single-product/index.tsx` were fixed in `fa826f6`). Treat any typecheck error as a regression. In a fresh worktree run `npx react-router typegen` first, or `server.ts` reports a missing `virtual:react-router/server-build`.

### Component Schema
Section schemas use `createSchema({ type, title, settings })` — `settings`, NOT `inspector`.

### Domains (Shopify Admin → Settings → Domains)
| Host | Serves | Notes |
|------|--------|-------|
| `moderncre8ve.com` | Hydrogen on Oxygen | **Primary of the Hydrogen storefront (MODERNCRE8VE Production). Never change it.** `www` 301s to the apex |
| `checkout.moderncre8ve.com` | Online Store (Liquid) | **Primary of the Online Store.** Hosts checkout; its theme is the published Hydrogen Redirect theme (JS redirect to `moderncre8ve.com`, `noindex`, canonical to the storefront) |
| `moderncre8ve.myshopify.com` | 301 → `checkout.moderncre8ve.com` | Non-primary |

- `PUBLIC_CHECKOUT_DOMAIN` must be the checkout host: Hydrogen's Customer Privacy API derives its cookie domain from the common suffix of it and the storefront host, so with the myshopify host consent never initialises and storefront GA4 events are dropped (#58, #62).
- Make **one** domain change at a time and verify with `curl -sI https://moderncre8ve.com/` (must stay 200 with `powered-by: … Hydrogen`) before the next. Setting the checkout subdomain to target Hydrogen as Primary 301'd the whole site on 2026-10-09.
- Redirect-theme rollback: publish the previous MAIN theme "AD: 25-06 MASTER MASTER CURRENT". DNS is at GoDaddy.

### Environment
Required: `PUBLIC_STORE_DOMAIN`, `PUBLIC_CHECKOUT_DOMAIN` (`checkout.moderncre8ve.com` — the Online Store's primary domain, see Domains), `PUBLIC_STOREFRONT_API_TOKEN`, `SESSION_SECRET`, `SHOPIFY_ADMIN_API_TOKEN`, `PUBLIC_GOOGLE_GTM_ID`

### Common Tasks
- **Update GraphQL**: Edit `app/graphql/`, run `npm run codegen`
- **Add theme settings**: Edit `app/page-builder/theme-schema.server.ts` + `app/page-builder/global-style.tsx`, use `useThemeSettings()`
- **New section**: Create in `app/sections/`, export `schema` via `createSchema()`, register in `app/page-builder/components.ts`
- **Debug**: GraphiQL at `localhost:3456/graphiql`
- **Health check**: `/healthcheck` skill (`.claude/skills/healthcheck/`) or `npm run healthcheck` — tiers `static` / `env` / `live`
- **Loose ends**: `npm run loose-ends` prints what is still open across the registers in `docs/vocabulary.md` (Proposed ADRs, open tech debt, rollout register lag, stale register files, doc paths that no longer exist); `--github` adds open PRs, `--json` for data. Read-only; tests: `npm run test:loose-ends`. The `advisor` skill (`.claude/skills/advisor/`) turns that report, the registers and the Ops Hub into a brief: needs the owner / an agent can do now / stale or contradictory / workflow suggestions. It recommends only
- **Branch protection** on `main` (required check `npm run typecheck`, PR required with 0 approvals, admin bypass): target in `scripts/branch-protection.json`; `npm run branch-protection:check` compares it with GitHub, `scripts/branch-protection.sh apply` sets it from the owner's Mac (cloud sessions get 403 on the write). Don't change it in Settings → Branches
- **Cloud sessions** (claude.ai/code): see `docs/cloud-environment.md` — env vars, network allowlist, and what doesn't carry over; `scripts/cloud-session-start.sh` rebuilds `.env` in the VM
- **Deploy**: merge to `main`. `.github/workflows/oxygen-deployment-1000097972.yml` runs `npx shopify hydrogen deploy` on every push: `main` goes to production, other branches get Oxygen preview environments. Its `concurrency` group runs one deploy per branch at a time, so the newest push to `main` is always the one left live; to redeploy, re-run the newest run, never an older one. There is no separate deploy script
