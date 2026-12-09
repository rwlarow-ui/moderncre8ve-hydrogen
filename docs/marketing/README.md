# Chair Collection — Coming-Soon Teaser (prototype)

`chair-collection-teaser.html` is a **self-contained design prototype** for a "coming soon"
landing page teasing the whole Shenzhen Xin Yean order (PI20260826): thirteen chairs, three
stools and one desk. It is a reference for a storefront implementation, **not** a wired route.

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
| Ronin lounge chair | CS2768 | Solid ash, saddle leather | $1,225 |
| Hinoki armchair | CS7268 | Solid ash, soaped finish | $325 |
| Fjord armchair | CW2716 | Solid ash, carved seat | $325 |
| Córdoba dining chair | CS2722 | Solid ash, saddle leather | $545 |
| Wren chair | CW8137 | Solid ash, woven paper cord | $189 |
| Linden chair | CW8142 | Solid ash, ash-veneer seat | $239 |
| Cord dining chair | CW8141 | Solid ash, woven paper cord | $272 |
| Cord side chair | CW2701 | Solid ash, woven paper cord | $272 |
| Cord chair, walnut stain | CW8138 | Solid ash, woven paper cord | $189 |
| Stacking chair | CP1305 | Solid ash, upholstered seat | $226 |
| Upholstered armchair | CP1308 | Solid ash, upholstered seat | $231 |
| Walnut chair | CW8148 | Solid walnut | $283 |
| Walnut armchair | CW8148A | Solid walnut | $531 |
| Low stool | SW8292 | Solid walnut | $208 |
| Counter stool | SW8292M | Solid walnut | $240 |
| Bar stool | SW8292H | Solid walnut | $268 |
| Writing desk | DT7258 | Solid ash, hanging drawers | $800 |

- **Names:** Ronin, Hinoki, Fjord, Wren, Linden and Córdoba are the original ModernCre8ve names.
  The other eleven are **descriptive working titles** and still need real names (no designer
  trademarks; the supplier's names reference Wegner / Mogensen pieces).
- **Prices (updated 2026-12-09):** nine chairs moved to the US replica market average, from the
  [pricing research](chair-pricing-research-2026-12.md). Hinoki, Fjord, Ronin, Wren and the walnut-stain cord
  chair use the average (n = 2 to 8). Córdoba, Linden, cord dining and cord side chairs have one
  comparable listing each, so they use the research's test-price midpoints, not the listing price.
  The other eight (stacking chair, upholstered armchair, walnut pair, three stools, desk) are unchanged
  at about 2x FOB. **None of the prices is confirmed** by the owner.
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
