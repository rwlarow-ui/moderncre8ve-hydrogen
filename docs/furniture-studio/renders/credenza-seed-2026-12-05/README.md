# Haven credenza concept renders — 2026-12-05

**Concept visualization only.** These are AI images made from a text prompt. They are not product photos and they do not match the model's dimensions. Do not use them on the storefront, in Shopify or in marketing.

- **Concept:** the `credenza` form's seed (Haven credenza, solid American black walnut), not saved as a revision. `concept-seed.json` is its portable export: import it at `/ops/design` or with the `import_concept` MCP tool.
- **Model:** fal `google/nano-banana-2.1`, 4:3, 2K, two images per batch. Estimated about $0.07 per image.
- **Files:** JPEG as returned by fal, 2400 × 1792.

## Review against the model

Model values: 72 in (1829 mm) wide, 20 in (508 mm) deep, 36 in (914 mm) tall; case 20 in (508 mm) tall, raised 16 in (406 mm) off the floor; 4 equal slab doors, each with one small wood pull set flush into its face; four flat board legs about 6 in (152 mm) wide under the case tapering to 1 1/2 in (38 mm) at the floor, set 12 in (305 mm) in from the ends and leaning outward 28°, joined by a rail under the case.

| File | Result |
|---|---|
| `a-three-quarter.jpg` | **Closest three-quarter view.** 4 equal slab doors, walnut, splayed tapered legs set in from the ends, rail under the case. Pulls are open slots cut through the doors instead of wood pulls set flush; the case is taller and the legs shorter than 20 in over 16 in; the legs are square tapered sticks, not flat boards |
| `b-three-quarter.jpg` | As A, with the doors set inside a face-frame edge instead of covering the case |
| `c-front.jpg` | **Closest front view.** 4 equal slab doors, splayed legs, rail under the case. Slot pulls, a tall case on short legs and stick legs, as in A |
| `d-front.jpg` | As C, on a concrete floor instead of a seamless background, with a wider case edge around the doors |

All four pair the pulls at the meeting edges of each door pair, which matches doors hinged at the outside of each pair.

## Prompts

### Batch 1: A, B (three-quarter)

Job `01a243f8-4955-7180-b8e7-79f46d26a7ff`. The `build_render_prompt` text for the seed, with the camera phrase *straight-on front view at case height* replaced by *three-quarter front view*.

### Batch 2: C, D (front)

Job `01a243f8-4956-7891-99d6-e86a061cbd44`. The `build_render_prompt` text for the seed, unchanged:

> Photorealistic studio product visualization of a premium MODERNCRE8VE credenza. The Haven: a mid-century modern MODERNCRE8VE credenza in solid walnut, 72 in long. A plain rectangular case with four flush slab doors and a small integrated wood pull routed into each door near its opening edge, on a low base of four tapered board legs that lean outward toward the ends, joined by a rail under the case. Two bays of drawers and two of adjustable shelves inside. Primary wood: Solid American black walnut. Finish: Hand-rubbed oil finish. Credenza 72 in wide, 20 in deep and 36 in tall overall: a plain rectangular case 20 in tall, clearly longer than it is high, raised 16 in off the floor. The front is exactly 4 flat slab doors side by side, all the same width, covering the whole case with thin even gaps and continuous horizontal grain; no drawers show on the outside. Each door has one small vertical wood pull set flush into its face near the top of its opening edge. The base is four flat board legs set well in from the ends, each about 6 in wide under the case and tapering to 1 1/2 in at the floor, leaning outward toward the ends of the credenza by about 28°, joined by a straight rail tight under the case. Warm neutral seamless background, soft daylight, straight-on front view at case height, full piece in frame. No text, labels, props covering the piece or watermark. Concept visualization only; no dimensional accuracy claim.

## What the prompts taught

- "Pull set flush into its face" produces an open slot. Say the pull is a solid strip of wood and that nothing is cut through the door.
- Giving the case height and the height off the floor as bare inch values did not hold the 20 in over 16 in proportion; state it as a comparison, as the bed prompts did for rail height.
- "Flat board legs" still came out as square tapered sticks.
