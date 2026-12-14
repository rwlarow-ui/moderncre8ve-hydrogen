# Chair collection: price check against US replica listings (Dec 2026)

Research run 2026-12-09 for the 17-piece Shenzhen Xin Yean order (PI20260826) shown in
[`chair-collection-teaser.html`](chair-collection-teaser.html). Question: how do our teaser prices
compare with what comparable replica / reproduction pieces sell for on other US sites?
Machine-readable version: [`chair-price-benchmark-2026-12.csv`](chair-price-benchmark-2026-12.csv).
How to repeat it: the `pricing-positioning` skill (`.claude/skills/pricing-positioning/`).

**Status:** evidence, plus one teaser change. On 2026-12-09 the owner asked for chair prices in line
with the averages, so the teaser now shows market-based prices for nine chairs (README, "Prices").
Nothing changes in Shopify. The "Our price" columns below are the **pre-change** 2x FOB prices; the
market-based prices are in the CSV (`teaser_price_dec9_usd`). The teaser then applied a 60% markup
over the $4,356 paid, scaling all prices evenly (`teaser_price_60pct_markup_usd`, total $6,972).
On 2026-12-11 the owner replaced both steps with cost plus 50% per piece: invoice price plus an
equal $108.82 share of the freight, times 1.5 (`teaser_price_cost_plus_50_usd`, total $6,533). The
teaser shows those prices; the market averages below are now reference only. Prices still need owner approval before
release (see "Connection to the rollout").

## Headline

1. **2x FOB is leaving money on the table where a replica market exists.** Leather pieces and
   Wegner paper-cord side chairs sit 59-76% under the replica listings found (single-listing
   comparisons except the Ronin and Wishbone). The Wishbone family is 17-28% under an
   8-listing average.
2. **It is also thin against our own cost.** The 17 teaser prices total **$5,016**; the paid
   order (items + DDP freight) was **$4,356** ([`../xin-yean-order-cost-2026-11.md`](../xin-yean-order-cost-2026-11.md)),
   so the line carries about **13% gross margin before US delivery, payment fees and returns**.
   The house formula in ADR-0004 (D2) targets 33% margin + 5% SAC + 3% card fee, which puts the
   blended floor near **$434 / piece** against a $295 average teaser. This is a blended figure,
   not per-SKU; per-SKU cost needs freight allocated pro rata by FOB value.
3. **Five pieces could not be benchmarked** (stacking chair, upholstered armchair, two walnut
   chairs, desk), plus the low and bar stools. Price those from landed cost.

## Results

| # | Piece (code) | Our price | Replica avg (n) | Delta | Evidence | Suggested range |
|---|---|---:|---:|---:|---|---|
| 1 | Ronin lounge (CS2768) | $475 | $1,225 (4) | -61% | moderate | $795-895 |
| 2 | Hinoki armchair (CS7268) | $316 | $325 (2, generic) | -3% | weak | hold |
| 3 | Fjord armchair (CW2716) | $340 | $325 (2, generic) | +5% | weak | hold |
| 4 | Córdoba dining (CS2722) | $270 | $1,075 (1) | -75% | weak | $495-595 |
| 5 | Wren / Wishbone (CW8137) | $157 | $189 (8) | -17% | good | $189-199 |
| 6 | Linden / PP68 (CW8142) | $188 | $250 (1) | -25% | weak | $229-249 |
| 7 | Cord dining / CH23 (CW8141) | $192 | $469 (1) | -59% | weak | $249-295 |
| 8 | Cord side / CH36 (CW2701) | $154 | $655 (1) | -76% | weak | $249-295 |
| 9 | Cord chair walnut stain (CW8138) | $137 | $189 (8) | -28% | design unconfirmed | $169-179 |
| 10-13, 17 | Stacking, upholstered arm, walnut chair, walnut arm, desk | $226 / $231 / $283 / $531 / $800 | none | n/a | no comparables | cost-plus |
| 14 | Low stool (SW8292) | $208 | none | n/a | originals $399-975 | $199-219 |
| 15 | Counter stool (SW8292M) | $240 | $191 (3, generic) | +26% | weak | hold |
| 16 | Bar stool (SW8292H) | $268 | none | n/a | originals $399-975 | $289-299 |

Suggested ranges are the research's, not decisions. The single-listing rows are directional only;
test a new price rather than jumping to the market average.

## What each code reproduces (from the supplier's catalogue)

| Code | Design | Confidence |
|---|---|---|
| CS7268 | Kisaragi wooden dining armchair | confirmed by supplier |
| CW2716 | Artisan Neva chair, round armrest | confirmed by supplier |
| CS2722 | Mogensen Spanish Dining Chair | confirmed by supplier |
| CW8137 | Wegner CH24 Wishbone | confirmed |
| CW8142 | Wegner PP68, wood seat | confirmed by supplier |
| CW8141 | Wegner CH23 | confirmed by supplier |
| CW2701 | Wegner CH36 | confirmed by supplier |
| SW8292 / M / H | Werner Shoemaker chair, three heights | confirmed by supplier |
| CP1305, CP1308 | generic supplier designs (stackable; "Monica" armchair) | confirmed generic |
| CS2768, CW8138, CW8148 / A, DT7258 | not on the supplier site | unidentified; category comparisons only |

## Caveats

- Only the Wishbone (n=8) and the leather lounge (n=4) have real samples. Four of the eight
  Wishbone prices come from a roundup last updated April 2021.
- Comparability: real paper cord vs imitation cord, genuine saddle leather vs vegan, solid ash vs
  teak or oak, and wood seat vs cord seat (Linden) all move price. Confirm the Ronin and Córdoba
  leather is genuine vegetable-tanned saddle leather before leaning on it.
- Prices change; spot-check before repricing. GBP, AUD and CAD listings were excluded.
- Replica sellers state they are not affiliated with the original makers. Keep our copy to
  "designer-inspired" language and keep model names (CH24, PP68, Shoemaker, Spanish Chair) out of
  titles; the supplier's catalogue names are internal identifiers, not storefront copy.
- Duty note from the research: Chinese non-upholstered wooden dining chairs pay 37.5% total US
  duty, upholstered wood-frame seats 50% (55% from 2027-01-01). The order was bought DDP, so duty
  is inside the supplier's price today; it matters for any reorder not quoted DDP.

## Connection to the rollout

- **These 17 pieces are not in the 64-product catalog register.** The register's seating
  entries are The Vista chairs and The Seymour (wave 1, held) and the office desk (wave 3).
  The Xin Yean line is a separate import. It goes live through the same gates, using the
  rollout's own rules (`docs/catalog-rollout-2026-11/README.md`).
- **Gate 1, price/margin approval.** The register's `approvals` need an object with
  `approvedBy`, `approvedAt`, `snapshotHash` and substantive notes. For each piece, the notes
  record this benchmark row, the landed cost, and the margin at the approved price.
- **Gate 2, copy review.** The teaser's eleven working titles are replaced with real names, and
  the copy avoids designer trademarks (see Caveats).
- **Gate 3, release.** Until a price is approved, publish the piece `request-only` (price shown,
  no Add to Cart), as the three Wave 2 products were on 2026-12-09. Made-to-order, so stock
  tracking is off.
- **Channels.** Live products may reach Microsoft Copilot, Meta AI and Google AI Mode / Gemini
  (owner decision 2026-12-09). Those channels sell outside the site's cart, so `request-only`
  does not stop an order there: do not publish an unapproved price to them.
- **Teaser.** Now shows the cost-plus-50% prices (per-piece landed cost x 1.5, freight averaged across the 17 pieces). Update the teaser, its README
  table and this CSV together if the owner changes any.

## Open questions for the owner

1. Approve, change or reject the suggested ranges (or the formula route in ADR-0004 D2).
2. Real names for the eleven working titles; the collection is now "The Lakewood Collection" (decided 2026-12-14).
3. Ask the supplier to name the designs behind CW8148 / CW8148A and DT7258 and to confirm
   the Ronin and Córdoba leather, then rerun the check.

Sources: 60+ retailer and supplier pages (Rove Concepts, France & Son, Hays Concept, Vintara
Design, Archetype Forms, Gregoreon, Inmod, Etsy, Poly & Bark, the supplier's catalogue at
highendfurn.com, and licensed-original references from Rouse Home, Rarify, Hivemodern and
others). The full list with links is in the research report from 2026-12-09; the CSV carries the
numbers used.
