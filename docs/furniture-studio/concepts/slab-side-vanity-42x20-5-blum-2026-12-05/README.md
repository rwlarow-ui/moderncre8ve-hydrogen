# Slab-side vanity, 42 × 20 5/8 in, Blum undermount — 2026-12-05

**Concept study, not for manufacture.** Owner revision of the `apron` form's seed
(slab-side oak vanity). `concept-r2.json` is the current revision's portable
export: import it at `/ops/design` or with the `import_concept` MCP tool.
`concept-r1.json` is the first revision, kept for the record.

The revision 2 build pack is in `build-pack-r2/`:

| File | What it is |
|---|---|
| `cut-sheet.html` | Printable build pack (Letter landscape, print at 100%) |
| `cut-list.csv` | Lettered cut list, inches (exact and nearest 1/16) and mm |
| `ply-22mm-sheet-1.dxf`, `ply-20mm-sheet-1.dxf`, `ply-25mm-sheet-1.dxf` | CNC nests, one 48 × 96 in sheet per plywood thickness (top, deck / rail / fronts / divider, slab sides). Net part outlines, inches |
| `luan-sheet-1.dxf` | CNC nest of the two 1/4 in drawer bottoms on a 24 × 48 in sheet |
| `assembly.glb` | 3D assembly (carcass, drawer boxes, placeholder runners), mm |
| `assembly.json` | The same assembly as named boxes, mm |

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

## Drawers (from the build pack)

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
- The model uses 20, 22 and 25 mm stock, which are not shop sheet thicknesses.
  Decide the real sheet goods before nesting.
- Concept renders: [renders-r2](renders-r2/README.md). The first four show a rail below the drawer fronts that the model does not have; the retry `e-front.jpg` has none.

Source for the runner data: Blum, Inc., TANDEM plus BLUMOTION 563H specification
sheet (2017), "Drawer and Cabinet Specifications".
