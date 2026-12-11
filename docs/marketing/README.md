# Chair Collection — Coming-Soon Teaser (prototype)

`chair-collection-teaser.html` is a **self-contained design prototype** for a "coming soon"
landing page teasing the whole Shenzhen Xin Yean order (PI20260826): thirteen chairs, three
stools and one desk. It is a reference for a storefront implementation, **not** a wired route.

`chair-collection-teaser.pdf` is a one-page snapshot of that page (rendered 2026-12-11 with the
60%-markup prices). It does not update itself: re-render it whenever the HTML changes.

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
| Ronin lounge chair | CS2768 | Solid ash, saddle leather | $1,341 |
| Hinoki armchair | CS7268 | Solid ash, soaped finish | $356 |
| Fjord armchair | CW2716 | Solid ash, carved seat | $356 |
| Córdoba dining chair | CS2722 | Solid ash, saddle leather | $596 |
| Wren chair | CW8137 | Solid ash, woven paper cord | $207 |
| Linden chair | CW8142 | Solid ash, ash-veneer seat | $262 |
| Cord dining chair | CW8141 | Solid ash, woven paper cord | $298 |
| Cord side chair | CW2701 | Solid ash, woven paper cord | $298 |
| Cord chair, walnut stain | CW8138 | Solid ash, woven paper cord | $207 |
| Stacking chair | CP1305 | Solid ash, upholstered seat | $247 |
| Upholstered armchair | CP1308 | Solid ash, upholstered seat | $253 |
| Walnut chair | CW8148 | Solid walnut | $310 |
| Walnut armchair | CW8148A | Solid walnut | $581 |
| Low stool | SW8292 | Solid walnut | $228 |
| Counter stool | SW8292M | Solid walnut | $263 |
| Bar stool | SW8292H | Solid walnut | $293 |
| Writing desk | DT7258 | Solid ash, hanging drawers | $876 |

- **Names:** Ronin, Hinoki, Fjord, Wren, Linden and Córdoba are the original ModernCre8ve names.
  The other eleven are **descriptive working titles** and still need real names (no designer
  trademarks; the supplier's names reference Wegner / Mogensen pieces).
- **Prices (updated 2026-12-09):** the owner asked for a 60% markup over the amount paid for the order
  ($4,356 landed, items + DDP freight). Starting from market-based prices for nine chairs (see the
  [pricing research](chair-pricing-research-2026-12.md)), every price was scaled up by the same 9.45% and
  rounded to the dollar, so the 17 pieces total **$6,972** (60.1% over cost; 37.5% gross margin, about
  30% after 5% SAC and 3% card fees). The scale-up pushes several chairs above the replica averages the
  research found. **None of the prices is confirmed** by the owner; blended across the order, not
  per-SKU.
- **Not included:** CS2723 (Spanish dining armchair) was on the July PI only, not this order.
- **Title:** "The Ashwood chair collection" is unchanged, though the page now includes walnut
  pieces and a desk.

## Photos
| Source | Pieces |
|--------|--------|
| Supplier studio/reference shots on white, background dropped by threshold | Ronin, Fjord, Córdoba, Linden, cord dining chair, cord side chair, walnut-stain cord chair, walnut chair, walnut armchair, the three stools |
| Lucia's photo of the finished piece, cut out with fal BiRefNet | Hinoki |
| Lucia's photo of the finished piece, rough in-sandbox cutout (to redo) | Wren, stacking chair, upholstered armchair, desk |

Known mismatches between photo and order:
- **Ronin** shows natural tan leather; the order is cream MA1-18.
- **Linden** reads a little warmer than the finished chair.
- **Counter stool and bar stool** use two angles of the same reference stool, scaled to 69 cm
  and 78 cm.

Images are embedded as base64 JPEG data URIs so the file is fully portable.

## For the storefront rebuild
- The font loads via Google Fonts `@import`; the storefront already self-hosts Schibsted Grotesk
  (`@fontsource-variable/schibsted-grotesk`), so use the theme's `--font-sans` instead.
- Take colours from the theme settings / CSS custom properties, not the hex values here.
- Re-host the images as real assets, not inline base64, and replace the four rough
  cutouts first.

## Pricing
Price check against US replica listings, the landed-cost margin check and the rollout connection: [`chair-pricing-research-2026-12.md`](chair-pricing-research-2026-12.md) and [`chair-price-benchmark-2026-12.csv`](chair-price-benchmark-2026-12.csv). Repeat it with the `pricing-positioning` skill.
