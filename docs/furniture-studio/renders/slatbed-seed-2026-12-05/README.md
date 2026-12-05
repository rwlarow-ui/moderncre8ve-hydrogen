# Warwick bed concept renders — 2026-12-05

**Concept visualization only.** These are AI images made from a text prompt. They are not product photos and they do not match the model's dimensions. Do not use them on the storefront, in Shopify or in marketing.

- **Concept:** the `slatbed` form's seed (Warwick bed, queen, solid American black walnut), not saved as a revision. `concept-seed.json` is its portable export: import it at `/ops/design` or with the `import_concept` MCP tool.
- **Model:** fal `google/nano-banana-2.1`, 4:3, 2K, three images per job, two jobs per view: six takes of each view, 12 images. Estimated about $0.07 per image.
- **Files:** two takes of each view, JPEG (quality 88) at the original 2400 × 1792. `all-six-three-quarter.jpg` and `all-six-front.jpg` are contact sheets of every take; the other originals were not kept.

## Review against the model

Model values: 64 in (1626 mm) wide, 86 in (2184 mm) long, headboard top 37 in (940 mm); rails 5 in (127 mm) tall, top edge 15 in (381 mm) above the floor with 10 in (254 mm) clear beneath, mattress down inside the rails; headboard of a top rail over 10 pitched slats, each one length through a thinner centre post, leaning back 10°; three board posts from the floor to the headboard top; one raked board leg outside each side rail about 6 in (156 mm) in from the foot, 1 in (25 mm) thick; no drawers.

| File | Sheet take | Result |
|---|---|---|
| `a-three-quarter.jpg` | q5 | **Closest three-quarter view.** Leaning louvred headboard on corner posts with a centre post, raked board leg on the side rail near the foot, open floor. The mattress sits on top of the rails instead of down inside them; slat count not checked |
| `b-three-quarter.jpg` | q4 | As A, with a shorter headboard and a nightstand each side that the prompt did not ask for |
| `c-front.jpg` | f3 | **Closest front view.** The only front take with the foot legs thin and upright from the front. The headboard shows no lean and reads as a framed panel; the legs sit under the rail, not on its outside face |
| `d-front.jpg` | f5 | Good headboard, but the foot legs are wide boards splayed out to the sides, as in f1, f2, f4 and f6 |

All twelve takes put the mattress on top of the rails, and all draw the slats as two runs meeting at the centre post rather than one length passing through it.

## Prompts

### Three-quarter: jobs `01a2468a-81ca-7c50-9f1e-a59630a9adfc` (q1 to q3), `01a2468a-81d2-72b2-8efd-8072b54d9bce` (q4 to q6)

The `renderPrompt` text for the seed, unchanged:

> Photorealistic interior product visualization of a premium MODERNCRE8VE platform bed with a slatted headboard. The Warwick: a Scandinavian MODERNCRE8VE platform bed in solid walnut. A low rail box holds the mattress on bed slats. At the head, three flat board posts rise from the floor to the top of a louvred headboard that leans gently back: a top rail over angled slats that run the full width with open gaps. Two raked board legs on the outside of the rails near the foot, open space under the bed. Primary wood: Solid American black walnut. Finish: Hand-rubbed oil finish. Bed 64 in wide and 86 in long overall, headboard top 37 in above the floor. A plain rail box of boards 5 in tall, its top edge 15 in above the floor with 10 in of open space beneath; the mattress sits down inside the rails, plain white bedding. The headboard is an open louvre: a top rail over exactly 10 slim angled slats, each one long piece running the full width, open gaps between them with the wall visible through; the whole headboard leans back about 10°. Exactly three flat board posts carry it, one at each head corner and a thinner one at the centre, each from the floor to the top of the headboard: edge-on from the foot, 4 1/2 in wide from the side at the rails, narrowing toward the floor and the top. No legs under the foot corners: one flat board leg is fixed to the outside face of each side rail about 6 in in from the foot end, thin from the front, 4 in wide at the rail and narrower at the floor, raked so its foot sits nearer the foot of the bed. Open floor under the bed, no drawers. Calm neutral bedroom, warm daylight, three-quarter view from the foot, whole bed in frame. No text, labels or watermark. Concept visualization only; no dimensional accuracy claim.

### Front: jobs `01a2468a-81a8-7151-8605-f76aa12e326b` (f1 to f3), `01a2468a-81c8-7381-ae10-3098349e0d39` (f4 to f6)

The same text with the camera phrase *three-quarter view from the foot, whole bed in frame* replaced by *straight-on front view from the foot of the bed at mattress height, the headboard square to the camera, whole bed in frame*.

## What the prompts taught

- "Raked so its foot sits nearer the foot of the bed" reads as a sideways splay from the front: five of six front takes splayed the legs out to the sides. For a front view, say the legs are plumb and edge-on from the front.
- "The mattress sits down inside the rails" did not hold in any take. Say how much of the mattress shows above the rail top.
- Random bedroom props (nightstands, lamps) appear unless the prompt says no other furniture.
