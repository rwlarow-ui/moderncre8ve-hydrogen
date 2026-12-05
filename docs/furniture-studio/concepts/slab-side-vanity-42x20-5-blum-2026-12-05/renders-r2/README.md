# Slab-side vanity revision 2 concept renders — 2026-12-05

**Concept visualization only.** These are AI images made from a text prompt. They are not product photos and they do not match the model's dimensions. Do not use them on the storefront, in Shopify or in marketing.

- **Concept:** `../concept-r2.json` (42 × 20 5/8 in, flush front, 9/16 in end overhang, 18 in Blum undermounts).
- **Model:** fal `google/nano-banana-2.1`, 4:3, 2K, two images per batch.
- **Files:** JPEG as returned by fal, 2400 × 1792.

## Review against the model

Model values: 42 in (1066.8 mm) wide, 20 5/8 in (523.9 mm) deep, 29 15/16 in (760 mm) high; top overhanging the slab sides by 9/16 in (15 mm) at each end and flush with the drawer fronts at the front; apron 4 3/4 in (120 mm) with 2 handle-free drawers, the right one 55% of the width; knee clearance 24 5/16 in (618 mm); no rail below the apron.

| File | Result |
|---|---|
| `a-three-quarter.jpg` | Top overhangs the ends and sits flush with the drawer fronts, slab sides to the floor, 2 plain fronts. The left drawer reads as the wider one, and there is a rail below the drawer fronts that the model does not have |
| `b-three-quarter.jpg` | Same build on a concrete floor instead of the seamless background. Drawers near equal; rail below the fronts as in A |
| `c-front.jpg` | **Closest.** Right drawer wider (a little more than 55%), top overhangs the ends, slab sides to the floor. The drawer fronts stand proud of the side panels instead of sitting between them, and the rail below the fronts is still there |
| `d-front.jpg` | As C, with the right drawer nearer 60%. Fronts proud of the sides; rail below the fronts |
| `e-front.jpg` | Retry (batch 3). **No rail below the fronts**, and the fronts sit between the side panels. The two drawers are equal in width instead of 45 / 55, and there is a recessed strip between the top and the drawer fronts that the model does not have |
| `f-front.jpg` | Retry (batch 3). Fronts between the side panels and tight under the top; right drawer wider, but about 63% instead of 55%. A rail is still there, set back behind the bottom edge of the fronts |

Wood and finish read as light natural oak, matte, in all four. No hardware on any front.

## Prompts

`renderPrompt` for revision 2 with these changes: the brief shortened to the visible design (its runner sentence dropped), and three sentences carried over from the seed renders' lessons or added for this revision:

- *The right drawer is only slightly wider than the left, about 55% of the apron width against 45%.*
- *The top is a separate thin board that overhangs the side panels by about 1/2 in at each end, and at the front its edge is flush with the drawer fronts, with no front overhang.*
- *Below the apron the knee space is completely open, with no rail, stretcher or back panel.*

### Batch 1: A, B (three-quarter)

Job `01a246b7-95e1-7b11-9900-b0cb12071e0f`.

> Photorealistic studio product visualization of a premium MODERNCRE8VE slab-side vanity / desk. Compact vanity / dressing table: a thin top on two full-height slab side panels, two handle-free drawers side by side in a shallow apron (the right one larger), open knee space for a low stool. Primary wood: Light natural white oak. Finish: Matte clear finish. Exactly 2 drawers side by side in the apron, the rightmost one widest; flat slab drawer fronts with no hardware. The right drawer is only slightly wider than the left, about 55% of the apron width against 45%. Study envelope 42 in wide, 20 1/2 in deep, 30 in worktop height. Thin top on two full-height solid side panels that reach the floor, no legs, 4 1/2 in apron, open knee space about 24 1/2 in high. The top is a separate thin board that overhangs the side panels by about 1/2 in at each end, and at the front its edge is flush with the drawer fronts, with no front overhang. Below the apron the knee space is completely open, with no rail, stretcher or back panel. Warm neutral seamless background, physically plausible oak grain, soft daylight, three-quarter front view, full piece in frame. No text, labels, props covering the piece or watermark. Concept visualization only; no dimensional accuracy claim.

### Batch 2: C, D (front)

Job `01a246b7-9580-7171-9043-0b747fd4ff8e`. Batch 1 text with the camera phrase (*three-quarter front view, full piece in frame*) replaced by: *Straight-on front elevation view, camera centred on the piece at mid height, the front face parallel to the picture plane, no perspective on the sides, full piece in frame.*

### Batch 3: E, F (front, retry without the rail)

Job `01a246bb-5eb8-7ed0-b93b-cfabbe05cd4e`. Batch 2 text with the sentence *Below the apron the knee space is completely open, with no rail, stretcher or back panel.* replaced by:

> The two drawer fronts sit inset between the two side panels, flush with the front edges of the side panels, which stay visible as vertical strips at each end. The front of the apron consists only of the two drawer fronts: they run from directly under the top down to the bottom edge of the apron, and the bottom edge of the drawer fronts is the lowest edge of the apron. Directly beneath the drawer fronts there is only empty air, and the plain background is visible through the whole knee space from the drawer fronts down to the floor, between the two side panels.

## What the prompts taught

- The flush-front, end-overhang sentence worked in all four.
- "No rail, stretcher or back panel" still does not remove the rail below the fronts, as with the seed renders.
- The 55% / 45% sentence held in the front views and not in the three-quarter views.
- Describing what is under the fronts (empty air, background visible) without the word "rail" removed the rail in one of two images (E); F kept one, set back.
- The inset-fronts sentence worked in both retries.
- No single image has all of: no rail, 55 / 45 drawers, fronts tight under the top.
