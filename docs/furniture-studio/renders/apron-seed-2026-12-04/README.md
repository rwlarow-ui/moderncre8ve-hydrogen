# Slab-side vanity concept renders — 2026-12-04

**Concept visualization only.** These are AI images made from a text prompt. They are not product photos and they do not match the model's dimensions. Do not use them on the storefront, in Shopify or in marketing.

- **Concept:** the `apron` form's seed (slab-side oak vanity, light natural white oak), saved as `slab-side-oak-vanity-9a1fc9b5` r1. `concept-r1.json` is its portable export: import it at `/ops/design` or with the `import_concept` MCP tool.
- **Model:** fal `google/nano-banana-2.1`, 4:3, 2K, two images per batch. Estimated about $0.07 per image.
- **Files:** JPEG as returned by fal, 2400 × 1792.

## Review against the model

Model values: 41 5/16 in (1050 mm) wide, 17 11/16 in (450 mm) deep, 29 15/16 in (760 mm) high; top overhanging the slab sides by 9/16 in (15 mm) at the ends and front; apron 4 3/4 in (120 mm) with 2 handle-free drawers, the right one 55% of the width; knee clearance 24 5/16 in (618 mm); no rail below the apron.

| File | Result |
|---|---|
| `a-three-quarter.jpg` | **Closest.** 2 plain drawer fronts with the right one wider, slab sides to the floor. The top sits flush with the sides instead of overhanging, the right drawer is wider than a 55% share, and there is a rear rail under the apron that the model does not have |
| `b-three-quarter.jpg` | Drawers are near equal, with a lip under the fronts. Top flush with the sides, rear rail as in A |
| `c-front.jpg` | **Closest front view.** Top overhangs the slab sides slightly, 2 plain drawer fronts, slab sides to the floor. The drawers are equal width instead of 45% / 55%, and the rear rail under the apron is still there |
| `d-front.jpg` | Top floats on a shadow gap above the apron, which the model does not have. Drawers equal width; rear rail as in C |

## Prompts

### Batch 1: A, B (three-quarter)

Job `01a2437e-2404-7820-8ec5-213375542dba`. The `build_render_prompt` text for r1, unchanged:

> Photorealistic studio product visualization of a premium MODERNCRE8VE slab-side vanity / desk. Compact MODERNCRE8VE vanity / dressing table. Thin top on two full-height slab side panels, two handle-free drawers side by side in a shallow apron (the right one larger), open knee space for a low stool. Mirror and stool are separate accessories. Primary wood: Light natural white oak. Finish: Matte clear finish — sample pending. Exactly 2 drawers side by side in the apron, the rightmost one widest; flat slab drawer fronts with no hardware. Study envelope 41 1/2 in wide, 17 1/2 in deep, 30 in worktop height. Thin top on two full-height solid side panels that reach the floor, no legs, 4 1/2 in apron, open knee space about 24 1/2 in high. Warm neutral seamless background, physically plausible oak grain, soft daylight, three-quarter front view, full piece in frame. No text, labels, props covering the piece or watermark. Concept visualization only; no dimensional accuracy claim.

### Batch 2: C, D (front)

Job `01a243f1-6d04-75a3-b04e-5c4e79ac6459`. Batch 1 text with these changes:

- After the drawer sentence: *The right drawer is only slightly wider than the left, about 55% of the apron width against 45%.*
- After the side-panel sentence: *The top is a separate thin board that overhangs the side panels by about 1/2 in at each end and at the front. Below the apron the knee space is completely open, with no rail, stretcher or back panel.*
- The camera phrase (*three-quarter front view, full piece in frame*) replaced by: *Straight-on front elevation view, camera centred on the piece at mid height, the front face parallel to the picture plane, no perspective on the sides, full piece in frame.*

## What the prompts taught

- Describing the top as a separate board that overhangs fixed the flush, waterfall-style top from batch 1.
- A percentage split for the drawers produced equal drawers; "no rail, stretcher or back panel" did not remove the rear rail.
