# Bosco bed concept renders — 2026-12-05

**Superseded:** the owner flagged these as incorrect (low stretchers, mattress on top of the rails). Use the [set made from the product photos](../panelbed-reference-2026-12-05/README.md) instead.

**Concept visualization only.** These are AI images made from a text prompt. They are not product photos and they do not match the model's dimensions. Do not use them on the storefront, in Shopify or in marketing.

- **Concept:** the `panelbed` form's seed (Bosco bed with side tables, queen, solid American black walnut), not saved as a revision. `concept-seed.json` is its portable export: import it at `/ops/design` or with the `import_concept` MCP tool.
- **Model:** fal `google/nano-banana-2.1`, 4:3, 2K, three images per job, two jobs per view: six takes of each view, 12 images. Estimated about $0.07 per image.
- **Files:** two takes of each view, JPEG (quality 88) at the original 2400 × 1792. `all-six-three-quarter.jpg` and `all-six-front.jpg` are contact sheets of every take; the other originals were not kept.

## Review against the model

Model values: bed 64 in (1626 mm) wide, 88 1/4 in (2241 mm) long, headboard top 36 in (914 mm); rails 6 5/8 in (168 mm) tall, top edge 13 5/8 in (346 mm) above the floor with 7 in (178 mm) clear beneath, mattress 4 in (102 mm) down inside the rails; one solid headboard panel leaning back 10°, 2 3/4 in (70 mm) thick at the rails thinning to 1 1/8 in (29 mm); two tapered legs splayed 6.5° to the sides under a stretcher tight under the rails, at the foot and at the head; two freestanding nightstands 16 9/16 W × 15 7/8 D × 24 7/8 H in (421 × 403 × 632 mm), one drawer with a finger notch over an open shelf.

| File | Sheet take | Result |
|---|---|---|
| `a-three-quarter.jpg` | q6 | **Closest three-quarter view.** Solid leaning panel headboard, splayed tapered legs, two one-drawer nightstands with a notch pull over an open shelf. The foot stretcher sits low between the legs instead of tight under the rail, a second stretcher runs along the side, and the mattress sits on top of the rails |
| `b-three-quarter.jpg` | q3 | As A, with the nightstands larger than the model's |
| `c-front.jpg` | f6 | **Closest front view.** Panel headboard between two end stiles (as the owner's 3D model draws it), splayed legs, both nightstands. Stretcher low, as in A |
| `d-front.jpg` | f4 | As C, with a wider leg splay and props on the nightstand shelves |

Rejected: q2, q4, q5, f1 and f2 came back with dimension lines and inch labels drawn on the image, despite "No text, labels or watermark". f5 has straight legs.

## Prompts

### Three-quarter: jobs `01a2468a-828d-75f3-8e1c-31da428e878f` (q1 to q3), `01a2468a-829c-7283-9519-d36fc5f621b0` (q4 to q6)

The `renderPrompt` text for the seed, unchanged:

> Photorealistic interior product visualization of a premium MODERNCRE8VE bed with a solid panel headboard. The Bosco: a mid-century modern MODERNCRE8VE bed in solid walnut. The mattress sits down inside a plain rail box. The headboard is one solid walnut panel that leans gently back and thins toward its top edge. Tapered legs splay out to the sides under a straight stretcher at the foot and the head. Primary wood: Solid American black walnut. Finish: Three-part oil and wax finish. Bed 64 in wide and 88 in long overall, headboard top 36 in above the floor. A plain rail box of boards 6 1/2 in tall, its top edge 13 1/2 in above the floor with 7 in of open space beneath; the mattress sits down inside the rails, plain white bedding. The headboard is one solid flat wood panel as wide as the mattress with continuous horizontal grain, no slats, no upholstery and no gaps, leaning back about 10°, thick where it meets the rails and thinning to a slim top edge. Exactly four bed legs, one near each corner under the rails, each 2 in thick, slightly tapered toward the floor and splayed out to the sides, the two at the foot joined by a straight stretcher tight under the foot rail. Exactly 2 matching freestanding nightstands stand beside the head of the bed, one each side, not attached to it: a small plain square case 16 1/2 in wide, 16 in deep and 25 in tall overall, with exactly 1 flat drawer at the top over 1 open shelf, a small finger notch in the top edge of the drawer front and no other hardware, on four short tapered legs splayed out to the sides. Calm neutral bedroom, warm daylight, three-quarter view from the foot, whole bed and nightstands in frame. No text, labels or watermark. Concept visualization only; no dimensional accuracy claim.

### Front: jobs `01a2468a-827f-7512-bcf5-e08912a3a6bf` (f1 to f3), `01a2468a-8286-7c41-9522-0761010b6e88` (f4 to f6)

The same text with the camera phrase *three-quarter view from the foot, whole bed and nightstands in frame* replaced by *straight-on front view from the foot of the bed at mattress height, the headboard square to the camera, whole bed and both nightstands in frame*.

## What the prompts taught

- A prompt dense with inch values invites a dimensioned drawing: 5 of 12 takes drew the dimensions on the image. The Warwick prompt, with fewer numbers, drew none. Cut the nightstand's three sizes to one, or state proportions instead.
- "Stretcher tight under the foot rail" came out as a low stretcher between the legs in every take. Say it touches the underside of the rail with no gap.
- "Sits down inside the rails" did not hold, as on the Warwick.
