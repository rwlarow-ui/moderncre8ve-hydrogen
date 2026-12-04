# Bed concept renders — 2026-12-04

**Concept visualization only.** These are AI images made from a text prompt. They are not product photos and they do not match the model's dimensions. Do not use them on the storefront, in Shopify or in marketing.

- **Concept:** the `bed` form's seed (queen, light natural white oak), saved as `oak-platform-bed-with-floating-nightstands-ae25d437` r1. `concept-r1.json` is its portable export: import it at `/ops/design` or with the `import_concept` MCP tool.
- **Model:** fal `google/nano-banana-2.1`, 4:3, 2K, two images per batch. Estimated about $0.07 per image.
- **Files:** JPEG (quality 90) at the original 2400 × 1792. The PNG originals were not kept.

## Review against the model

Model values: frame 63 1/8 × 81 5/8 in (1604 × 2072 mm), rails 7 in (180 mm) tall with 4 3/4 in (120 mm) clear under them, corner legs inset 6 in (150 mm) from head and foot and splayed 8° to the sides, headboard panel 114 1/8 in (2900 mm) wide and centred, two floating nightstands on the panel with about 4 1/4 in (108 mm) of panel outside each, one plain drawer each with the grip under the front.

| File | Batch | Result |
|---|---|---|
| `a-three-quarter.jpg` | 1 | Close in look. Rails too thin, legs too tall and at the corners, notch cut in the drawer fronts, right nightstand at the panel's edge |
| `b-three-quarter.jpg` | 1 | **Fails.** Headboard shifted right; left nightstand is off the panel |
| `c-three-quarter-tightened.jpg` | 2 | Rails, leg height and plain drawer fronts fixed. Headboard runs left only; right nightstand hangs past the panel; one bolster instead of pillows; legs at the corners |
| `d-three-quarter-tightened.jpg` | 2 | Same fixes and same headboard fault as C. Best three-quarter view for the look of the rail box and legs |
| `e-front.jpg` | 3 | **Closest overall.** Headboard centred, both nightstands on the panel, deep rails, short legs, plain fronts. Nightstands sit at the panel's ends instead of inside them; front legs are corner posts the full height of the rail, not stubs under it |
| `f-front.jpg` | 3 | Headboard and nightstands as E. Rails thinner and legs taller than the model |

None of the six shows the legs inset from the head and foot, and none shows the 8° splay correctly.

## Prompts

### Batch 1 (job `01a241e5-19b7-7fc2-a9dd-6f02000b700e`): A, B

The `build_render_prompt` text for r1, unchanged:

> Photorealistic interior product visualization of a premium MODERNCRE8VE platform bed with floating nightstands. Queen platform bed in the MODERNCRE8VE Japandi line. A low rail-box platform on splayed tapered legs, the deck flush with the rails and a slim reveal around the mattress. A wide wall-hung headboard panel runs past the bed and carries two floating one-drawer nightstands, handle-free with a finger grip under each front. Primary wood: Light natural white oak. Finish: Matte clear finish — sample pending. Low rail-box platform 63 in wide and 81 1/2 in long, deck 12 in above the floor, on six slim legs tapering toward the floor, the four corner legs splayed 8° outward to the sides and the two centre legs straight; the mattress sits on the platform with a 1 1/2 in wood reveal at the sides and foot, plain white bedding. Behind it a single wide wood headboard panel 114 in wide hangs on the wall from 6 in to 43 1/2 in above the floor. Exactly 2 floating nightstands, one each side, mounted on the headboard panel with no legs, each 19 in wide with exactly 1 handle-free drawer. Calm neutral bedroom, warm daylight, three-quarter view from the foot, whole bed and both nightstands in frame. No text, labels or watermark. Concept visualization only; no dimensional accuracy claim.

### Batch 2 (job `01a241e6-7c54-7093-bfee-9396c440dd59`): C, D

Batch 1 text plus:

- After the bedding sentence: *The platform side rails are deep, plain boards 7 in tall, visibly taller than the gap beneath them. The legs are short stubs: only 4 3/4 in of leg shows between the underside of the rails and the floor, so the bed sits low and heavy. The corner legs are not at the corners: each is set 6 in in from the head end or the foot end of the frame, tucked under the side rail with its outer face flush with the rail, so the rail box overhangs the legs at the head and foot.*
- After the headboard sentence: *The headboard panel is centred exactly on the bed and extends about 25 in beyond the bed frame on both the left and the right, the same amount each side.*
- After the nightstand sentence: *Each nightstand is fixed entirely within the face of the headboard panel, with panel visible above, below and on the outer side of it, a small gap between it and the bed frame, and clear floor underneath. Each drawer front is a completely plain flat rectangle with no notch, cut-out, groove, knob or pull; it is opened by a hidden finger grip on its underside.*

### Batch 3 (job `01a241e9-7db4-73f0-9928-60c2b31218f6`): E, F

Batch 2 text with these changes:

- Bedding: *plain white bedding with two pillows.*
- The leg-inset sentence replaced by: *Seen from the foot, the two front legs sit under the left and right ends of the foot rail, their outer faces flush with the sides of the frame, leaning only slightly outward to the left and right.*
- The camera sentence replaced by: *Calm neutral bedroom, warm daylight. Straight-on front elevation view from the foot of the bed, camera centred on the bed's centreline at about mattress height, perfectly symmetrical composition, the back wall parallel to the picture plane, the whole width of the headboard panel and both nightstands in frame with wall visible beyond both ends of the panel.*

## What the prompts taught

- A three-quarter view crops the far side of a wide headboard; a front view is needed to show the panel and both nightstands correctly.
- Stating rail height against the gap under it ("visibly taller than the gap beneath") fixed the proportions. Bare inch values did not.
- "Handle-free" alone produces a finger notch. Say the front is a plain rectangle with no cut-out.
- Leg inset and a small sideways splay were not achieved in any batch.
