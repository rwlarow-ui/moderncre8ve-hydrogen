# Chair Collection — Coming-Soon Teaser (prototype)

`chair-collection-teaser.html` is a **self-contained design prototype** for a "coming soon"
landing page teasing the first six chairs from the Shenzhen Xin Yean order (PI20260826).
It is a reference for a storefront implementation, **not** a wired route.

## Design direction — "less is more"
- Brand system only: **Jost** (headings via system fallback here) / **Spectral** body,
  palette from `.claude/skills/brand` (charcoal `#323640`, emerald `#2CBF96`,
  cream `#F2EBD5`, amber `#F2AC29`, coral `#D35055`, cool gray `#9DA0A7`).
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
- Fonts load via Google Fonts `@import`; swap to the repo's self-hosted Jost/Spectral.
- Re-host the six images as real assets rather than inline base64.
- Wire the CTA to the newsletter (Shopify Customer API, per CLAUDE.md).
- Drop the dashed internal provenance note before anything public ships.
