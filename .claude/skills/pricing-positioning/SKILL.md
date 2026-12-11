---
name: pricing-positioning
description: Price a ModernCre8ve product against what comparable replica, designer-inspired and licensed-original pieces sell for on other US sites, then tie the result to the catalog rollout's price/margin approval. Use when setting or checking a price for the imported seating line or any new product, when asked "are we priced right", for a competitor or replica price check, or before releasing a held product.
---

# Pricing and positioning (marketing)

Turns a market price check into an owner-approved price and a rollout release. It does not
change prices by itself: Shopify prices and register approvals are owner decisions.

Reference run: `docs/marketing/chair-pricing-research-2026-12.md` (+ `chair-price-benchmark-2026-12.csv`).

## 1. Gather the facts first (don't search yet)
- **Our price and cost.** Teaser/Shopify price, supplier code, and landed cost. For the Xin Yean
  order: `docs/xin-yean-order-cost-2026-11.md` ($256.24 blended per piece, DDP; its per-piece table has
  invoice price and landed cost with freight split evenly). For tables and beds: ADR-0004 (D2) and ADR-0007.
- **House margin formula** (ADR-0004 D2): `price = CEILING((wholesale + delivery) / (1 - 0.05 SAC - 0.33 margin - 0.03 card fee), 25)`.
  Use it as the cost floor.
- **Rollout state.** Is the product in `docs/catalog-rollout-2026-11/register.json`? Its disposition,
  blocker and `approvals`. Products outside the register (the imported seating) still follow the same gates.

## 2. Benchmark
1. Identify the design each piece reproduces: supplier catalogue name first, category match second.
   Say "unidentified" rather than guessing.
2. Collect **US-dollar** replica / designer-inspired listings (retailers, marketplaces, replica
   sellers). Record price, material (solid vs veneer, real vs imitation cord, genuine vs vegan
   leather), listing URL and date. Exclude other currencies, used items and pair prices.
3. Keep licensed originals (Carl Hansen, Fritz Hansen, Fredericia, Form & Refine, etc.) as a
   **separate reference line**, never in the replica average.
4. Report n, range, average and median per piece. One listing is "weak"; say so.
5. Compare: dollar and percent delta, flag under/over-priced, and note comparability gaps.

Extended web research is the right tool here (60+ sources in the reference run). Use the
reference CSV's columns so runs can be diffed.

## 3. Recommend
- Floor = house margin formula on per-SKU landed cost. Ceiling = market average where n is real.
- Where n < 3, recommend a test price, not the average.
- No market data: cost-plus only, and say so.
- Hold anything already near the market average.

## 4. Connect to the rollout
- Put the benchmark row, landed cost and resulting margin in the register's `approvals`
  pricing notes (`approvedBy`, `approvedAt`, `snapshotHash`, substantive notes). No blanket approvals.
- Unapproved price: publish `request-only` (price shown, no Add to Cart). Be aware live products can
  reach Copilot, Meta AI and Google AI Mode, which sell outside the cart (CLAUDE.md, Sales channels).
- Made-to-order: stock tracking off. Lead time 12-16 weeks (CLAUDE.md, Store Knowledge).
- When prices are approved, update the teaser, `docs/marketing/README.md` and the CSV in one PR.

## 5. Copy guardrails
- "Designer-inspired", not "replica of". No designer trademarks or model names (CH24, PP68, Shoemaker,
  Spanish Chair) in titles, SEO or ad copy; supplier names are internal.
- Don't claim FSC, "free shipping" or leather/solid-wood specifics that aren't verified with the supplier.
- Brand: `brand` skill (Schibsted Grotesk, Warm White / Ink, orange only on hover). Sentence case, "less is more".

## 6. Log it
Write the dated result to `docs/marketing/` (markdown + CSV), link it from `docs/marketing/README.md`,
and open a PR. Never edit prices in Shopify from this skill; hand the approved list to the owner.
