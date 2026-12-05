# Faceted cabinet concept renders — 2026-12-04

**Concept visualization only.** These are AI images made from a text prompt. They are not product photos and they do not match the model's dimensions. Do not use them on the storefront, in Shopify or in marketing.

- **Concept:** the `faceted` form's seed (faceted-front oak cabinet, light natural white oak), saved as `faceted-front-oak-cabinet-b4641f1e` r1. `concept-r1.json` is its portable export: import it at `/ops/design` or with the `import_concept` MCP tool.
- **Model:** fal `google/nano-banana-2.1`, 4:3, 2K, one batch of two images. Estimated about $0.07 per image.
- **Files:** JPEG as returned by fal, 2400 × 1792.

## Review against the model

Model values: 36 in (914 mm) wide, 18 in (457 mm) deep, 64 in (1626 mm) tall on a 13 in (330 mm) stand of two tapered slab ends; 2 handle-free doors covering the case, each carved into 4 facet columns about 4 7/16 in (113 mm) wide that run the full door height and meet in a V at the centre, up to 1/2 in (12.7 mm) deep.

| File | Result |
|---|---|
| `a-three-quarter.jpg` | 2 handle-free doors, 4 columns each, slab-end stand. Doors are inset in a face frame instead of covering the case, and the facets break into upper and lower halves instead of running the full height |
| `b-three-quarter.jpg` | **Closest.** 2 handle-free doors, 4 columns each, tapered slab-end stand, raking light. Facets break into upper and lower halves as in A, a thin case edge still shows around the doors, and the case reads shorter than 64 in |

## Prompt

Job `01a2437e-244f-7df3-b8dd-af34f316cb0b`. The `build_render_prompt` text for r1, unchanged:

> Photorealistic studio product visualization of a premium MODERNCRE8VE tall cabinet with a faceted front. Tall MODERNCRE8VE cabinet, 64 in overall. A plain oak case on a low stand of two tapered slab ends, and a pair of handle-free, push-to-open doors whose faces are CNC-carved into long triangular facets that meet in a V at the centre and catch the light at different angles. Adjustable shelves inside. Primary wood: Light natural white oak. Finish: Matte clear finish — sample pending. Cabinet 36 in wide, 18 in deep and 64 in tall overall: a plain square case on a low stand 13 in high, two slab ends tapering toward the floor joined by a recessed rail. The front is exactly 2 handle-free doors side by side, push to open with no hardware, covering the whole case; their faces are carved into a relief of long, thin triangular facets, 4 columns across each door with diagonal folds mirrored about the centre so the facets meet in a V, up to 1/2 in deep, each facet a flat plane at its own angle catching the light differently. Facet columns about 4 1/2 in wide. Warm neutral seamless background, soft raking daylight from one side to show the facets, three-quarter front view, full piece in frame. No text, labels, props covering the piece or watermark. Concept visualization only; no dimensional accuracy claim.
