# Slab-side vanity, 42 × 20 5/8 in, Blum undermount — 2026-12-05

**Current slab-side vanity (owner, 2026-12-06): revision 3 below.** It supersedes
the 42 × 17 in side-mount lineage, `arched-mirror-oak-vanity-idea-fbad2d96`
revision 4, which is retired: its build-pack zip
(`arched-mirror-oak-vanity-idea-r4-build-pack.zip`) was unlinked from
`/ops/design` and moved to the Drive trash on 2026-12-06, and that concept is
not continued. To
revise the vanity, `import_concept` `concept-r3.json` here (ADR-0013).

**Concept study, not for manufacture.** Owner revision of the `apron` form's seed
(slab-side oak vanity). `concept-r3.json` is the current revision's portable
export: import it at `/ops/design` or with the `import_concept` MCP tool.
`concept-r1.json` and `concept-r2.json` are the earlier revisions, kept for the
record.

**Revision 3 (current): all 3/4 in plywood.** The build pack is in
`build-pack-r3/`:

| File | What it is |
|---|---|
| `cut-sheet.html` | Printable build pack (Letter landscape, print at 100%) |
| `cut-list.csv` | Lettered cut list, inches (exact and nearest 1/16) and mm |
| `ply-3-4-sheet-1.dxf` | CNC nest of every plywood part on one 48 × 96 in sheet of 3/4 in ply. Net part outlines, inches |
| `luan-sheet-1.dxf` | CNC nest of the two 1/4 in drawer bottoms on a 24 × 48 in sheet |
| `assembly.glb` | 3D assembly (carcass, drawer boxes, placeholder runners), mm |
| `assembly.json` | The same assembly as named boxes, mm |

`build-pack-r2/` is the same set for revision 2, which used 22, 20 and 25 mm
stock and so needed three plywood sheets.

## Revision 3 against revision 2

The owner asked for 3/4 in plywood throughout. Top, slab sides, deck, rear
rail, divider and drawer fronts are all 3/4 in (19.05 mm); nothing else in the
parameters changed, and the overall size is the same.

| | Revision 2 | Revision 3 |
|---|---|---|
| Top | 7/8 in (22 mm) | 3/4 in (19.05 mm) |
| Slab sides | 1 in (25 mm) | 3/4 in (19.05 mm) |
| Deck, rail, divider, fronts | 13/16 in (20 mm) | 3/4 in (19.05 mm) |
| Plywood sheets (48 × 96 in) | 3, one per thickness | 1 |
| Inside depth for the runners | 483.9 mm, 5/32 in (3.9 mm) over Blum's minimum | 485.8 mm, 1/4 in (5.8 mm) over |
| Drawer 1 opening W × H | 17 1/8 × 3 15/16 in (435.1 × 100 mm) | 17 3/8 × 4 in (440.8 × 101 mm) |
| Drawer 2 (lead) opening W × H | 20 15/16 × 3 15/16 in (531.7 × 100 mm) | 21 3/16 × 4 in (538.8 × 101 mm) |
| Drawer 1 box W × D × H | 16.475 × 18 × 3 in (418.5 × 457 × 76 mm) | 16.702 × 18 × 3 in (424.2 × 457 × 76 mm) |
| Drawer 2 (lead) box W × D × H | 20.281 × 18 × 3 in (515.1 × 457 × 76 mm) | 20.559 × 18 × 3 in (522.2 × 457 × 76 mm) |
| Knee opening | 38 7/8 in wide, 24 5/16 in clear (986.8 × 618 mm) | 39 5/16 in wide, 24 7/16 in clear (998.7 × 621 mm) |

Cost estimate unchanged at $2,156: the model's allowances do not follow sheet
thickness or sheet count.

## Revision 2 against the seed

| | Seed | Revision 2 |
|---|---|---|
| Overall width | 41 5/16 in (1050 mm) | 42 in (1066.8 mm) |
| Overall depth | 17 11/16 in (450 mm) | 20 5/8 in (523.9 mm) |
| Top overhang at the ends | 9/16 in (15 mm) | 9/16 in (15 mm) |
| Top overhang at the front | 9/16 in (15 mm) | None: top flush with the drawer fronts |
| Runners | Side-mount study allowance | 18 in (457 mm) Blum TANDEM plus BLUMOTION 563H undermount |

Unchanged: 29 15/16 in (760 mm) high, 7/8 in (22 mm) top, 1 in (25 mm) slab
sides, 4 3/4 in (120 mm) apron, 13/16 in (20 mm) deck, rail and fronts, 2
handle-free drawers with the right one 55% of the width, light natural white
oak, matte clear finish.

## Depth and the runners

The owner asked for 20 in deep with 18 in Blum undermounts. Blum's 563H sheet
gives a minimum inside cabinet depth of 18 29/32 in (480 mm) for an 18 in
(457 mm) drawer, and 20 in overall with the seed's overhang leaves 17 13/16 in
(453 mm) behind the drawer front. The owner chose to keep the 18 in runners and
drop the front overhang.

- Revision 1 was 20 1/2 in deep: 480.7 mm inside, 0.7 mm over the minimum.
- Revision 2 is 20 5/8 in deep: 523.875 − 20 (front) − 20 (rear rail) =
  483.9 mm inside, 5/32 in (3.9 mm) over the minimum. With 3/4 in (19.05 mm)
  sheet for the fronts and rail it is 1/4 in (5.8 mm).

## Drawers in revision 2 (from the build pack)

| Drawer | Opening W × H | Box W × D × H |
|---|---|---|
| 1 | 17 1/8 × 3 15/16 in (435.1 × 100 mm) | 16.475 × 18 × 3 in (418.5 × 457 × 76 mm) |
| 2 (lead) | 20 15/16 × 3 15/16 in (531.7 × 100 mm) | 20.281 × 18 × 3 in (515.1 × 457 × 76 mm) |

Box widths are for 1/2 in (12.7 mm) sides: inside drawer width = opening −
42 mm. The boxes sit 9/16 in (14 mm) above the deck with the bottom recessed
1/2 in (13 mm). Knee opening 38 7/8 in (986.8 mm) wide, 24 5/16 in (618 mm)
clear height. Cost estimate $2,156 (the allowances do not scale with size).

## Open items before cutting

- Measure the actual drawer side stock and recalculate the box width if it is
  not 1/2 in. Confirm the rear notch, hook bores and locking devices against
  Blum's current drawing.
- Revision 3 assumes the sheet measures a true 3/4 in (19.05 mm). Nominal 3/4
  plywood is often 23/32 in (18.3 mm): measure the sheet, and if it is thinner
  set `top`, `side` and `rail` to the measured value and export again.
- Concept renders: [renders-r2](renders-r2/README.md). The first four show a rail below the drawer fronts that the model does not have; the retry `e-front.jpg` has none.

Source for the runner data: Blum, Inc., TANDEM plus BLUMOTION 563H specification
sheet (2017), "Drawer and Cabinet Specifications".
