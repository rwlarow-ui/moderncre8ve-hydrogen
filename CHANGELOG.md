# ModernCre8ve Hydrogen Storefront

## Migration Status: Phase 5 — Launch Complete

---

## Unreleased

### Rollout register: the Dec 16 activation is recorded
- **Docs only.** `docs/catalog-rollout-2026-11/register.json` now records the 25 register entries the owner set Active on 2026-12-16 (1 Wave 2, 14 Wave 3, 9 Wave 4, 1 consolidation) as seven owner-directed batches dated that day, each with its observed prices. The 26th product, the Bel-Aire desk, is outside the register.
- Nothing was approved: every entry still reads `held`, prices are unconfirmed, and the batches are not reviewed. `register.csv` was not regenerated, because that needs a new Shopify snapshot.
- Rollout scope on 2026-12-19: 41 Active, 22 Draft, 1 Archived (`CLAUDE.md`, rollout `README.md`).

### Request-only products are on the Hydrogen channel only
- **Shopify change, no code.** On 2026-12-19 the owner took all 32 `request-only` products off the Online Store channel (the 26 activated Dec 16 and the six already live), and the Bel-Aire off Shop, Buy Button, Point of Sale, Pinterest, Facebook & Instagram, TikTok and the JS Buy SDK. They stay on MODERNCRE8VE (Hydrogen).
- Why: while a request-only product was on Online Store, `https://checkout.moderncre8ve.com/cart/<variant>:1` redirected to a live Shop Pay checkout at the listed price, which the site's cart guard never sees. Before the change 16 of 26 tested links did so; after it all 164 variant links return 410, and all 32 product pages still show only "Request this piece".
- The rule is in `CLAUDE.md` → Sales channels. Not covered: a direct Storefront API `cartCreate` with the public token (see the entry below), and Shopify Catalog / AI channel listings, which were not checked.

### Request-only pieces say LimitedAvailability in product JSON-LD
- Product JSON-LD offers for `request-only` products (as of the Dec 3 check: Warwick bed, Haven credenza, Vermonter bench) now carry `availability: https://schema.org/LimitedAvailability` instead of no availability. Search Console flagged the missing field on Dec 1 as a non-critical issue in both Merchant listings and Product snippets. Variants that aren't available for sale still say `OutOfStock`; every other product keeps `InStock` / `OutOfStock` (`app/utils/seo.server.ts`).

### Request this piece: email the owner when a request can't be saved
- When saving a piece request to Shopify fails (for example, no ops Admin API token on the server), the customer was told to email info@ and the request was lost except for a server log line. `/api/piece-request` now also emails the owner the whole submission (name, email, piece, configuration, price, ZIP, notes) and why it failed, replyable to the customer (`notifyFailedPieceRequest` in `app/utils/piece-request.server.js`). It runs off the response path and never changes what the customer sees.
- Same recipient and settings as the normal alert (`PIECE_REQUEST_NOTIFY_EMAIL`, else `TRADE_NOTIFY_EMAIL` or `PO_CC_EMAIL`, plus `RESEND_API_KEY` and `PO_FROM_EMAIL`). Until those are set on Oxygen it sends nothing, as before.

### Ops: a To-dos tab for Rob's checklist
- New owner-only `/ops/todos` tab, second in the nav, showing the `rob-todos` source: the Claude Doc checklist from the December 13 hand-off. A scheduled Claude task republishes it twice a day, so it counts as out of date after one day.
- **Run `scripts/sql/ops-hub-sources.sql` before deploying**: it adds `rob-todos` to the database's source allowlist. A new test checks every source ID is in that file.

### Request form status catches a stored token that expired and can't refresh
- `/ops/status` → Request this piece form → **Shopify token for saving requests** went green as soon as a stored ops token row existed. A token seeded before `OPS_SHOPIFY_CLIENT_ID` / `OPS_SHOPIFY_CLIENT_SECRET` reached Oxygen works for its one hour, then every request fails while that row stayed green. It now mirrors `getOpsAdminToken` (`opsTokenServes` in `app/utils/ops-status.js`): red, with its own next step, once the stored access token has expired and can't be refreshed (no client credentials, or Shopify rejected the refresh token) and there's no static token.
- `scripts/get-admin-token.mjs --ops <client_id>` asks for the client secret with hidden input when it's left off the command line, so it stays out of shell history. Docs (`docs/ops-hub-setup.md` step 3, CLAUDE.md, AGENTS.md) use that form and say to set the client credentials on Oxygen before seeding; the script's closing message says the same.

### Ops documents: three stale connector documents retired
- `app/utils/ops-sources.server.js`: **Product Catalog Cleanup** (replaced by Catalog to-dos), **Rob's Daily Dashboard** and **Rob's Daybook** (the Daily tab shows both live, and their 1-day freshness made any published copy stale daily) are now `historical`, so `/ops/status` → Claude connector and documents no longer counts them as out of date. None was ever published, so there was nothing to withdraw. The December content calendar stays a draft until it is republished.

### Care-tick fails loudly when the ops token can't be kept alive
- `/ops/jobs/care-tick` now answers **503** (and the hourly Action goes red) when a seeded expiring ops token couldn't be kept alive: refresh rejected, no usable stored token, or the Ops database unreachable. Before, it fell back to the static token and returned 200. The care run still happens and its counts are still in the body, now with `opsTokenOk` / `opsTokenProblem` (`opsTokenKeepAlive` in `app/utils/ops-admin-token.server.js`, ADR-0011).

### Expiring Admin API token for the ops app (ADR-0011)
- **Every ops reader now gets its Shopify token from `app/utils/ops-admin-token.server.js`**: the public forms (trade, contact, Request this piece; still never the full-scope token), the ops dashboard and everything on its `adminGraphql` (care automation, pipeline, live panels, `/ops/status`), the PO fallback, the ops-dashboard MCP server and `scripts/verify-ops-token.mjs`.
- It uses a Shopify **expiring** offline token (1-hour access + rotating 90-day refresh), stored encrypted (A256GCM, `OPS_CONNECTION_ENCRYPTION_KEY`) in a new `ops_admin_tokens` row (`scripts/sql/ops-admin-token.sql`). It refreshes 5 minutes before expiry and once on a 401. Refreshes are serialised by a database lease keyed on the refresh token's hash plus a conditional save. With no stored token it uses the static `OPS_ADMIN_API_TOKEN`, so deploying alone changes nothing. Refreshing needs `OPS_SHOPIFY_CLIENT_ID` / `OPS_SHOPIFY_CLIENT_SECRET` on Oxygen.
- `scripts/get-admin-token.mjs --ops` now sends `expiring=1` and seeds the stored row (`--ops --static` keeps the old non-expiring path for rollback). The full-scope path is unchanged.
- `/ops/status` → Request this piece form has an **Ops token source** row (stored and refreshing with its next expiry, or static env), and Rob's to-dos have "Move the ops Shopify token to expiring tokens". The hourly care-tick also refreshes the token when due.
- `getPoAdminConfig()` is now async.
- `get-admin-token.mjs --ops` asks for the Ops database settings on stdin (hidden input) and never writes them to disk. The hourly care-tick (`OPS_JOB_SECRET`) is a prerequisite for switching on. `/ops/status` shows the last refresh and turns red after 24 hours without one or when the refresh token has under 14 days left.
- Switch-on order: `docs/ops-hub-setup.md` → Expiring ops Admin token. Tests: `tests/ops-hub-admin-token.test.mjs` (in `npm run test:ops-hub`).

### Request-only pieces can no longer be bought by a direct cart request
- **The server now refuses to put a `request-only` product in the cart** (currently the Warwick bed, Haven credenza and Vermonter bench). Before, the product page hid Add to Cart, but a direct POST to `/cart` (CartForm `LinesAdd`), `/cart/add/<variantId>` or a `/cart/<variant>:<qty>` permalink still added them and checkout worked.
- Every route that adds lines or changes a line's merchandise (`/cart` `LinesAdd` / `LinesUpdate`, `/cart/add/$variantId`, the `/cart/$lines` permalink) first looks up each merchandise ID's product tags in one uncached Storefront API `nodes(ids)` query (`app/utils/request-only-cart.server.ts`). If any line is request-only, **the whole request is refused** with status 422 and the cart's usual `{ cart, userErrors, errors }` shape, message "This piece is available by request only. Please use the Request this piece form." No partial add, so a mixed request never half-succeeds silently. If the lookup fails the request is refused with 503 (fail closed). Quantity-only updates and removals are not checked.
- **Product JSON-LD** for request-only products omits `availability` on its offers instead of claiming `InStock` (`app/utils/seo.server.ts`).
- Not covered: the Storefront API itself (and the `/api/<version>/graphql.json` proxy that forwards to it) still accepts `cartCreate` / `cartLinesAdd` with the public token. Blocking that needs a Shopify-side control (e.g. a cart/checkout validation function or taking the pieces off the sales channel).
- Tests: `npm run test:request-only-cart` (`tests/request-only-cart.test.mjs`).

### Friendly 404 for held product URLs
- **`/products/<handle>` (and locale-prefixed) for a piece on hold in the catalog rollout now shows "This piece is being refreshed"** instead of the generic "We've lost this product". It names the piece, says it is handcrafted to order and back soon, links to its collection and shows up to four live pieces from that collection (best sellers if none). The status stays **404**, with `<meta name="robots" content="noindex">` and `X-Robots-Tag: noindex`. Unknown handles keep the normal 404 (`app/components/product/held-product-notice.tsx`, product route `ErrorBoundary`).
- Held handles come from `app/data/held-products.js`, generated from `docs/catalog-rollout-2026-11/register.json` by `node scripts/build-held-products.mjs` (handle → name and collection only; the register itself never ships). Re-run it after changing a disposition; `npm run test:held-products` fails while it is stale.

### Logistics email automation (ADR-0010)
- **CARE-01 and CARE-02 can now be sent by the Ops Hub** from Haven's Gmail as care@, with the approved copy, the signature once and the blank logistics PDF. CARE-01 goes the next business day after an order; CARE-02 weekly while the form is outstanding. Recording a receipt cancels queued reminders in the same transaction.
- **Off after deployment.** Modes off / test / live, a global pause, separate live switches per template, per-order pause / exclude / enrol, and a test mode limited to approved test orders and allowlisted recipients. Turning CARE-01 live starts intake from that moment; existing orders are never enrolled automatically.
- **No duplicates or blind resends.** One queued row per email with a unique key, a re-check just before Gmail, and timeouts reconciled from Gmail Sent by a fixed Message-ID. History records Gmail IDs and links, template, signature and PDF versions.
- New `/ops/communications/automation` page, an **Automated emails** card on each order's Communications page, `POST /ops/jobs/care-tick` (bearer `OPS_JOB_SECRET`) and the hourly `.github/workflows/care-tick.yml`. Reply sync is not built.
- **Setup:** run `scripts/sql/ops-hub-care-automation.sql` before deploying, then follow `docs/ops-care-automation.md`. Tests: `tests/ops-hub-care.test.mjs` (in `npm run test:ops-hub`).

### Sales pipeline in the Ops Hub (ADR-0009, phases 1 and 2)
- **New `/ops/pipeline` tab** replacing Asana as the CRM. A board shows every deal with its stage, estimated value, next step, last contact and tasks, plus a count and value per open stage. Filters: Needs my attention, All open, Next step overdue or missing, Reply needed, Won, Lost, On hold, All.
- **Each deal has its own page** with stage moves (Lost needs a reason), details and next-step edits, tasks (one open per type, resolution note to close), a "record what happened" form and a dated timeline with Gmail or Drive links.
- **Contacts stay in Shopify.** "Add a deal" uses the existing customer with that email, or creates one tagged `pipeline-lead` with no marketing consent. Names and emails are read live, never copied.
- **Website forms feed the pipeline (phase 2).** After the contact, piece-request or trade form saves the customer, the submission is added to their open deal or opens a new one, with one "Reply needed" task. The owner email links to the deal. This runs off the response path, so a missing or failing Ops database never affects the form. Contact messages about an existing order are skipped.
- **Setup:** run `scripts/sql/ops-hub-pipeline.sql` in the Ops Supabase project before deploying. See `docs/ops-pipeline.md`. Nothing in the pipeline emails anyone. Tests: `tests/ops-hub-pipeline.test.mjs` (in `npm run test:ops-hub`).

### Contact form on /pages/contact
- **The contact page now has a "Send Us a Message" form** under the hero (`app/sections/contact-form/`, section type `contact-form`): first and last name, email, optional phone, a topic menu and a message, with visible labels. The Cloudflare Turnstile challenge is always shown and the Send button stays disabled until it passes (when `PUBLIC_TURNSTILE_SITE_KEY` is set).
- **`/api/contact`** works like the trade and piece-request forms: honeypot, server-side Turnstile check, then a Shopify customer tagged `contact-inquiry` with the message appended to the customer note (ops token only), plus a best-effort plain-text owner email via Resend to `CONTACT_NOTIFY_EMAIL`, falling back to `TRADE_NOTIFY_EMAIL` and then `PO_CC_EMAIL`. Tests: `npm run test:contact`.
- `TurnstileWidget` now keeps its callbacks in a ref, so a parent re-render (storing the token) no longer removes and re-runs a completed challenge. This also applies to the trade form and newsletter popup.

### Seymour chair is Amish-made
- The owner confirmed on 2026-11-12 that the Seymour dining chair is Amish-made, so its page and structured data now treat it as Ohio-built furniture: `productClass()` no longer forces it to "imported", it emits `countryOfOrigin: US`, and the rollout audit no longer flags its Amish wording as an origin conflict. Its Shopify copy (Amish-made) was already right and is unchanged.

### Ops Hub identities, Claude publisher and workspace tabs
- Prepared Google individual logins for Rob and Haven, revocable sessions, private Rob-only Google panels, and a staged shared-password cutover. Provider configuration and real-account acceptance are still required.
- Added an OAuth/PKCE remote MCP context publisher with the official Web Standards transport, private versioned Postgres storage, optimistic updates, withdrawal and grant revocation. Publishing requires the explicit Claude publish-to-hub step.
- Added Daily, Catalog, Marketing, Sales, Tech and Brand tabs, dated source context and independently tracked actions with owners, deadlines and completion evidence. Daily/Catalog have Shopify readers; private Google and GitHub integrations await setup. SEO pipeline ingestion remains separate.
- Added `npm run test:ops-hub`, database/permissions and MCP client integration tests, and `docs/ops-hub-setup.md`. No provider accounts were provisioned or existing production credentials changed.

### Lareaux's Furniture Cure All (successor to Lareaux's Furniture Wax)
- **Renamed in Shopify (2026-11-10)** to "Lareaux's Furniture Cure All", Small Batch Secret Recipe No. 09, matching the new tin label. The handle stays `lareauxs-furniture-wax`, so the URL, reviews, rollout register and code keys don't change. Still Draft; 8 oz only, price unchanged at $24.97.
- **New formula on the page:** beeswax, carnauba, mineral oil, flaxseed oil, walnut oil, d-limonene and orange oil, with a tree-nut (walnut) notice and an oily-rag self-ignition warning. Removed the "food safe", "organic", cutting-board, 50–75 sq ft and every-3–6-months claims, and the competitor comparisons. Shopify description, SEO fields and the `custom.*` / `descriptor.short_description` metafields were updated directly; the option value "8 0z" is now "8 oz".
- **Photos:** three new photos of the tin on a white oak table replace the old jar photos and the cutout (detached from the product, kept in Files) and carry descriptive alt text.
- **Code:** `wood-care.ts` SEO title ("Lareaux's Furniture Cure All Paste Wax, 8 oz"), meta and FAQ (new "What's in it?" and rag-disposal questions); the care and FAQ pages, `llms.txt` facts and the metafield/SEO seed scripts use the new name, and the care pages now say 10 minutes, as the product copy does.

### "Request this piece" for request-only products
- **A product tagged `request-only` in Shopify shows a "Request this piece" button instead of quantity, Add to Cart and Shop Pay** (`app/components/product/piece-request.tsx`, `isRequestOnly` in `app/utils/product-class.ts`). The button opens a short form (name, email, optional phone, delivery ZIP, notes) that sends the selected size/configuration and its listed price. The mobile sticky bar shows the same button and scrolls back to the form, and product cards hide Quick Shop for these products, so the piece can't be added to the cart from a collection page. First used on the Warwick bed.
- **`/api/piece-request`** works like the trade form: honeypot, Turnstile, then a Shopify customer tagged `piece-request` with the request appended to the customer note (ops token only), plus a best-effort plain-text owner email via Resend to `PIECE_REQUEST_NOTIFY_EMAIL`, falling back to `TRADE_NOTIFY_EMAIL` and then `PO_CC_EMAIL`. Nothing is charged or reserved.
- The customer upsert and Resend email in `trade-application.server.js` are now shared helpers (`upsertTaggedCustomer`, `sendOwnerEmail`); trade behaviour is unchanged. Tests: `npm run test:piece-request` (new), `npm run test:trade`.

### Bed pricing from Barkman's 2026 list (ADR-0007)
- **Bosco and Warwick repriced in Shopify (2026-11-09)** with the dining-table formula (33% margin, 5% SAC, 3% card fee, delivery at 25% of wholesale with a $500 minimum, rounded up to $25). Costs are the median of Barkman's 2026 bed designs per size and wood, because production moved to Barkman. Twin is priced as Full, Cali King as King, and the Warwick's drawer versions from Barkman's side-rail storage unit, until Barkman quotes them. Both beds are still Draft. Shopify only; no code changes.
- **Catalog rollout:** the Vista oval extendable table (`scandinavian-dining-table-extendable-dining-table`) was released 2026-11-09 (Unlisted to Active) at the owner's request, ahead of the recorded approvals. Recorded as batch `2026-11-09-vista` in `docs/catalog-rollout-2026-11/register.json`, with partial verification.

### Wax product page: how-to, FAQ, SEO and structured data
- **New sections on wood-care products** (`app/utils/wood-care.ts`, inserted by `adaptProductPage`): a three-step "How to Use" (apply with the grain, wait 10 minutes, buff) and a five-question "Furniture Wax FAQ". All the copy restates the product's own Shopify description and shipping metafield. Furniture pages are unchanged. The steps section now sizes its desktop grid to the number of steps (3 here, 4 on furniture).
- **SEO:** title "Lareaux's Furniture Wax for Solid Wood, 8 oz | ModernCre8ve" (59 characters) and a 133-character meta. These take precedence over the Shopify SEO fields, whose description was 166 characters and ended "Buy now!".
- **Structured data:** a `FAQPage` with the same questions and answers as the visible FAQ is added, and `countryOfOrigin: US` stays. No `Offer.shippingDetails` yet: Google requires a shipping rate and destination there, and neither is confirmed for the wax.
- Tests: `npm run test:wood-care` (new).

### Trust content check (postmortem 2026-11-03)
- New `npm run check:trust` (`scripts/check-trust-content.mjs`), run in CI via `npm run test:trust`. Offline, with no `.env`. It fails on: a section input that attributes content to a person (`author`, `customerName`, …) with a non-empty `defaultValue`; a section `presets` block that sets one (except "Verified Etsy buyer", which is used only with real Etsy reviews); a known sample name attributed in a page composition; and a composition item whose `type` no registered component declares (the cause of the empty "What Our Customers Say" heading).
- Removed the remaining invented attribution defaults: testimonials (a sample quote by "Sarah M."), review-quotes (default quote and author), and videos (the theme's demo author "Alexia Jacquot" and the date "August 30, 2023"). Every live composition sets its own quotes and authors, so no page changes. A testimonial with no review text renders nothing (no lone stars or quote mark), and video captions no longer print a dangling "—".
- Postmortem: `docs/postmortems/2026-11-03-placeholder-customer-names.md`.

### Custom orders can't be cancelled or charged back once placed
- Matches the refund policy updated in Shopify Admin on 2026-10-31. FAQ "Can I change or cancel my order?" and the Order Policies "Chargebacks & Disputes" and "Order Cancellations" entries now say custom orders (every built-to-order furniture piece; wax and in-stock items excluded) can't be cancelled once placed; modifications before production are at our discretion; and on a dispute or chargeback the seller chooses return or refund.

### Footer: Help links and one newsletter form (design fix 2, `docs/homepage-design-fixes-2026-10.md`)
- **Footer menu rebuilt (Shopify Admin, 2026-10-31).** The `footer` menu was a "[DRAFT]" menu with only Blog + Legal. It now has four columns: **Shop** (All Furniture, Dining, Living, Bedroom, Custom Orders), **Help** (Shipping & Lead Times, Ordering & Guarantee, Assembly & Care, FAQ, Contact), **Company** (About Us, Our Materials, Reviews, Trade, Blog) and **Legal** (Privacy Policy, Terms of Service, both under `/policies/*`). The items link to collection, page, blog and policy resources rather than typed URLs, so a handle change won't break them.
- **Footer links are in the server-rendered HTML.** `FooterMenu` started with every accordion closed and opened them in a client-side effect. Radix unmounts closed panels, so the links were missing from the HTML, invisible to crawlers, and desktop showed empty column headings until hydration. The accordions now start open; the effect still collapses them on mobile.
- **One signup form per page.** The homepage's "Design Notes" newsletter section is removed, so it no longer sits directly above the footer's form. The footer form's theme defaults now use the homepage copy: "Design Notes", "New designs, material deep-dives, and studio updates — no spam, just substance.", "Enter your email", "Subscribe".

### Warranty copy matches the Barkman 1-year warranty
- Our builder's dealer terms cover defects in materials and workmanship for **one year from delivery** (repair or replace; claims need photos; misuse, overloading and improper handling, storage or installation are excluded). The site promised three different things: a "Lifetime Structural Warranty" on product pages, a two-year guarantee in the FAQ and order policies, and a "30-Day Satisfaction Guarantee" offering "a full refund — your choice", which also contradicted the no-returns policy for made-to-order pieces.
- Product guarantee section (`default-product.ts`, `quality-guarantee` presets): "1-Year Warranty", and "Inspect on Delivery" (note damage with the delivery team, or email photos within 72 hours) replaces the 30-day refund promise.
- FAQ, order policies accordion, accordion-group default, and the FAQ JSON-LD in `seo.server.ts` say one year; the JSON-LD's 48-hour window is now 72 hours and applies to delivery damage only, matching the order policies.
- `scripts/product-metafields-data.ts` `product_guarantee_text` matches the value now set on products in Shopify.

### Dining table listings and FoxKit cleanup (Shopify Admin, 2026-10-28/29)
- **New dining table listing framework** (`docs/adr/0004-dining-table-listing-framework.md`). Target options for every dining table: Size 64/72/84" with seats in the label, four natural woods, and 0–3 × 18" leaves. Prices come from the pricing sheet at 33% margin plus a 3% card fee. Rolled out to Bossa Nova, Santa Monica and Payne (Active) and Vista (Unlisted for review, rebuilt 2026-10-29 from 42"-wide 54–72" tables with 12" leaves).
- **Copy and SEO rewritten** on those listings: descriptions without an H1, new titles and SEO titles/meta descriptions, matching feature badges and materials panel, and image alt text.
- **FoxKit removed:** 67 leftover product metafields deleted (`foxkit-discount`, `foxkit.preorder`, `foxecom-bs-kit`). The app was already uninstalled and no storefront code read them.

### Product details are indexable; dining-table finish copy (#134)
- `product-details.tsx` force-mounts the PDP accordion panels, so the Description and Specifications text is in the server-rendered HTML. Closed panels are `hidden`; before, they were unmounted.
- New `useProductFinishCopy` hook: products whose type is "Dining Tables" read "catalyzed lacquer and Rev Oil"; other furniture keeps "catalyzed lacquer or hand-rubbed oil".

### Browser extensions no longer crash the page (#135)
- `entry.client.tsx` guards `removeChild` / `insertBefore` against nodes that extensions (Dashlane) have moved, instead of letting the root error boundary show "Something's wrong here."

### Product pages say only what is true for the product (SEO audit 2026-10-27)
- **Wax and imported products no longer show furniture promises.** New `productClass()` (`app/utils/product-class.ts`) sorts products into `furniture`, `housewares` (wax / "Wood Care") and `imported` (vendor Piper + Fox). `adaptProductPage()` (`app/page-builder/adapt-product-page.ts`) drops the furniture-only sections (lifetime warranty + white glove, "Handcrafted in Ohio / Made in the USA", hardwood specs + 12–16 week delivery accordion, Amish build process) for non-furniture products. Wax shows "Ships within 3–5 business days"; imported products show no lead-time line. Furniture pages are unchanged. `PRODUCT_QUERY` now selects `productType`.
- **Product JSON-LD:** `countryOfOrigin: US` is no longer emitted for import-vendor products (Piper + Fox), in addition to the existing Seymour exception.
- **Placeholder social proof removed:** the "In Your Home" customer gallery (the same four names and captions on every product, wax included, with no photos) and the "What Our Customers Say" heading (its review index never rendered) are out of the product template. The gallery's editor presets no longer seed sample names.
- **Bed frames:** `PRIORITY_COLLECTION_HANDLES` used `modern-bed-frames`; the real handle is `handmade-modern-bed-frames`.
- **`/llms.txt`:** wax is listed under wood care instead of "lead time", origin notes that some seating is imported, and a Contact section (phone, email, address, hours) is added.
- Tests: `npm run test:product-class` (new), `npm run test:relations` (extended).

### Hydrogen 2026.4 upgrade and typed route args
- `@shopify/hydrogen` 2025.5.0 → **2026.4.8** (via 2025.5.1), `react-router` 7.16.0, React 19.2; `remix-oxygen`, `mini-oxygen` and `workers-types` aligned to Hydrogen 2026.4 (#118).
- Loaders and actions now take `Route.LoaderArgs` / `Route.ActionArgs` from the generated React Router route types instead of hand-written arg types (`2da3cba`). CI runs `react-router typegen` before typecheck (`714946b`). Fresh clones and worktrees need `npx react-router typegen` before `tsc`.
- Typecheck and build pass on the merged result of the migration and the upgrade (re-run `npm run healthcheck` after any further dependency bump).

### Accessibility pass (#117)
- Homepage hero slides passed `backgroundColor` instead of `buttonBackgroundColor`, leaving the CTAs transparent with dark text over dark photos; they are now filled.
- Header icon buttons (menu, search, account, cart) are 44×44 touch targets, including the mobile menu `Dialog.Trigger`, so the forwarded class no longer shrinks it.
- Review-quotes caption contrast raised; default body font size 14px → 16px.

### Tooling
- Added the `run-my-hydrogen-storefront` skill (`.claude/skills/`) with a Playwright driver for running and screenshotting the storefront (#116).

### 90-day plan: code items (`docs/90-day-plan-2026-10.md`)
- **Footer:** the newsletter form, address block and `FooterMenu` were each rendered twice and toggled with `hidden`/`md:`/`lg:` classes. Each now renders once and the grid reorders per breakpoint (tablet puts the menu under the address and newsletter row). `HoneypotField` uses `useId()` (the field `name` stays `website`, the API routes read it), and the payment-icon SVG gradient ids are prefixed per icon, so the homepage no longer has duplicate `id="website"` or `linearGradient-1`. The newsletter error/message line no longer swallows the error when only a message is set.
- **Swiper:** `loop` is off when there are too few slides (featured products mobile grid: 3 or fewer products; testimonials: one slide), which silences "not enough slides for loop mode".
- **`/llms.txt`, `/llms-full.txt`:** plain-text store summary, collections, and (full) product list with from-prices for AI shopping agents (`app/utils/llms.server.ts`).
- **Product JSON-LD:** adds `countryOfOrigin` (US; not emitted for the Seymour chair) and `isRelatedTo` between dining tables and chairs (`app/utils/product-relations.ts`, `npm run test:relations`). Dimensions are not emitted: no dimension data exists in Shopify yet.
- Not done here: the "Complete the Dining Room" configurator and Piper & Fox pages (the products do not exist in Shopify yet).

### Trade intake form (`/pages/trade`)
- New `trade-form` section posts to `/api/trade` (honeypot + Turnstile like the newsletter). The route tags the applicant `trade-applicant` through the Admin API: it creates the customer, or tags an existing one and appends the application to their note (`app/utils/trade-application.server.js`, `npm run test:trade`).
- Uses **only `OPS_ADMIN_API_TOKEN`** (scopes `read_customers, write_customers` are enough); it never falls back to `SHOPIFY_ADMIN_API_TOKEN`. **Requires `OPS_ADMIN_API_TOKEN` to be set as an Oxygen secret** or submissions return an error asking the visitor to email info@moderncre8ve.com. Admin queries are not tagged `#graphql` so codegen does not validate them against the Storefront schema.

### Docs: typecheck is clean
- `CLAUDE.md`: replaced the stale "Known failing check" line. `npm run typecheck` passes since `fa826f6`; added the `npx react-router typegen` tip for fresh worktrees.

---

## 1.5.0 — 2026-10-18

### Docs: correct the live GA4 measurement ID
- `CLAUDE.md` / `AGENTS.md` said `G-08LS6GEXG3` was the live ID and called `G-G4Q4Z6MM4B` "superseded". That is backwards. On 2026-10-08 the live site was still loading the Weaverse demo ID `G-R1KFYYKE48`; Oxygen `PUBLIC_GOOGLE_GTM_ID` was set to **`G-G4Q4Z6MM4B`**, the only data stream of reporting property `251836602`, and the live HTML was confirmed loading it on 2026-10-13. `G-08LS6GEXG3` is a connected site tag ("g4 new") on that stream, not the storefront's ID.
- Both docs now state the live ID and warn against reverting Oxygen to `G-08LS6GEXG3`; `conversion-playbook.md` no longer cites the demo ID as the input. The older "GA4 ID" bullet under *Docs reconciliation* below was the origin of the mistake. No code change.
- Local `.env` (gitignored) still has `PUBLIC_GOOGLE_GTM_ID=G-08LS6GEXG3` and should be updated by hand to match Oxygen.

### Checkout domain: `checkout.moderncre8ve.com` is the Online Store primary (#62, #58)
- Liquid Online Store redirect (#62): the official Hydrogen Redirect theme is published, so `moderncre8ve.myshopify.com` no longer serves a second crawlable copy of the catalogue (client-side redirect to `moderncre8ve.com`, `noindex`, canonical to the storefront), and `checkout.moderncre8ve.com` is the Online Store's Primary domain. Both done in Shopify Admin / GoDaddy; verified 2026-10-09.
- Oxygen `PUBLIC_CHECKOUT_DOMAIN` is set to `checkout.moderncre8ve.com`, which fixes the Customer Privacy API cookie domain (`.moderncre8ve.com` instead of `com`). The Storefront API proxy route (`/api/<version>/graphql.json`) forwards to this host; verified it answers JSON there before the switch.
- `CLAUDE.md` gains a Domains section (three-host topology, never touch the Hydrogen primary, one change at a time); `.env.example` explains the variable. No application code change.
- #58 is not closed by this — it needs the post-deploy consent/GA4 Realtime check and a test order.
### Fix: contact page map blocked by CSP (#67)
- The "Visit Our Showroom" map (`app/sections/map/map.tsx`) iframes `https://maps.google.com/maps?…&output=embed`, but `frameSrc` in `app/utils/csp.ts` did not allow Google, so Chrome showed "This content is blocked." Added `maps.google.com` and `www.google.com` (the embed redirects there) to `frameSrc`.

### SEO: Shopify category metaobjects wired into the storefront
- Audit of all metaobject definitions vs. live products/collections: `docs/metaobjects-seo-audit-2026-10.md`. Only 1 of ~50 active products had category attributes, and the storefront never read them.
- `PRODUCT_QUERY` fetches the product category and 24 `shopify.*` category metafields (metaobject `label`s). New `app/utils/product-specs.ts`.
- PDP: **Specifications** accordion (server-rendered), `showSpecifications` toggle on the Main product section.
- Product JSON-LD: adds `category`, `material`, `color`, `size`, `additionalProperty`.
- `npm run sync:attributes` (`scripts/sync-product-attributes.mjs` + reviewed `scripts/product-attributes.plan.mjs`): dry-run-by-default sync of metaobject entries, product categories and category metafields for live products. Uses the category-specific keys Shopify enforces (`tabletop-*`/`leg-*` for tables, `frame-*`/`top-*` for case goods, `furniture-fixture-material`/`color-pattern` for beds, dressers, benches).
- **Applied to the store on 2026-10-08** through the Shopify connector: 9 definitions enabled, 25 metaobject entries upserted, 23 product categories fixed (`dining` collection 34 → 38 products), and ~140 category metafields set on 41 live products.
- `npm run test:specs` — parser / JSON-LD tests and query-plan drift guards.

### Fix: desktop logo overflowed the header
- The header logo (`public/logo.png`, 3004×3600 — tall, near-square) rendered ~180px tall at the 150px theme width on desktop and spilled over the announcement bar. `app/components/logo.tsx` gave the link `lg:h-fit`, so nothing capped its height above the `lg` breakpoint; mobile was fine because the link is `h-full`. Removed `lg:h-fit` so the logo is held to the nav height at every width.
- The "Logo width" theme setting now sets the logo box width, but the rendered logo is limited by the header height, so it will look narrower than 150px on desktop. Adjust the header height (`--height-nav`) if it needs to be larger.
- Not visually verified in a browser at time of writing — check the Oxygen preview.

### Investigated: "Something's wrong here" on the homepage was a browser extension
- A report of the homepage flashing to the generic error screen (`app/components/root/generic-error.tsx`) after load could not be reproduced in a clean Chrome session and **did not occur in an incognito window**, so it is caused by an extension in the reporter's normal profile (extensions that rewrite the DOM before hydration are a common trigger). No site code change. The error is intermittent in clean sessions too (seen once in ~5 loads), so watch for it recurring.
- The Gemini DevTools scan that accompanied the report (duplicate `website` input ID in the newsletter form, duplicate `linearGradient-1` SVG ID, 1px `<html>` overflow) is a11y/layout nits and unrelated to the error screen; none were changed.
- Console warnings seen on every load, still open: `Error in SEO input: description should not be longer than 155 characters` (a page's meta description is too long) and a Swiper "not enough slides for loop mode" warning from the cart drawer.

### Known: `npm run typecheck` fails on `main`
- 2 errors in `app/sections/single-product/index.tsx` (lines 245, 250): a Customer Account API `MoneyV2` is passed where the Storefront API `MoneyV2` is expected (`CurrencyCode` differs by `"USDC"`). Pre-existing since the Weaverse removal (`c920015`); `npm run build` passes.

### Fix: collection pages 404 because collections were not published to the Hydrogen channel
- Most `/collections/<handle>` pages returned 404 (or 301 to `/collections/all`, also 404) on the live site. The Admin API listed 25 collections, but the **Storefront API returned none**: the collections were not published to the **MODERNCRE8VE** sales channel the storefront reads from. Tracked in #60.
- Publishing a collection to that channel in Shopify Admin fixes its page (verified 2026-10-08: `all` went 404 → 200; `all-products`, `scandinavian-design-furniture` and `japandi-scandi-mid-century-modern-furniture` followed after Hydrogen's cached "not found" expired). **No code change was needed** — this is a Shopify Admin configuration fix.
- Added `npm run check:collections` (`scripts/check-collections.mjs`): compares Admin collections against the Storefront API and exits 1 if any are unpublished. Flags: `--ignore=handle,handle` to skip intentionally hidden collections, `--live=https://moderncre8ve.com` to also print each page's HTTP status.
- Published the remaining 19 collections to MODERNCRE8VE via the Admin API (`publishablePublish`) on 2026-10-08. `npm run check:collections -- --ignore=piper-fox,piper-fox-co --live=https://moderncre8ve.com` now reports **23/23 visible, all pages 200**. `piper-fox` and `piper-fox-co` (all-draft products) were deliberately left unpublished.
- The Shopify URL redirects that send legacy handles to `/collections/all` only apply to paths that 404, and `/collections/all` now resolves, so they are a harmless fallback and were left in place.

### Developer Tooling & Docs
- Removed the dead **Ahrefs MCP server** from `.mcp.json` (connection retired). Ahrefs is now informational only — the `AhrefsBot`/`AhrefsSiteAudit` crawl directives in `app/routes/[robots.txt].tsx` and the March-2026 keyword-data comment in `app/utils/collection-seo-descriptions.ts` are unaffected (neither uses the MCP).
- Repointed the **Shopify Storefront MCP** from a hardcoded `/Users/rwlarow/…` absolute path (nonexistent on other machines) to `npx -y @wolfielabs/shopify-storefront-mcp-server` so it resolves anywhere.
- Updated `CLAUDE.md` / `AGENTS.md` MCP server lists and added an "Ahrefs (informational)" note.
- Removed the **Shopify Storefront**, **Shopify Dev** and **Figma** MCP servers from `.mcp.json` (`8b88077`), leaving Weaverse and ops-dashboard. This supersedes the `npx` repoint noted above — the Shopify server is gone, not relocated; the claude.ai Shopify connector covers Admin API access.

### Fix: both remaining MCP servers were failing to connect
- **Weaverse** — `https://docs.weaverse.io/mcp` 301-redirects to `https://weaverse.io/docs/mcp`, and the MCP client does not follow redirects on POST, so every handshake came back `405 Method not allowed`. `.mcp.json` now points at the final URL.
- **ops-dashboard** — `scripts/ops-dashboard-mcp.mjs` framed messages LSP-style with a `Content-Length` header, but MCP stdio transport is newline-delimited JSON. The handshake never completed and the client timed out after 30s. The server now reads and writes one JSON object per line.
- **ops-dashboard** — `.env` is resolved relative to the script instead of `process.cwd()`, and `.mcp.json` uses a repo-relative path, so the server no longer depends on a hardcoded `/Users/dev/…` absolute path (the same portability class of bug fixed for the Shopify server in #43).
- **ops-dashboard** — removed the redundant `env` block from `.mcp.json`. `${PUBLIC_STORE_DOMAIN}` / `${SHOPIFY_ADMIN_API_TOKEN}` are expanded from the **shell** environment, not from `.env`, so on a normal shell they resolved to nothing and every session logged `Missing environment variables: PUBLIC_STORE_DOMAIN, SHOPIFY_ADMIN_API_TOKEN`. The server already self-loads `.env` via its own `loadDotEnv()`, so the block was never needed.
- **ops-dashboard** — the local `.env` defined `SHOPIFY_ADMIN_API_TOKEN` **twice** with two different values. `loadDotEnv()` is first-wins (`if (!process.env[key])`), so the server was picking up the earlier entry — a 32-char hex string that is an app API secret key, not an access token, and which the Admin API rejects with **401**. The real `shpat_…` token was the shadowed second entry (verified **200** against `/admin/api/2025-07/shop.json`). The duplicate is removed locally; `.env` is gitignored, so this is a machine-local fix with no tracked diff. Handshake success was masking it — the server connected fine and only failed on actual Admin API calls.

### Docs reconciliation
- **Launch status** — `CLAUDE.md` / `AGENTS.md` claimed "Phase 5 pending". `moderncre8ve.com` has in fact been serving the Hydrogen storefront on Oxygen (verified: `powered-by: Shopify, Oxygen, Hydrogen`). Both files now say Phases 1–5 complete. Issues **#3** and **#14** are stale and can be closed.
- **Version drift** — `package.json` said `1.0.1`, the docs said `1.3.8`, the CHANGELOG said `1.4.2`. `package.json` is now `1.4.2` and is named as the single source of truth.
- **GA4 ID** — docs listed `G-R1KFYYKE48` as a "GTM ID" plus a separate measurement ID `G-G4Q4Z6MM4B`; the actual `PUBLIC_GOOGLE_GTM_ID` is `G-08LS6GEXG3` (a GA4 measurement ID — there is no GTM container). Both superseded IDs are now marked as such.
- **SEO Truth Layer** — docs described a "weekly pipeline, merged into this repo". It runs **daily at 14:00 UTC from the separate `moderncre8ve-seo-truth-layer` repo**; GitHub never executes `seo-truth-layer/.github/workflows/seo-pipeline.yml` from here, because only root `.github/workflows/` runs.
- **MCP server list** in both files corrected to the two servers that actually remain.

### Housekeeping
- `seo-truth-layer/.DS_Store` was tracked despite matching `.gitignore` — untracked via `git rm --cached`.

_Release note: package.json was still 1.4.2 while this file already listed 1.4.3, so 1.5.0 supersedes both. Includes storefront runtime changes (PDP specifications, contact map CSP fix, logo fix, collection publishing fix) plus ops hub, tooling and docs._

---

## 1.4.3 — 2026-04-22

### Fix: `og:image` missing on product pages
- `app/utils/seo.server.ts` — `product()` now emits the proper `SeoConfig.media` shape so `getSeoMeta` picks up the image. Previously passed `media: selectedVariant?.image` directly, which was silently dropped, causing `getEnhancedSeoMeta` to fall back to the site-wide logo for every product
- Prefers the selected variant image (includes `width`/`height` from `PRODUCT_VARIANT_FRAGMENT`) and falls back to `featuredImage` when no variant image is present
- Unblocks Twitter Card `summary_large_image` rendering across all 26 product pages

### Fix: "Section background" alt-text leak on FAQ and Trade
- `app/components/background-image.tsx` — when a background image prop arrives as an empty/whitespace string (or a structured object with no URL), the component now returns `null` instead of rendering a broken `<img>` whose alt text leaked into the visible layout
- Decorative backgrounds now use empty `alt=""` per WCAG (role="none") instead of the previous hardcoded `"Section background"` literal
- `app/sections/before-and-after/slider.tsx` — same hardcoded alt replaced with semantic `"Before image"` / `"After image"` labels when the input is a bare URL string
- Fixes visible alt-text leaks on `/pages/faq` and `/pages/trade` where `weaverse-pages/*.json` reference hero paths that do not exist in `public/`

### Fix: Broken `<img src="">` in blog post content
- `app/sections/blog-post.tsx` — strips `<img>` tags with empty/missing `src` from Shopify `contentHtml` before rendering via `dangerouslySetInnerHTML`
- Shopify's blog editor occasionally persists `<img src="">` when an image upload is deleted or the rich-text control glitches; those rendered as broken placeholders on `/blogs/*/japandi-bedroom` and likely others

### Not Fixed by This Deploy
These audit findings require Shopify Admin / content work and are tracked separately:
- Hero image assets are absent from `public/` (every `/images/heroes/*.jpg` path referenced in `weaverse-pages/{faq,trade}.json` is a dead link — needs real assets uploaded or paths pointed at Shopify CDN URLs)
- 2 products render blank galleries (needs image re-attach in Shopify Admin)
- 3 slug hygiene issues (requires slug renames with 301 redirects configured)
- Bloggle widget is empty on 6 blog posts (third-party Shopify app — manage in app settings or remove from blog template)
- Homepage React hydration error #418 (needs browser repro to isolate the mismatch)

---

## 1.4.2 — 2026-03-19

### Security Hardening
- Patched critical storefront vulnerabilities across API routes, cart actions, session/cookie handling, and CSP enforcement
- Locked down the Storefront GraphQL proxy with origin checks, header filtering, and version allowlisting
- Added Turnstile + honeypot review protection and capped unsafe query params on search/products endpoints

### SEO & Analytics Quick Wins
- Fixed homepage metadata and rewrote collection meta descriptions for priority collection pages
- Corrected GA4 loading so analytics uses the proper `gtag/js` endpoint
- Enforced single-H1 page structure and added smarter product image alt text generation

### Product Page Conversion & Trust Upgrades
- Added new trust-building Weaverse sections: Quality Guarantee, Craftsmanship Process, and Customer Gallery
- Rebuilt the default product template to include guarantees, highlights, reviews, gallery content, and related products in a stronger conversion order
- Added a Specifications & Details accordion, white glove delivery messaging, Made in the USA highlights, and updated CTA/guarantee copy

### Weaverse / Platform Stability
- Improved collection-card readability with persistent dark overlays and white text
- Fixed Weaverse Studio design-mode sync by restoring fallback behavior when Studio page data is missing
- Restored the Instagram section as a no-op stub so legacy Studio content can load without schema errors
- Updated `@weaverse/hydrogen` to `5.10.0`

### Research & Documentation
- Added customer behavior analysis, SEO findings, competitive brief, market research, and brand voice documentation to support ongoing optimization

---

## 1.4.1 — 2026-03-16

### Fix: Restore Weaverse Studio → Live Publish Flow
- Restored Studio-priority guard in `weaverse-fallback.server.ts` that was removed in commit `6da3daf`
- Pages published in Weaverse Studio now correctly appear on the live site
- Local fallback JSON is only used when Studio has no page configured (as originally intended)

---

## 1.4.0 — 2026-03-05

### Phase 5: Launch — DNS Cutover to moderncre8ve.com
- Assigned `moderncre8ve.com` domain in Shopify Admin
- DNS cutover complete — site live at [moderncre8ve.com](https://moderncre8ve.com/)
- Removed password protection from old site

---

## 1.3.9 — 2026-03-05

### GA4 / GTM Implementation
- Integrated Google Tag Manager (`G-R1KFYYKE48`) via `PUBLIC_GOOGLE_GTM_ID` env var
- GA4 property `251836602` (Measurement ID: `G-G4Q4Z6MM4B`) connected for site-wide analytics
- Google Cloud project: `mindful-quasar-486518-r9`

---

## 1.3.8 — 2026-02-26

### Lead Time Updates — 12–16 Weeks Furniture, 3–5 Days Wax
- Updated lead time from 2–4 weeks to 12–16 weeks across product pages, FAQ, and order policies
- Added wax product exception: ships within 3–5 business days
- Aligned all shipping/lead time messaging site-wide (product notice, FAQ, order policies, shipping policy)

---

## 1.3.7 — 2026-02-26

### Lead Time Notice SSR Fix
- Added destructuring defaults for `showLeadTime` and `leadTimeText` in the main-product section component
- Fixes the lead time notice not rendering when Weaverse Studio data predates the field (Studio data lacks the property, so the prop was `undefined`)
- Lead time notice now renders out-of-the-box without requiring manual Studio configuration

---

## 1.3.6 — 2026-02-25

### Klaviyo Removed — Newsletter Uses Shopify Customer API
- Deleted Klaviyo API route (`app/routes/($locale).api.klaviyo.ts`)
- Switched footer and popup newsletter forms from `/api/klaviyo` to `/api/customer` (Shopify's built-in customer creation with marketing opt-in)
- Updated response handling to match the customer API's `errorMessage` field
- Removed `KLAVIYO_PRIVATE_API_TOKEN` from `env.d.ts` and `.env.example`

---

## 1.3.5 — 2026-02-25

### Lead Time Notice on Product Pages
- Added lead time callout to all product detail pages, positioned between the Add to Cart button and the accordion details
- Default text: "Handcrafted to order. Please allow 2–4 weeks for production and delivery. Custom orders may require additional time."
- Includes links to the Shipping details and FAQ pages
- Configurable via Weaverse Studio: toggle on/off and customize the lead time text
- Updated product fallback JSON to include lead time by default

---

## 1.3.4 — 2026-02-25

### TypeScript Typecheck Fixes
- Removed non-standard `msUserSelect` CSS property from predictive search results
- Removed extra `buttonType` and `panelType` props from `QuickShopTrigger` (not in component interface)
- Fixed `CollectionsByIdsQuery` → `CollectionByIdsQuery` typo in collection list dynamic section
- Updated `GenericError` component to accept `unknown` error type to match Weaverse `errorComponent` contract
- Made `featuredImage` fields (`id`, `width`, `height`) optional to match Storefront API generated types

### Breadcrumbs Structured Data Fix
- Fixed JSON-LD breadcrumb `@id` and `item` URLs to use absolute URLs (prefixed with store domain) instead of relative paths

### Weaverse Page Aliases
- Added short-handle aliases (`custom-orders`, `shipping-policy`) so both the full Shopify handle and short handle resolve to the correct fallback page JSON

---

## 1.3.3 — 2026-02-25

### Mobile Menu Freeze Fix
- Eliminated nested `Dialog.Root` in mobile menu — the submenu was a second Radix Dialog inside the first, creating conflicting focus traps and duplicate scroll locks that froze touch interaction
- Restructured to a single Dialog with internal state (`activeSubMenu`) to swap between main and submenu views
- Switched from spring to tween animation (250ms ease-out) — spring animations block the main thread on mobile
- Changed initial offset from `-100vw` to `-360px` to match actual panel width
- Removed `backdrop-blur-xs` overlay (GPU-heavy on mobile)
- Added `max-w-[85vw]` to prevent overflow on small screens

### Newsletter Form Fix
- Fixed "Something went wrong" text appearing in DOM before any form submission
- Changed from always-rendered invisible div to conditional render — message only appears after actual submit response

---

## 1.3.2 — 2026-02-24

### Homepage — Real Data for Featured Sections
- Wired `best-sellers` collection to the featured products carousel (was showing "Product Title" / "$0" placeholders)
- Added 6 Shopify collection IDs to the collection grid section (Dining Tables, Bedroom, Living, Coffee Tables, Dining Chairs, Scandinavian)

### Placeholder Images Replaced Site-Wide
- Replaced 34 FPO placeholder SVGs with hero photos across 7 page fallback JSONs
- Pages fixed: Homepage, About Us, Contact, Custom Orders, FAQ, Press, Reviews
- Covers image-with-text sections, team columns, testimonial hotspots, and press columns

---

## 1.3.1 — 2026-02-24

### Footer Hardening
- Hardened footer against Weaverse Studio demo values leaking through `useThemeSettings()` (Toronto address, Weaverse copyright, empty bio)
- Store address, email, and copyright now use code-level fallbacks that override Studio demo data
- Bio fallback strips HTML tags to detect empty `<p></p>` content from Studio

### Weaverse Product Fallback Fix
- Reverted product route fallback guard — PRODUCT Weaverse fallback is a template (`local_PRODUCT`) that always loads for every product route, unlike per-handle page fallbacks
- Product 404 behavior restored: `throw new Response("product", { status: 404 })`

### SEO Keyword Targeting
- Added SEO keyword targeting to Weaverse page section text content

---

## 1.3.0 — 2026-02-24

### Hero Images & Homepage Slideshow
- Added 9 optimized hero images (1920x1080 JPEG, 156–375 KB each) to `public/images/heroes/`
- Set `backgroundImage` on hero-image sections across all 10 page JSONs
- Set `backgroundImage` on 3 homepage slideshow slides
- Images resized from 4096x4096 PNG originals

### SEO Redirect Fix
- Pages route now returns 404 when no Shopify page exists and no local Weaverse fallback is present (page ID must start with `local_`)
- Allows Shopify's URL redirect system to handle old paths (e.g. `/pages/contact` → `/pages/contact-us`)
- Fixed fallback map: `PAGE:contact` → `PAGE:contact-us` to match actual Shopify page handle

### Weaverse Fallback & Config Fixes
- Built proper configs with `projectId` and `requestInfo` when Weaverse API returns empty
- Fixed root item type from `"*"` to `"main"` across all 13 page JSONs

### Contact Page & Footer Fixes
- Added `contact-and-inquiry` handle to Weaverse fallback map
- Local JSON now preferred over Studio demo data for all pages
- Overrode footer store info (was showing Toronto demo address)
- Replaced blank Instagram placeholders with static product images
- Updated Instagram content presets to `@moderncre8ve`

### Pre-Launch Documentation
- Added `LAUNCH.md` — domain assignment, DNS cutover steps, full Phase 5 launch checklist
- Added `PRELAUNCH-REPORT.md` — codebase health audit, SEO/structured data verification, redirect analysis

### Housekeeping
- Trimmed `CLAUDE.md` from 275 to 148 lines (~46% reduction)
- Added `app-connector` to `.gitignore`
- Added Shopify CLI integration and synced Oxygen env vars

---

## 1.2.7 — 2026-02-24

### Pre-Launch Documentation
- Added `LAUNCH.md` — domain assignment, DNS cutover steps, full Phase 5 launch checklist, migration status overview
- Added `PRELAUNCH-REPORT.md` — codebase health audit, SEO/structured data verification, redirect analysis, manual spot-check checklist

---

## 1.2.6 — 2026-02-24

### CLAUDE.md Cleanup
- Trimmed from 275 lines to 148 lines (~46% reduction)
- Removed completed Phase 1-4 task logs, Shopify Admin history, and remaining collections tables
- Condensed Admin API, SEO Truth Layer, MCP Servers, and Environment sections
- Merged redundant subsections (Development Commands, Common Tasks, Component Architecture)
- Kept all actionable development guidance: branding, architecture, import rules, Weaverse workflows

---

## 1.2.5 — 2026-02-23

### Shopify CLI Integration & Env Sync
- Installed Shopify CLI 3.91.0 and authenticated via `shopify auth login`
- Project already linked to **Moderncre8ve v2** Hydrogen storefront
- Pulled Oxygen environment variables via `shopify hydrogen env pull`
- New env vars from Oxygen: `PUBLIC_STOREFRONT_ID`, `PRIVATE_STOREFRONT_API_TOKEN`, `PUBLIC_CUSTOMER_ACCOUNT_API_URL`, `SHOP_ID`
- Admin API token now Shopify-managed (`shpss_` prefix) via CLI auth
- Updated scripts: `get-admin-token.mjs` scopes (redirects → navigation), `import-new-redirects.mjs` with .env loader and auth test

---

## 1.2.4 — 2026-02-23

### Pre-Launch SEO Migration Audit & Critical Fixes

**Full audit:** `SEO_MIGRATION_AUDIT.md` — cross-referenced Google-indexed URLs against new Hydrogen routes and redirect CSV.

**Redirect CSV updated** (77 → 88 redirects):
- Added `/pages/custom-kitchen-cabinets-cleveland` → `/pages/custom-furniture-crafted-to-perfection` (was indexed by Google but marked "skip")
- Added `/collections/all` → `/collections/all-products` (handle mismatch)
- Added 4 indexed-but-missing collections: `scandinavian-design-furniture`, `mid-century-modern`, `mid-century-modern-dining-tables`, `modern-dining-chairs` → `/collections/all-products`
- Added `/collections/all/custom` → `/collections/custom-made-furniture`
- Added 2 tagged blog URL redirects (`/tagged/vintagefurniture`, `/tagged/japandi-bedroom`)
- **Fixed 4 blanket blog redirects** — changed article → blog index to article → article (1:1 preserving URL path under new blog handle)

**Structured data enhancements** (`app/utils/seo.server.ts`):
- Added `FurnitureStore` (LocalBusiness) schema — address, phone, email, geo, hours, priceRange
- Added `author` + `publisher` fields to Article schema (Organization: ModernCre8ve)

**AMP subdomain strategy:**
- `amp.moderncre8ve.com` is Shopify auto-generated; will stop serving when DNS cuts over to Hydrogen/Oxygen
- Post-launch: monitor GSC for stale AMP index entries; remove AMP property from GSC if separate

**Remaining for launch:**
- [ ] Re-import updated redirects CSV to Shopify Admin (88 redirects via `urlRedirectCreate`)
- [ ] Final deploy to Oxygen
- [ ] Assign moderncre8ve.com domain in Shopify Admin
- [ ] DNS cutover
- [ ] Post-launch: verify redirects, monitor GSC crawl errors

---

## 1.2.3 — 2026-02-22

### SEO Truth Layer — Pipeline Operational
- Set up [moderncre8ve-seo-truth-layer](https://github.com/rwlarow-ui/moderncre8ve-seo-truth-layer) repo
- Configured Google Cloud service account (`moderncre8ve-829@mindful-quasar-486518-r9.iam.gserviceaccount.com`)
- Granted access to Google Search Console (Full) and GA4 (Viewer)
- GA4 Property ID: `251836602` | Measurement ID: `G-G4Q4Z6MM4B`
- First pipeline run successful:
  - GSC: 5,551 query rows (Feb 13–20)
  - GA4: 111 page rows (Feb 15–22)
  - Merged truth table: 140 pages
  - 57 action items generated (29 low CTR, 24 striking distance, 3 thin content, 1 revenue opportunity)
- Weekly brief auto-generates every Monday at 11:00 UTC

---

## 1.2.2 — 2026-02-22

### Lint Audit (Biome — Suggested Fixes for Dev Analysis)
- Ran `biome check` — **0 errors**, **20 suggestions** across 10 files (14 auto-fixable)
- No changes applied; logged here for future cleanup consideration

**By rule (20 total):**
| Count | Rule | Category | Fixable | Notes |
|-------|------|----------|---------|-------|
| 5 | `useConsistentTypeDefinitions` | style | Yes | `type` → `interface` preference |
| 5 | `useBlockStatements` | style | Yes | Inline `if` returns → block `{}` |
| 4 | `noReactForwardRef` | nursery | Yes | `forwardRef` deprecated in React 19 — pass `ref` as prop |
| 3 | `noImplicitCoercions` | complexity | Yes | `!!val` → `Boolean(val)` |
| 5 | `noMagicNumbers` | style | No | Extract numeric literals to named constants |
| 1 | `useExhaustiveDependencies` | correctness | Yes | Missing dependency in `useEffect` |
| 1 | `noNoninteractiveElementInteractions` | a11y | No | Non-interactive element has click handler |

**By file:**
| File | Issues |
|------|--------|
| `app/components/cart/cart.tsx` | 5 (coercions, magic numbers, block statements, type defs) |
| `app/components/layout/predictive-search/search-desktop/PopularSearch.tsx` | 4 (block statements, magic numbers, exhaustive deps) |
| `app/components/background-image.tsx` | 2 (implicit coercions) |
| `app/components/button.tsx` | 1 (forwardRef) |
| `app/components/heading.tsx` | 1 (forwardRef) |
| `app/components/image.tsx` | 1 (forwardRef) |
| `app/components/layout/mobile-menu.tsx` | 2 (block statement, forwardRef) |
| `app/components/layout/country-selector.tsx` | 1 (block statement) |
| `app/components/layout/desktop-menu.tsx` | 1 (a11y: non-interactive element interaction) |
| `app/components/layout/header.tsx` | 1 (magic number) |
| `app/components/customer/orders.tsx` | 1 (type → interface) |

---

## 1.2.1 — 2026-02-18

### Fix All Schema Warnings
- Renamed `inspector` → `settings` in all 20 section schemas across the codebase
- Removed empty `settings: []` from testimonial-item schema (was triggering "At least one input is required" validation error)
- Dev server now starts with zero Weaverse schema warnings
- Affected sections: instagram, map, address-item, accordion, content-information, accordion-group, accordion-item, information-item, before-and-after, slider, videos, video, testimonials, hotspot-item, testimonials-item, content, scrolling-text, collection-list-dynamic, collection-items, articles

---

## 1.2.0 — 2026-02-18

### Phase 3 Complete: All Pages Live via Local JSON Fallback
- Verified all 13 Weaverse page JSONs render correctly from local fallback system
- Weaverse Studio has no public write API — pages served via `app/utils/weaverse-fallback.server.ts`
- Studio pages will automatically take priority if created later

**Pages verified (11 pages + 2 templates):**
- [x] Homepage — Slideshow, Highlights, Featured Products, Collection List, Image with Text, Video, Testimonials, Newsletter
- [x] About Us — Hero, Story, Video, Philosophy, Team, Charities
- [x] Contact — Hero, Map, Custom Orders CTA, Shipping CTA
- [x] FAQ — Hero, 4 accordion groups (16 Q&A items)
- [x] Custom Orders — Hero, intro, 4-step process, highlights, CTA
- [x] Our Materials — Hero, 4 wood types, mixed walnut
- [x] Assembly & Care — Hero, assembly accordion, care accordion
- [x] Shipping Policy — Hero, delivery methods, policies accordion
- [x] Order Policies — Hero, 8-item policies accordion
- [x] Press — Hero, intro, 9 press logos, inquiry CTA
- [x] Reviews — Hero, 4 testimonials, highlights badges
- [x] Product Template — Main Product (grid) + Related Products
- [x] Collection Template — Collection Filters + cross-sell

**Deployed to Oxygen** — all pages live at `moderncre8ve-v2-6aebe5cb62e16d9300dd.o2.myshopify.dev`

### Visual Polish TODO (Optional)
- [ ] Assign hero/slide background images from Shopify media library
- [ ] Apply brand color palette to Weaverse theme settings

---

## 1.1.0 — 2026-02-17

### Brand Color Palette Added
- Added official 6-color ModernCre8ve brand palette to CLAUDE.md
  - Dark Charcoal `#323640` — primary dark / text
  - Emerald Green `#2CBF96` — accent / CTA
  - Warm Cream `#F2EBD5` — background / neutral
  - Amber Gold `#F2AC29` — highlight / secondary accent
  - Coral Red `#D35055` — alert / accent
  - Cool Gray `#9DA0A7` — muted / borders
- Source: `MC82.0_FINALCOLORS_081123.png` (finalized Aug 2023)

---

## 1.0.9 — 2026-02-15

### Mokker AI Background Generation Script
- Created `scripts/mokker-backgrounds.mjs` — batch background generation for 27 product images via Mokker AI API
- Supports `--dry-run`, `--start-from`, `--delay` flags; auto-resume skips already-processed images
- Uses Google DNS (8.8.8.8) to bypass local DNS issues with `api.mokker.ai`
- Added `product-images-bg/` to `.gitignore` for generated output
- **Blocked**: Mokker API endpoint (`api.mokker.ai`) is unreachable — AWS ELB decommissioned post-soona acquisition; contacted support@mokker.ai for updated endpoint

---

## 1.0.8 — 2026-02-14

### Phase 4 Complete: All Shopify Admin Cleanup Tasks Executed
All 6 Phase 4 tasks executed via Admin GraphQL API using the OAuth token from v1.0.7.

- **Drafted 3 unavailable products** — Set DRAFT status on `contemporary-dining-bench-vermonter`, `mid-century-modern-bed-frame` (The Quincy), `mid-century-dresser-larchmere-tallboy`
- **Fixed Mar Vista alt text** — Updated 3 images with missing alt text on `scandinavian-oval-dining-table-mar-vista`
- **Imported 77 SEO redirects** — All 77 `urlRedirectCreate` mutations succeeded (8 batches)
- **Uploaded 27 product images** — All 27 background-removed PNGs uploaded via staged uploads + `productCreateMedia` (27/27 succeeded, 0 failed)
- **Cleaned up 4 collections** — Deleted: In Stock, Piper and Fox, Collections-All, Edit these 2025

---

## 1.0.7 — 2026-02-14

### Admin API Access Unlocked
- Obtained Shopify Admin API token with full write scopes via OAuth flow
- Created "Claude2" app in Shopify Dev Dashboard (custom distribution)
- Built `scripts/get-admin-token.mjs` — one-time HTTPS OAuth script with self-signed cert
- Token saved to `.env` as `SHOPIFY_ADMIN_API_TOKEN` (full admin scopes: write_products, write_redirects, write_files, etc.)
- All 6 Phase 4 tasks now unblocked and ready for automated execution

---

## 1.0.6 — 2026-02-14

### Phase 4 Prep: Shopify Admin Cleanup
- Audited all 20 collections via Storefront API (5 empty, 2 missing SEO)
- Verified 77 SEO redirects CSV ready for import
- Verified 27 background-removed product images ready for upload (40 MB in `product-images-nobg/`)
- Connected GitHub repo to Shopify Hydrogen for auto-deploy on push
- Set up Oxygen deployment token (`CI=1 --token`) for scripted deploys
- Attempted Admin API token creation — blocked by Shopify's Jan 2026 custom app deprecation; tasks require manual Shopify Admin work

### Phase 4 TODO — Shopify Admin Tasks (All Completed in v1.0.8)
- [x] **Draft 3 unavailable products** — Done via `productUpdate` mutation
- [x] **Fix Mar Vista alt text** — Done via `productUpdateMedia` mutation
- [x] **Import 77 SEO redirects** — Done via `urlRedirectCreate` mutations (8 batches)
- [x] **Upload 27 product images** — Done via staged uploads + `productCreateMedia` (27/27)

---

## 1.0.5 — 2026-02-14

### Architectural Decision: Hydrogen as Master Version
- Established `my-hydrogen-storefront` as the master rebuild of moderncre8ve.com
- Archived the prior Next.js + Builder.io version (`~/Desktop/Moderncre8ve Rebuild [ARCHIVED]/`)
  - That project reached v0.7.3 (~90%) but was superseded for better Shopify ecosystem integration
- Added `ARCHIVED.md` to the Next.js project with pointers to this active project
- Updated CLAUDE.md with project history section
- Cleaned up deploy script: removed `--builder` flag (Builder.io no longer active), updated Oxygen deploy to use `CI=1 --token` for non-interactive deployments
- Updated global Claude config and memory files to reflect the architectural decision

---

## 1.0.4 — 2026-02-14

### Remaining Core Page JSON Generation
Generated the final 3 Weaverse page import JSON files in `weaverse-pages/`:

**`homepage.json`** — 8 sections:
- Slideshow (3 hero slides: main brand, mid-century dining, Scandinavian/Japandi)
- Highlights (3 value prop badges: Handcrafted in Ohio, Solid Hardwood, Custom Orders)
- Featured Products ("Best Sellers" carousel)
- Collection List Dynamic ("Shop by Category" grid)
- Image with Text (About teaser — founding story CTA)
- Video Embed ("See Our Workshop")
- Testimonials (3 customer reviews: John D., Susan M., Alex P.)
- Newsletter ("Join the ModernCre8ve Family")

**`about-us.json`** — 6 sections:
- Hero Image ("About ModernCre8ve")
- Image with Text — Our Story (founding in 2013, Amish craftsmen)
- Video Embed ("Inside the Workshop")
- Image with Text — Philosophy (design philosophy, sustainability)
- Columns with Images — Team (Randy Larow, The Artisans, Customer Experience)
- Image with Text — Charities ("Rooted in Community")

**`contact.json`** — 4 sections:
- Hero Image ("Contact Us")
- Map with address (Cleveland showroom, hours, phone)
- Image with Text — Custom Orders CTA (links to custom orders page)
- Image with Text — Shipping CTA (white glove delivery, links to shipping policy)

All `type` values verified against `app/weaverse/components.ts`. All content sourced from migrated section presets.

---

## 1.0.3 — 2026-02-14

### Project Links & Setup
- Added Shopify Admin, Weaverse Studio, and Oxygen deployment URLs to CLAUDE.md
- Re-cloned repo into working directory (previous empty directory was a failed install)

### Weaverse Page JSON Generation
Generated 10 Weaverse page import JSON files in `weaverse-pages/`:

**Pages (8):**
- `faq.json` — 6 sections: hero, 4 accordion groups (Ordering, Shipping, Materials, Custom), CTA
- `custom-orders.json` — 5 sections: hero, intro IWT, 4-step columns, highlights, CTA
- `our-materials.json` — 3 sections: hero, 4-wood-type columns, mixed walnut IWT
- `assembly-care.json` — 3 sections: hero, assembly accordion, care accordion
- `shipping-policy.json` — 3 sections: hero, delivery methods accordion, policies accordion
- `order-policies.json` — 2 sections: hero, 8-item policies accordion
- `press.json` — 4 sections: hero, intro IWT, 9 press logos columns, inquiry CTA
- `reviews.json` — 3 sections: hero, 4 testimonials carousel, highlights badges

**Templates (2):**
- `default-product.json` — main-product (grid layout) + related-products
- `default-collection.json` — collection-filters with sidebar, banners, sorting

All files use flat `items[]` array with `children: [{id}]` references matching `WeaverseProjectDataType`. All `type` values verified against registered components in `app/weaverse/components.ts`.

---

## 1.0.2 — 2026-02-14

### Content Extraction & Page Blueprints
- Extracted all 20 Shopify pages via Storefront API (full HTML body content)
- Catalogued 81 registered Weaverse sections available for page building
- Created detailed section-by-section blueprints for all active pages
- Identified 12 active pages to port, 8 pages to skip (empty/superseded/GDPR)

### Product Image Processing
- Processed all 27 available product featured images through remove.bg API
- Background-removed PNGs saved to `product-images-nobg/` directory
- Linked each processed image to its Shopify Admin product edit URL

### Weaverse Studio Setup
- Created page templates: Product, Collection, Page
- Templates ready for page building in Weaverse Studio

### Phase 3 TODO — Pages to Build in Weaverse Studio

**Core Pages**
- [x] Homepage — Slideshow, Highlights, Featured Products, Collection List, Image with Text, Video, Testimonials, Newsletter
- [x] About Us (`/pages/about-us`) — Hero, Story, YouTube video, Philosophy, Team (3 members), Charities
- [x] Contact (`/pages/contact`) — Hero, Map (Cleveland showroom), Custom Piece CTA, Shipping CTA
- [x] FAQ (`/pages/faq`) — Hero, 4 accordion groups (16 Q&A items total)

**Supporting Pages**
- [x] Custom Orders (`/pages/custom-furniture-crafted-to-perfection`) — 4-step process
- [x] Our Materials (`/pages/our-materials`) — Walnut, White Oak, Hard Maple, Cherry
- [x] Assembly & Care (`/pages/assembly-care`) — Assembly instructions, care guidelines
- [x] Shipping Policy (`/pages/shipping-policy-and-customer-responsibilities`) — Full shipping policy
- [x] Order Policies (`/pages/ordering-policies`) — Payment, guarantee, cancellations, damages
- [x] Press (`/pages/mid-century-modern-press-coverage`) — 9 press mentions (HGTV, Domino, etc.)
- [x] Reviews (`/pages/reviews`) — Customer testimonials, value props

**Templates**
- [x] Default Product — Main Product + Related Products
- [x] Default Collection — Collection Filters + cross-sell

**Status:** All 13 JSON files rendering via local fallback (v1.2.0). Images and brand palette to be assigned in Studio as visual polish.

### Phase 4 — Shopify Admin Cleanup (Completed v1.0.8)
- [x] Upload 27 background-removed product images to Shopify
- [x] Import SEO redirects CSV (77 redirects)
- [x] Fix Mar Vista image alt text (3/10 missing)
- [x] Handle 3 unavailable products (set to Draft)
- [x] Delete 4 empty/internal collections (In Stock, Piper and Fox, Collections-All, Edit these 2025)
- [x] ~~Fix SEO on 2 collections~~ — deleted instead (both were empty/internal)

### Phase 5 TODO — Launch
- [ ] Final deploy to Oxygen
- [ ] Assign moderncre8ve.com domain in Shopify Admin
- [ ] Verify all pages, redirects, and SEO
- [ ] Remove password protection from old site
- [ ] DNS cutover

### Original Site Pages Inventory (from Storefront API)
| # | Handle | Status |
|---|--------|--------|
| 1 | `about-us-1` | Port → About Us |
| 2 | `contact-and-inquiry` | Port → Contact |
| 3 | `custom-furniture-crafted-to-perfection` | Port |
| 4 | `mid-century-modern-press-coverage` | Port |
| 5 | `our-materials` | Port |
| 6 | `reviews` | Port |
| 7 | `assembly-care` | Port |
| 8 | `ordering-policies` | Port |
| 9 | `shipping-policy-and-customer-responsibilities` | Port |
| 10 | `faq` | Port |
| 11 | `terms-of-service` | Port (legal) |
| 12 | `privacy-policy` | Port (legal) |
| 13 | `custom-kitchen-cabinets-cleveland` | Skip (minimal) |
| 14 | `about-us` | Skip (empty, superseded) |
| 15 | `contact-us` | Skip (empty, superseded) |
| 16 | `legal` | Skip (empty) |
| 17 | `trade-1` | Skip (empty) |
| 18 | `wrong-turn` | Skip (promo redirect) |
| 19 | `my-personal-data` | Skip (GDPR) |
| 20 | `request-personal-data` | Skip (GDPR) |

---

## 1.0.1 — 2026-02-13

### Section Presets Migration
- Migrated all 16 section presets to ModernCre8ve content (16 files modified)
- Slideshow: 3 hero slides with Shopify CDN images
- Featured Products: "Best Sellers" with real copy
- Image with Text: About teaser with founding story
- Collection List Dynamic: "Shop by Category"
- Testimonials: 3 customer reviews
- Newsletter: "Join the ModernCre8ve Family"
- Highlights: 3 value prop badges (Handcrafted, Solid Hardwood, Custom Orders)
- Hero Image: inner page hero for About/FAQ
- Accordion/FAQ: 5 real FAQ items with policies
- Map/Contact: Cleveland showroom address, phone, hours

### Product & Collection Audit
- 27 available products, 3 unavailable
- All 27 products have SEO titles and descriptions
- 27 collections total, 6 empty, 2 missing SEO
- Mar Vista: 3/10 images missing alt text

### Deployment
- Committed and pushed to GitHub (main)
- Deployed to Shopify Oxygen (`npx shopify hydrogen deploy --env production`)

### Infrastructure
- Created `.mcp.json` with Ahrefs, Figma, Shopify, Shopify Dev servers
- Added `REMOVE_BG_API_KEY` to `.env`
- Updated CLAUDE.md with MCP server notes and Shopify Admin TODOs

---

## 1.0.0 — 2026-02-12

### ModernCre8ve Branding Migration

**Fonts**
- Swapped Tenor Sans / Open Sans → Jost (headings) / Spectral (body)
- Updated `@font-face`, CSS custom properties, and preload links

**Colors**
- Text: `#000000`, subtle: `#777777`
- Footer: black background (`#000000`), white text (`#ffffff`)
- Primary buttons: `#333333` background, `#ffffff` text
- Sale badge: `#d3122a`

**Logo & Favicon**
- Added ModernCre8ve logo (`public/logo.png`, `public/logo-alt.png`)
- Replaced favicon with ModernCre8ve favicon

**SEO**
- Title template: `"%s | ModernCre8ve"`
- Default description: "Handcrafted modern furniture made in Cleveland, Ohio"
- Organization schema with ModernCre8ve social links
- Removed all Weaverse demo store references

**Store Info**
- Address: 1400 E 36th Street, Suite 2802A, Cleveland, OH 44114
- Email: info@moderncre8ve.com
- Phone: (216) 502-0755
- Social: Instagram + Facebook (@moderncre8ve)
- Copyright: "2026 ModernCre8ve"

**Environment**
- Fixed checkout domain: `moderncre8ve.myshopify.com` (was `www.weaverse.dev`)
- Generated secure `SESSION_SECRET` (was `"foobar"`)

**SEO Redirects**
- Generated `redirects-for-shopify.csv` (77 redirects) for Shopify Admin bulk import

---

# @weaverse/pilot (upstream)

## 5.1.8

### Patch Changes

- Updated dependencies
  - @weaverse/hydrogen@5.3.1

## 5.1.7

### Patch Changes

- Updated dependencies
  - @weaverse/hydrogen@5.3.0

## 5.1.6

### Patch Changes

- Updated dependencies
  - @weaverse/hydrogen@5.2.5

## 5.1.5

### Patch Changes

- Updated dependencies [43f3da3]
  - @weaverse/hydrogen@5.2.4

## 5.1.4

### Patch Changes

- @weaverse/hydrogen@5.2.3

## 5.1.3

### Patch Changes

- Updated dependencies
  - @weaverse/hydrogen@5.2.2

## 5.1.2

### Patch Changes

- Updated dependencies
  - @weaverse/hydrogen@5.2.1

## 5.1.1

### Patch Changes

- Updated dependencies
  - @weaverse/hydrogen@5.2.0
  - @weaverse/schema@0.4.0

## 5.0.0

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies [7164bdb]
  - @weaverse/hydrogen@5.0.0

## 5.0.0-next.1

### Patch Changes

- Updated dependencies
  - @weaverse/hydrogen@5.0.0-next.1

## 3.5.6-next.0

### Patch Changes

- Updated dependencies
  - @weaverse/hydrogen@5.0.0-next.0

## 3.5.3

### Patch Changes

- Updated dependencies
  - @weaverse/hydrogen@4.2.1

## 3.5.3

### Patch Changes

- Updated dependencies
  - @weaverse/hydrogen@4.2.0
