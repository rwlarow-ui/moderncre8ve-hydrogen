# Cabinet vanity concept renders — 2026-12-04

**Concept visualization only.** These are AI images made from a text prompt. They are not product photos and they do not match the model's dimensions. Do not use them on the storefront, in Shopify or in marketing.

- **Concept:** the `cabinet` form's seed (oak and rattan vanity, light natural white oak), saved as `oak-and-rattan-vanity-3bc902f9` r1. `concept-r1.json` is its portable export: import it at `/ops/design` or with the `import_concept` MCP tool.
- **Model:** fal `google/nano-banana-2.1`, 4:3, 2K, two images per batch. Estimated about $0.07 per image.
- **Files:** JPEG as returned by fal, 2400 × 1792.

## Review against the model

Model values: 68 in (1727 mm) wide, 30 in (762 mm) worktop height; left tower 16 9/16 in (420 mm) wide with 4 equal drawers, rising 5 7/8 in (150 mm) above the worktop; right case 16 9/16 in (420 mm) wide with 2 equal drawers; knee opening 34 15/16 in (887 mm); cane drawer inserts, leather pulls, sled bases, a slim rear shelf 4 5/16 in (110 mm) above the worktop.

| File | Result |
|---|---|
| `a-three-quarter.jpg` | **Closest.** 4 left and 2 right drawers, cane fronts, horizontal leather pulls, sled bases, rear shelf on posts. The right drawers are one shallow and one deep; the model's are equal height |
| `b-three-quarter.jpg` | 4 left and 2 equal right drawers. Pulls are vertical tabs, the shelf is a boxed riser instead of a shelf on posts, and the floor is concrete instead of a seamless background |
| `c-front.jpg` | 4 equal left drawers and 2 equal right drawers, cane fronts, rear shelf on posts. Bases read as low plinth blocks about 2 in high instead of sled bases 6 5/16 in (160 mm) high; pulls are vertical tabs |
| `d-front.jpg` | **Closest front view.** 4 equal left drawers and 2 equal right drawers, cane fronts, rear shelf on posts, sled bases at about the right height. The sled loops face the front; the model's run front to back, so only two legs per case show from the front. The shelf overhangs the right case; pulls are vertical tabs |

## Prompts

### Batch 1: A, B (three-quarter)

Job `01a2437e-244c-72c2-ba5b-155ee5a89b94`. The `build_render_prompt` text for r1, unchanged:

> Photorealistic studio product visualization of a premium MODERNCRE8VE asymmetric vanity / desk. Higher-end MODERNCRE8VE vanity / desk. Four drawers in a taller left tower, two on the right, sculpted sled bases, elevated rear shelf. Slim light tan leather pulls with discreet fasteners. Mirror is a separate accessory pending scope approval. Primary wood: Light natural white oak. Finish: Low sheen clear finish — sample pending. Drawer inserts: Pale natural woven rattan. Pulls: Slim light tan leather, discreet fasteners. Exactly 4 left drawers and 2 right drawers. Study envelope 68 in wide, 24 in deep, 30 in worktop height. Left tower 16 1/2 in wide, right case 16 1/2 in wide, knee opening 35 in. Sculpted sled bases, softened corners, elevated slim rear shelf. Warm neutral seamless background, physically plausible oak grain and woven texture, soft daylight, three-quarter front view, full piece in frame. No text, labels, props covering the piece or watermark. Concept visualization only; no dimensional accuracy claim.

### Batch 2: C, D (front)

Job `01a243f1-6d0e-7311-a01f-a15ce545df53`. Batch 1 text with these changes:

- After the drawer-count sentence: *The 4 left drawers are all the same height, and the 2 right drawers are the same height as each other.*
- The shelf phrase extended to: *elevated slim rear shelf carried on short posts above the back of the worktop.*
- The camera phrase (*three-quarter front view, full piece in frame*) replaced by: *Straight-on front elevation view, camera centred on the piece at mid height, the front face parallel to the picture plane, no perspective on the sides, full piece in frame.*

## What the prompts taught

- Stating that the right drawers are the same height as each other fixed the unequal pair from batch 1.
- A front view does not tell the model which way the sled bases run; say that they run front to back.
