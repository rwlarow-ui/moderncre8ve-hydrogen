---
name: brand
description: ModernCre8ve brand reference — the Rams-inspired "Less, but better" direction: one typeface (Schibsted Grotesk), logo files and which to use where, and the palette with hex values and usage. Use when styling UI, choosing colors or fonts, touching the logo, or writing on-brand visual work for the storefront.
---

# Branding — "Less, but better"

The look follows Dieter Rams' Braun work: warm white and aluminium grey, black
controls, light wood, and one orange used only for the thing you press.

- **Typeface:** Schibsted Grotesk (variable, `@fontsource-variable/schibsted-grotesk`) for everything. `--font-sans` and `--font-serif` both point to it, so existing `font-serif` utilities keep working; hierarchy comes from size, weight and space, not a second face.
- **Logo:** `public/logo.png` (grey wordmark, for light backgrounds), `public/logo-alt.png` (white, for the transparent header over imagery). See the logo-sizing note in CLAUDE.md → Troubleshooting.
- **Corners:** `--radius-control` in `app/styles/app.css` (buttons, Shop Pay) plus the `badgeBorderRadius` and `pcardBorderRadius` theme settings. Currently 6px (softer, chosen over 0 and 3px); set all three to 0 for fully square.

## Color Palette
| Swatch | Hex | Usage |
|--------|-----|-------|
| Warm White | `#F4F3F0` | Page, header background; text on black |
| Aluminium | `#E2E0DB` | Bands, image wells, top bar, secondary buttons |
| Ink | `#1A1A1A` | Text, primary buttons, footer, icons and decorative accents |
| Graphite | `#5C5B57` | Secondary text (6.1:1 on Warm White) |
| Steel | `#85837D` | Borders that must read (3.4:1) |
| Signal Orange | `#E0601B` | Primary button hover only — always with Ink text, never white |
| Rust | `#B84A12` | Sale badge (white text) |
| Indicator Green | `#3F7D52` | New badge (white text) |
| Light Elm | `#C9A473` | Wood in illustrations |

Rule: orange marks what you act on and nothing else. Icons, step numbers and quote marks are Ink.

Internal ops tools (`app/components/ops/`, `/ops/*` routes) and the PO PDF keep their own colours.
