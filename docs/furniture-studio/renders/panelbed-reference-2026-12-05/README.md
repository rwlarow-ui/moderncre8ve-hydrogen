# Bosco bed renders from product photos — 2026-12-05

**Concept visualization only.** These are AI images. They are not product photos and they do not match the model's dimensions. Do not use them on the storefront, in Shopify or in marketing.

They replace the [text-only set](../panelbed-seed-2026-12-05/README.md) as the Bosco's reference renders. The owner flagged that set as incorrect: every take drew a low stretcher between the legs and along the side, and sat the mattress on top of the rails.

- **Source:** three photos from the live Shopify product "The Bosco: Walnut Mid Century Modern Bed" (`bosco-walnut-mid-century-modern-bed-handmade`), sent to fal as reference images with the owner's go-ahead: `img_1101-sw.jpg` (three-quarter), `img_1108-sw.jpg` (front), `img_1087-sw.jpg` (front with pillows), each at width 1400.
- **Model:** fal `google/nano-banana-2.1/edit`, 4:3, 2K, two images per job, one job per view: 4 images.
- **Files:** all four takes, JPEG at the original 2400 × 1792.
- **Size shown:** the photographed bed is a king. The `panelbed` seed is a queen, so these show the bed as built, not the seed's proportions.

## Review against the photos

| File | Result |
|---|---|
| `a-three-quarter.jpg` | **Closest three-quarter view.** Mattress down inside the mitred rail box, apron tight under the rail between splayed tapered legs, leaning solid headboard with end stiles, nightstands with a notched drawer over an open cubby and a round cable hole |
| `b-three-quarter.jpg` | As A, with the mattress standing higher above the rails than photographed |
| `c-front.jpg` | **Closest front view.** Matches the front product photo; cable holes in both nightstands |
| `d-front.jpg` | As C from a higher camera, so it reads less as an elevation |

Not checked: the head-end legs and the back of the headboard, which no take shows.

## What the photos say about the model

The photos agree with the `panelbed` form: a stretcher (apron) tight under the foot rail between the legs, nothing low between them, the mattress inside the rail box, the headboard between end stiles. The earlier renders were wrong, not the model. The round cable hole in the back of each nightstand's open cubby was missing from the model when these were made; it has since been added (1 3/4 in (44 mm), centred in the open shelf).

## Prompts

### Three-quarter: job `01a246a5-3099-7a41-b71f-c133d0d3c53e`

> The three reference photos show one real piece of furniture: a solid walnut platform bed with two matching walnut nightstands. Produce a new photoreal studio product photograph of exactly this bed and these nightstands, seen from a three-quarter view from the foot-left corner at standing eye height, so the foot rail, the left side rail and the whole headboard face are visible. Reproduce the construction exactly as photographed: a low mitred rail box about 6 1/2 in tall with the mattress sitting down inside it; four short tapered legs at the corners, splayed outward, with a slim apron tight under the rail box set back from its face and NO low stretcher near the floor; a solid flat walnut headboard panel leaning back about 10 degrees, slightly narrower than the frame, with a narrow vertical end stile on each side; one nightstand on each side of the headboard, each a small walnut box with one flush drawer with a shallow finger notch at its top edge over an open cubby with a round cable hole in the back panel, on four short splayed tapered legs. Clear oil finish, natural walnut grain. Plain white fitted mattress cover only; no pillows, no props, no decor, no plant, no vase, nothing on the nightstands. Seamless white studio backdrop and floor, soft even daylight, soft contact shadows. Do not add or remove any furniture parts.

### Front: job `01a246a5-3010-7702-b56d-797716a11faf`

The same text with the camera phrase replaced by *in a straight-on front elevation from the foot of the bed, camera centred and level at about mattress height, the whole set symmetrical in frame*, and the front photo listed first.

## What this taught

- Reference photos fixed what three rounds of wording did not: the apron position and the mattress inside the rails came out right in all four takes.
- With one inch value in the prompt, no take drew dimension lines.
