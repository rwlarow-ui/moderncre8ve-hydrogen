# The Lakewood Collection — Coming-Soon Teaser (prototype)

`chair-collection-teaser.html` is a **self-contained design prototype** for a "coming soon"
landing page teasing the whole Shenzhen Xin Yean order (PI20260826): thirteen chairs, three
stools and one desk. It is a reference for a storefront implementation, **not** a wired route.

`chair-collection-teaser.pdf` is a one-page snapshot of that page (rendered 2026-12-14 with the
cost-plus-50% prices). It does not update itself: re-render it whenever the HTML changes.

## Design direction — "less is more"
- ModernCre8ve design system only: **Schibsted Grotesk** for everything, hierarchy from size,
  weight and space. Warm White `#F4F3F0` page, Ink `#1A1A1A` text and the CTA, Graphite
  `#5C5B57` secondary text, `#D2D0CA` hairlines, 6px corners. Signal Orange `#E0601B` appears
  only as the CTA's hover (with Ink text).
- One header (date line, title, one-line lede, one CTA), a 3-up grid, a footer line.
- Each card: product photo, name, materials, price. Nothing else.
- Photos are on white and blend into the page with `mix-blend-mode: multiply`. Every piece is
  drawn to the same scale (9.4 px per cm of height on a 1000 × 880 canvas, shared baseline), so
  the stools read shorter than the chairs. The desk sits in a double-width card at that scale.

## The 17 pieces
| Name | Supplier code | Materials line | Price |
|------|---------------|----------------|-------|
| Ronin lounge chair | CS2768 | Solid ash, saddle leather | $518 |
| Hinoki armchair | CS7268 | Solid ash, soaped finish | $400 |
| Fjord armchair | CW2716 | Solid ash, carved seat | $418 |
| Córdoba dining chair | CS2722 | Solid ash, saddle leather | $365 |
| Wren chair | CW8137 | Solid ash, woven paper cord | $281 |
| Linden chair | CW8142 | Solid ash, ash-veneer seat | $304 |
| Cord dining chair | CW8141 | Solid ash, woven paper cord | $307 |
| Cord side chair | CW2701 | Solid ash, woven paper cord | $279 |
| Cord chair, walnut stain | CW8138 | Solid ash, woven paper cord | $266 |
| Stacking chair | CP1305 | Solid ash, upholstered seat | $333 |
| Upholstered armchair | CP1308 | Solid ash, upholstered seat | $336 |
| Walnut chair | CW8148 | Solid walnut | $376 |
| Walnut armchair | CW8148A | Solid walnut | $561 |
| Low stool | SW8292 | Solid walnut | $319 |
| Counter stool | SW8292M | Solid walnut | $343 |
| Bar stool | SW8292H | Solid walnut | $364 |
| Writing desk | DT7258 | Solid ash, hanging drawers | $763 |

- **Names:** Ronin, Hinoki, Fjord, Wren, Linden and Córdoba are the original ModernCre8ve names.
  The other eleven are **descriptive working titles** and still need real names (no designer
  trademarks; the supplier's names reference Wegner / Mogensen pieces).
- **Prices (updated 2026-12-11):** cost plus 50%, per piece (owner instruction). Each price is
  that piece's invoice price on PI20260826 plus an equal share of the $1,850 DDP freight
  ($108.82 a piece), times 1.5, rounded to the dollar. The 17 pieces total **$6,533** against
  $4,356 landed (33.3% gross margin, before SAC and card fees). This replaces the 2026-12-09
  prices (market-based for nine chairs, then scaled up 9.45% to a 60% blended markup); the market
  averages no longer set any price. Per-piece cost and price are in the CSV (`fob_usd`,
  `landed_cost_usd`, `teaser_price_cost_plus_50_usd`). **None of the prices is confirmed** by the
  owner for release.
- **Not included:** CS2723 (Spanish dining armchair) was on the July PI only, not this order.
- **Title:** "The Lakewood Collection" (owner decision 2026-12-14; it replaced "The Ashwood
  chair collection", which no longer fit once the page included walnut pieces and a desk).

## Photos
| Source | Pieces |
|--------|--------|
| Supplier studio/reference shots on white, background dropped by threshold | Ronin, Fjord, Córdoba, Linden, cord dining chair, cord side chair, walnut-stain cord chair, walnut chair, walnut armchair, the three stools |
| Lucia's photo of the finished piece, cut out with fal BiRefNet | Hinoki |
| Lucia's photos of the finished pieces, cut out with BiRefNet-general run locally via `rembg` (redone 2026-12-11) | Wren (`CW8137 natural ash (2).jpg`), stacking chair (`CP1305 dark walnut stained (2).png`, mirrored), upholstered armchair (`CP1308 Dark walnut stained (1).jpg`, a card on the seat blended out), desk (`DT7258 Finished (1).jpg`, the leg of the table behind it masked out) |

Known mismatches between photo and order:
- **Ronin** shows natural tan leather; the order is cream MA1-18.
- **Linden** reads a little warmer than the finished chair.
- **Counter stool and bar stool** use two angles of the same reference stool, scaled to 69 cm
  and 78 cm.

Images are embedded as base64 JPEG data URIs so the file is fully portable.

## In Shopify (2026-12-19)
The 17 pieces are **Draft** products on no sales channel, in the manual collection "The Lakewood
Collection" (`lakewood-collection`, also on no channel). Each has handle `lakewood-<piece>`, vendor
"Piper + Fox Co." (so `productClass` is `imported` and the page drops the Ohio-built promises), tags
`lakewood`, `request-only` and `imported`, the teaser photo, SKU = supplier code, unit cost = landed cost,
inventory not tracked, and the cost-plus-50% teaser price as a **placeholder**. Before any goes live:
owner approves price, real name and photos, then publish it to the MODERNCRE8VE (Hydrogen) channel only
(request-only rule in CLAUDE.md, Sales channels), never Online Store.

## For the storefront rebuild
The live port is `/pages/lakewood-collection` (`app/page-builder/pages/lakewood-collection.ts`, sections in
`app/sections/coming-soon-collection/`, photos in `public/images/lakewood/`). It shows names, materials
and photos only: no prices, no lead time and no "made to order" line, because these pieces are
imported and their prices are unconfirmed. Its Notify me form is the ordinary newsletter signup.
Change a photo or name in both places.

- The font loads via Google Fonts `@import`; the storefront already self-hosts Schibsted Grotesk
  (`@fontsource-variable/schibsted-grotesk`), so use the theme's `--font-sans` instead.
- Take colours from the theme settings / CSS custom properties, not the hex values here.
- Re-host the images as real assets, not inline base64. No rough cutouts remain.

## Pricing
Price check against US replica listings, the landed-cost margin check and the rollout connection: [`chair-pricing-research-2026-12.md`](chair-pricing-research-2026-12.md) and [`chair-price-benchmark-2026-12.csv`](chair-price-benchmark-2026-12.csv). Repeat it with the `pricing-positioning` skill.
