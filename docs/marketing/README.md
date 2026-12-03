# Chair Collection — Coming-Soon Teaser (prototype)

`chair-collection-teaser.html` is a **self-contained design prototype** for a "coming soon"
landing page teasing the first six chairs from the Shenzhen Xin Yean order (PI20260826).
It is a reference for a storefront implementation, **not** a wired route.

## Design direction — "less is more"
- Brand system only, per `.claude/skills/brand` ("Less, but better"): **Schibsted Grotesk**
  for everything, hierarchy from size, weight and space. Warm White `#F4F3F0` page,
  Aluminium `#E2E0DB` pills and borders, Ink `#1A1A1A` text and the CTA, Graphite `#5C5B57`
  secondary text, Steel `#85837D` rules, 6px corners. Signal Orange `#E0601B` appears only
  as the CTA's hover (with Ink text). No per-card accent colours.
- Editorial, generous whitespace. One hero line, a 2-up card grid, one CTA. No clutter.
- Each card: product photo on white, number, name, one-line hook, 2–3 sentence
  description, three spec lines, price, lead time.

## The six chairs (original ModernCre8ve names — no designer trademarks)
| Card | Name | Supplier code | MSRP (2×) |
|------|------|---------------|-----------|
| 01 | Ronin Lounge Chair | CS2768 | $475 |
| 02 | Hinoki Armchair | CS7268 | $316 |
| 03 | Fjord Armchair | CW2716 (solid-ash seat) | $340 |
| 04 | Wren Chair | CW8137 | $157 |
| 05 | Linden Chair | CW8142 | $188 |
| 06 | Córdoba Dining Chair | CS2722 | $270 |

Names are deliberately original (supplier names referenced Wegner / Wishbone / Mogensen etc.).
Prices are catalog MSRP = 2× FOB wholesale. Lead time 12–16 weeks, handcrafted to order.

## Photos
Xin Yean's own product/production photos. The four factory shots (Ronin, Hinoki, Wren,
Linden) were background-removed onto white (Adobe) and trimmed/padded to match the two
studio shots (Fjord, Córdoba). Images are embedded as base64 data URIs so the file is
fully portable.

## For the storefront rebuild
- The font loads via Google Fonts `@import`; the storefront already self-hosts Schibsted Grotesk
  (`@fontsource-variable/schibsted-grotesk`), so use the theme's `--font-sans` instead.
- Take colours from the theme settings / CSS custom properties, not the hex values here.
- Re-host the six images as real assets rather than inline base64.
- Wire the CTA to the newsletter (Shopify Customer API, per CLAUDE.md).
- Drop the dashed internal provenance note before anything public ships.
