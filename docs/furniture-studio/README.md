# Furniture Studio — design sketches

Owner sketches for future Furniture Studio forms (`/ops/design`, the
`furniture-studio` MCP server, model in `app/utils/furniture-studio.js`). Decisions,
current status and open items: [ADR-0012](../adr/0012-furniture-studio.md).
How a new idea is taken in and carried through a PR to production, with the
tools each step calls: [workflow.md](workflow.md) ([ADR-0013](../adr/0013-design-idea-intake-and-pr-lifecycle.md)).

Concept renders (fal, concept visualization only) are kept under `renders/`,
one set per form's seed:
[bed](renders/bed-seed-2026-12-04/README.md),
[cabinet vanity](renders/cabinet-seed-2026-12-04/README.md),
[slab-side vanity](renders/apron-seed-2026-12-04/README.md),
[faceted cabinet](renders/faceted-seed-2026-12-04/README.md),
[Haven credenza](renders/credenza-seed-2026-12-05/README.md),
[Warwick bed](renders/slatbed-seed-2026-12-05/README.md),
[Bosco bed](renders/panelbed-seed-2026-12-05/README.md) (text prompt only; superseded),
[Bosco bed from product photos](renders/panelbed-reference-2026-12-05/README.md).

Owner revisions of a seed are kept under `concepts/`:
[slab-side vanity, 42 × 20 5/8 in on Blum undermounts](concepts/slab-side-vanity-42x20-5-blum-2026-12-05/README.md).

Shared 2026-12-02. They are concept sketches, not measured drawings: the only
dimension on any of them is the faceted cabinet's 64 in height (revised from 60 in) and
the 8 in gap note on sketch 09.

The originals came with five `.leo` files (`Angular_DesK2`, `Atomic_credenza`,
`Atomic_table`, `austin_yoshi`, `bar_cart_quattro`). They are raster drawing
files: their readable content is 96 px undo-history thumbnails, with no vector
strokes or dimensions, so they are not kept here. `Atomic_table` (round top on
a tripod base) has no JPG yet.

## Units

Shop-facing output is imperial (owner, 2026-12): build packs, cut sheets,
drawings and render prompts quote inches, and summaries put the metric value
next to it, e.g. `63 1/8 in (1604 mm)`. The parametric model and the CAD
study exports stay in mm.

The `/ops/design` length inputs take inches as well: `2 3/16`, `2-3/16` or
`2.1875` (a trailing `in` or `"` is fine), or `55 mm` for metric. They are
stored as exact mm, so saved concepts, the MCP tools and the exports are
unchanged. Counts and angles keep plain number inputs.

## Apron form: overhang and runners

The slab-side (`apron`) form has two overhangs: `overhang` at the ends and
`frontOverhang` at the front. A concept saved before 2026-12-05 had one value
for both and keeps it.

`undermount` = 1 (Drawer runners → Undermount in `/ops/design`) sizes the
drawers for Blum TANDEM plus BLUMOTION 563H instead of side-mount slides, from
Blum's 2017 specification sheet (`UNDERMOUNT` in the model):

| Drawer length | Minimum inside depth |
|---|---|
| 9 in (229 mm) | 10 15/32 in (266 mm) |
| 12 in (305 mm) | 12 29/32 in (328 mm) |
| 15 in (381 mm) | 15 29/32 in (404 mm) |
| 18 in (457 mm) | 18 29/32 in (480 mm) |
| 21 in (533 mm) | 21 15/16 in (557 mm) |

Inside depth is measured behind the inset drawer front to the rear apron rail.
Inside drawer width is the opening minus 1 21/32 in (42 mm); the box sits
9/16 in (14 mm) above the deck with 9/32 in (7 mm) over it; the bottom is
recessed 1/2 in (13 mm); sides are 5/8 in (16 mm) at most. The studio picks the
longest drawer that fits and warns when the inside depth clears the minimum by
less than 1/8 in (3 mm). The build pack's drawer page lists the rear notch and
the other maker's details to confirm before cutting.

## Apron form: divider trays

`trayRows` and `trayCols` (both 0 by default; 0 in either means no tray) put a
lift-out divider tray in every drawer. A concept saved before 2026-12-07 has no
tray. The tray is 1/4 in ply faced to match the piece: a bottom with four walls
glued on it and a half-lapped divider grid inside. It is 1/16 in clear of the
box sides all round and at most 2 in tall, leaving at least 1/8 in under the
top of the box. The build pack letters the tray parts after the drawer boxes,
nests them on 24 × 48 in panels of 1/4 in ply (`tray-ply-1-4-sheet-N.dxf`),
and gives each drawer's compartment size and divider centres in the notes.

- A compartment under 1 1/2 in (38 mm) either way is an advisory.
- A tray that would be under 1 in tall blocks the concept.
- Not modelled: finger holes, felt lining and dadoes for the divider ends.

## Status

| Form | Sketches | In the studio |
|------|----------|---------------|
| Platform bed with floating nightstands | 12, 13 (also 09, 14, 11) | **Yes** — `bed` form, with a shop build pack |
| Angular desk (splayed A-legs, slotted backboard, cup-hole drawer) | 01, 03, 04 | No — closest is the `apron` form |
| Dresser / vanity under mirror and sconces | 06, 07, 08 | No — closest is the `cabinet` form |
| Atomic credenza (angled door reveals, splayed Y legs) | 02 | No |
| Wing-back dining chair | 17, 19, 20 | No |
| Plywood lounge chair (CNC side profiles) | 18 | No |
| Faceted-front cabinet, 64 in | 16 | **Yes** — `faceted` form (no build pack yet) |
| Bench / table base with Y ends; frame profiles | 15, 10 | No |
| Folding bar cart X-base study | 05 | No |

Forms taken from an existing product instead of a sketch:

| Form | Source | In the studio |
|------|--------|---------------|
| Credenza on a splayed leg base | The Haven credenza (product listing, the owner's dimension sheet, product photo) | **Yes** — `credenza` form (no build pack yet) |
| Slat-headboard platform bed | The Warwick bed (product listing, the owner's GLB model, three product photos) | **Yes** — `slatbed` form (no build pack yet) |
| Panel-headboard bed with nightstands | The Bosco bed with its side tables (product listing, the owner's GLB model) | **Yes** — `panelbed` form (no build pack yet) |
| Frame-top bed with a floating headboard | The Mansfield bed (product listing, the owner's GLB model) | **Yes** — `framebed` form (no build pack yet) |

### Bosco (`panelbed`), added 2026-12-05

Source: the owner's `Bosco Bed with Side Tables.glb` (Google Drive, 59 MB, not
kept in the repo: 55 MB of it is two textures) and the product listing.

The GLB is a king with no real-world unit. Its scale was set from two parts
that land on stock sizes together: the bed slats come out 1 x 4 in and the
legs 2 in thick (the listing's "2 in leg structure") at 1 unit = 28.6 in.

| | Listing (queen) | GLB (king, scaled) | Seed |
|---|---|---|---|
| Width | 64 in | 80 1/16 in (76 in mattress + 2 in each side) | 64 in (1626 mm): 60 in mattress + 2 in each side |
| Headboard top | 36 in | 31 3/16 in | 36 in (914 mm), the listing |
| Length | 85 in | 83 11/16 in, on a box too short for an 80 in mattress | **88 1/4 in (2241 mm)** |
| Rail top / clear under | not given | 13 5/8 in / 7 1/16 in | 13 5/8 in (346 mm) / 7 in (178 mm) |
| Rails | "1 in solid hardwood frame" | 1 7/16 to 1 1/2 in thick, 6 5/8 in tall | 1 1/2 x 6 5/8 in (38 x 168 mm) |
| Headboard | 10° pitch | 10° face, 2 3/4 in thick at the rails thinning to 1 1/8 in | the GLB |
| Nightstand | 17 W x 18 D x 26 H in (its own listing) | 16 9/16 W x 15 7/8 D x 24 7/8 H in, 9/16 in case | the listing: 17 x 18 x 26 in (432 x 457 x 660 mm) |

Open points for the owner:

- **Length.** With an 80 in mattress dropped inside 1 1/2 in rails and a 36 in
  headboard leaning 10° behind it, the bed is 88 1/4 in long, not the
  listing's 85 in. The GLB only reaches 83 11/16 in because its box is shorter
  than the mattress. Confirm the real length, or which of the three gives.
- **Rail thickness.** The listing says 1 in, the GLB draws about 1 1/2 in.
  The seed follows the GLB; `rail` changes it.
- **Headboard end stiles.** The headboard is three parts: the panel with
  its grain running across, and an upright stile capping each end, 1 3/4 in
  (44 mm) wide across the face, the same wedge as the panel and flush with
  both of its faces. The stile width is scaled from the listing photos by
  eye and the joint to the panel is not drawn; confirm both.
- **Simplified from the GLB:** the headboard's curved back is drawn flat;
  the nightstand drawer front is inset between
  the case sides (the GLB laps it over them); the 12 bed slats are spaced
  evenly (the GLB leaves about 7 in open at the head); the slat ledge is a
  separate strip (the GLB draws it as one piece with the rail).
- **Nightstand base and cable hole: from the listing photos, not measured.**
  The GLB draws the nightstands on the bed's slim legs. The photos of the
  nightstand's own listing ("Mid-Century Modern Walnut Nightstand") show two
  trestles of board legs, about 3 3/4 in (95 mm) wide under the case tapering
  to 1 7/8 in (48 mm) at the floor, 1 1/2 in (38 mm) thick, the outside edge
  raked out about 10.5 degrees, with a 2 1/4 in (57 mm) apron pegged between
  each pair. The model follows the photos; the sizes are scaled from them by
  eye. Each back has a 1 3/4 in (44 mm) round cable hole, centred across the
  open shelf and high in it. It is left out when the open shelf is under about
  5 3/4 in (147 mm) tall.
- **Finger notch.** Each drawer front has a scoop cut through its top edge,
  centred: 7 3/4 in (197 mm) wide and 7/8 in (22 mm) deep with rounded ends,
  scaled from the same photos. It is left off a front too narrow for it.
- **Nightstand size.** That listing gives 17 W x 18 D x 26 H in; the GLB gives
  16 9/16 x 15 7/8 x 24 7/8 in. The seed follows the listing (owner's call).
  The legs keep their 7 1/16 in height, so the extra height is in the case,
  and with the drawer front unchanged it goes to the open shelf.
- Costs are placeholders.

## Mattress sizes

Every bed form sizes its frame from the mattress. The studio's "Mattress
size" picker sets one of the standard US sizes (width x length): twin
38 x 75, twin XL 38 x 80, full 54 x 75, queen 60 x 80, king 76 x 80,
California king 72 x 84 in (`MATTRESS_SIZES` in
`app/utils/furniture-studio.js`). Any other size shows an advisory, since
off-the-shelf mattresses and bedding won't fit it.

## Reference models (the owner's GLBs)

Added 2026-12-08. The owner's 12 furniture GLBs from Google Drive ("3d Models,
Moderncre8ve / Robert GLBS", uploaded 2026-12-03; the same files are also in
two "Modelry Models" folders and "Models for Ali") are shown on `/ops/design`
under **Reference models**, below the parametric models. Each card loads its
model on request and gives its size in inches, the dimension that set its
scale, the product listing it was checked against and where the two disagree.

- **Not parametric.** Only the Warwick (`slatbed`), the Bosco (`panelbed`) and
  the Mansfield (`framebed`, 2026-12-08) are forms. The other nine are
  reference only until each one goes through `workflow.md`.
- **Files.** The originals are 47-72 MB (4K textures) and have no real-world
  unit. `scripts/furniture-reference-glb.mjs prepare` scales one to metres
  (`--in-per-unit`), stands it on the floor with its front toward +Z, and
  writes 1024 px WebP textures and meshopt geometry: 0.2-3.4 MB each, 12 MB in
  all, in `app/assets/furniture-studio/reference/`. Records and notes:
  `app/utils/furniture-reference-models.js`; tests:
  `tests/furniture-reference-models.test.mjs`.
- **Scale.** Every file was modelled at its own scale, so each one is set from
  a single dimension: a listing size where the store has one, a 30 in table
  height where it does not, or the file's own metres (Warwick, Table). The
  card says which.
- **Browser.** The meshopt decoder is WebAssembly and GLTFLoader reads
  embedded textures through `blob:` URLs, so `/ops` pages get
  `'wasm-unsafe-eval'` and `blob:` in their Content Security Policy
  (`app/utils/csp.ts`). The storefront's policy is unchanged.

Open points for the owner, per model, are on each card. The main ones:

| Model | Question |
|---|---|
| The Mansfield | At the listing's 85 in width it is 91 11/16 in long and 38 5/16 in tall (listing 85 x 42) |
| Nightstand 1 / 2 | 13 5/16 in deep against the Larchmere listing's 18 in; Nightstand 1 is 26 1/2 in tall, not the 1-drawer's 22 3/4 |
| Larchmere Dresser | Four drawers, but 43 5/8 in tall, nearer the 5-drawer Tallboy (42 1/2) |
| VistaW w Leaves | 94 9/16 x 39 1/8 in matches no single listing size and leaf count |
| Midcentury Bed, Colombo, Tulip, Table | No product listing found; scaled from a queen width or a 30 in table height |

## Index

| # | File | What it shows |
|---|------|---------------|
| 01 | `sketches/01-angular-desk-drawer-detail.jpg` | Desk on splayed legs with a slotted backboard; drawer detail with two cup holes |
| 02 | `sketches/02-atomic-credenza-2018-07-15.jpg` | Long low credenza, angled door reveals (cyan), splayed Y legs — dated 7.15.18 |
| 03 | `sketches/03-angular-desk-side-elevation.jpg` | Desk side elevation: raked leg, drawer box, diagonal braces |
| 04 | `sketches/04-angular-desk-side-elevation-stool.jpg` | Same, with drawer bands and a stool for knee clearance |
| 05 | `sketches/05-bar-cart-folding-x-base-study.jpg` | Three-step folding X-base study with bottle storage |
| 06 | `sketches/06-dresser-vanity-mirror-sconces.jpg` | 2 + 3 drawer chest under a mirror and sconces, rounded-slot plinth |
| 07 | `sketches/07-dresser-vanity-three-bases.jpg` | Three base options: plinth, tapered case, curved splayed legs |
| 08 | `sketches/08-dresser-vanity-tapered-case.jpg` | Tapered-case option in detail |
| 09 | `sketches/09-platform-bed-tilted-headboard-notes.jpg` | Bed: tilted ply/solid headboard on posts, 8 in gap, turned tapered legs, angle-iron and corner supports |
| 10 | `sketches/10-frame-profiles-hourglass-and-trapezoid.jpg` | Two frame / end profiles: hourglass with Y junctions, rounded trapezoid |
| 11 | `sketches/11-daybed-slatted-back-elevations.jpg` | Bed / daybed side elevations with a reclined slatted back |
| 12 | `sketches/12-platform-bed-floating-nightstands-a.jpg` | Wall headboard panel carrying floating nightstands; platform on splayed legs |
| 13 | `sketches/13-platform-bed-floating-nightstands-b.jpg` | Same, cleaner line |
| 14 | `sketches/14-platform-bed-triangle-back-supports.jpg` | Platform bed with triangular back supports |
| 15 | `sketches/15-bench-base-y-ends.jpg` | Bench / table base with Y-shaped ends |
| 16 | `sketches/16-faceted-front-cabinet-64in.jpg` | Tall cabinet with a faceted front, 64 in (was 60 in) |
| 17 | `sketches/17-dining-chair-wing-back.jpg` | Dining chair, curved wing back on a single splat |
| 18 | `sketches/18-lounge-chair-cnc-side-profiles.jpg` | Five plywood lounge-chair side profiles on a grid |
| 19 | `sketches/19-dining-chair-back-variants-a.jpg` | Four back variants |
| 20 | `sketches/20-dining-chair-back-variants-b.jpg` | Same four, cleaner |

## The `bed` form (from 12 / 13)

Mattress size plus a reveal sets the frame; the rail box sits on six splayed
legs (corners inset from head and foot, two under the centre spine), and the deck
is two sheet panels flush with the rail tops. A wall-hung headboard panel on a
French cleat runs past the bed and carries a one-drawer floating nightstand
each side. Blocking checks: the panel must be wide enough for both
nightstands, the nightstands must hang within the panel, the rails must clear
the floor, the drawer box must fit, and a leg can't be wider at the floor than
at the top. Advisory: nightstand top within 100 mm of the mattress top,
headboard at least 250 mm above it.

Build pack (Build pack tab, or `get_build_pack` / `export_cnc_dxf` /
`export_3d` with a bed concept): lettered inch cut list; headboard sections,
deck, nightstand carcasses and drawer fronts nested on 3/4 ply (the seed uses
19.05 mm sheet goods so it nests); drawer bottoms on 1/4 luan; solid stock for
the rails, spine, deck cleats, leg blanks, French cleat and drawer boxes;
side-mount slide fit for each nightstand drawer; CNC DXF per sheet; GLB /
STEP assembly; printable cut sheet. A headboard wider than a 96 in sheet is
split into equal butt-joined sections.

Legs: the four corner legs splay outward to the sides by `legSplay` (0–15°,
seed 8°), their top outer edge flush with the side rail; the two centre legs
under the spine stand straight. All six taper on four faces from `leg` square
at the top to `legFoot` at the floor, with both ends cut parallel to the floor.
The drawing, STEP / OpenSCAD / DXF exports and the build pack's GLB / STEP
show the real shape; the build pack adds a leg page (splay elevation, the blank
with its parallel end cuts and face taper, jig angle, blank lengths). Advisory:
leg feet more than 50 mm outside the frame. Bed saves from before these two
parameters load with straight, untapered legs. Sketch 09's turned legs and
splay toward the head and foot (compound angles) are not modelled.

Not modelled yet: the tilted headboard of sketch 09, and the leg-to-rail
fixing.

## The `faceted` form (from 16)

A tall plain case (sketch 16: 64 in overall, the seed) on a low stand of two
slab ends that taper front and back toward the floor, joined by a front and a
rear rail under the case. Full-overlay, handle-free (push-to-open) doors cover
the front; inside are a 1/4 in back and adjustable shelves.

The facets: each door is a thick blank (`blank`, seed 1 1/2 in) carved on its
face. `facets` columns run across a door; at each column line the facet
corners on the top and bottom edges alternate between the face and `relief`
deep (seed 1/2 in), top and bottom out of step, and each column is split by a
diagonal that alternates direction. Every facet is therefore a flat triangle
at its own angle (no twisted surfaces, so a CNC can cut each with a flat
pass), and the side edges stay full thickness for concealed hinges. Doors
right of centre are mirrored, so a pair's facets meet in a V. The sketch's
facets are freer than this; the pattern is the parametric study of it.

The door parts carry a closed mesh of those planar faces. The drawing, the
DXF (facet lines in the front elevation), OpenSCAD (`polyhedron`) and the
CadQuery STEP use it; the cut list and CSV give the blank.

Blocking checks: at least 12 mm of blank left under the deepest cut, facet
columns 60 mm or wider, stand ends no deeper at the floor than under the case,
stand rails 50 mm or more off the floor, shelves 150 mm or more apart.
Advisory: a door wider than 610 mm (24 in) for two concealed hinges, and a
height more than 3 × the depth, which calls for an anti-tip wall anchor (the
seed is 3.6 ×). Cost: the `slide` allowance is the hinge pair and push latch
per door.

Not modelled yet: a shop build pack (door blank glue-up, CNC facet toolpath,
case cut list), hinge boring and shelf-pin spacing, and grain direction on
the carved faces.

## The `credenza` form (from the Haven)

The first form taken from a piece already in the catalog. Sources, in order
of trust: the product listing (72 in long, 20 in deep, 36 in high; four
sections, two with adjustable shelves and two with solid wood drawers;
soft-close doors with integrated walnut pulls; cord cut-outs in the back),
the owner's dimension sheet `haven Measurements.pdf` (72, 20, 18, 17 and 3/4
with no labels: read here as a 20 in tall case in 3/4 in stock), and the
product photo for the base. The Rhino model itself has not been measured:
the leg sizes, the 12 in leg inset and the 28 degree splay are read off the
photo, and which two bays hold the drawers is an assumption (the centre two).

A plain case sits behind full-overlay slab doors, one bay per door, with a
1/4 in back. The centre-most `drawerBays` bays hold `drawers` interior drawer
boxes each, behind the doors; the other bays hold `shelves` adjustable
shelves. The base is four board legs, `legTop` wide under the case and
tapering to `legFoot` at the floor, set `legInset` in from the case ends and
leaning toward the ends by `legSplay`, with a front and a rear rail between
the leg pairs and a cross rail at each pair.

Seed: 72 x 20 x 36 in (1829 x 508 x 914 mm), case 20 in (508 mm) tall on a
16 in (406 mm) base, four doors about 17 7/8 in (453 mm) wide, legs 6 in
(152 mm) tapering to 1 1/2 in (38 mm). The seed's cost allowances are
placeholders, not shop figures.

Blocking checks: more drawer bays than doors, leg pairs that meet in the
middle, legs wider at the floor than at the top, base rails within 100 mm of
the floor, drawer openings under 100 mm tall, drawer boxes under 150 mm
wide, shelves closer than 150 mm. Advisory: a door wider than 610 mm (24 in),
leg feet that reach past the case ends, and a case that overhangs the legs by
more than a quarter of its width. Cost: the `slide` allowance is counted once
per door (hinge pair) and once per drawer (runner set).

Not modelled yet: the integrated pulls and the cord cut-outs (notes on the
parts only), the shaped base rail (drawn straight), any front-to-back leg
splay, slide spacers that clear the hinges, and a shop build pack.

## The `framebed` form (from the Mansfield)

Added 2026-12-08. Sources: the product listing (queen 64 W x 85 L x 42 H in,
king 85 x 85 x 42, cal king 77 x 89 x 42; "king bed with 10 in mattress in
listing photos") and the owner's 3D model `The Mansfield.glb` from Google
Drive, a king with no unit, scaled to the listing's 85 in width (1 unit =
31.672 in). The owner's rule from the Warwick applies: **construction from
the GLB, sizes from the listing.** The seed is the **king**, because the
GLB and the listing agree on its width; the queen listing's 64 in cannot
hold a 60 in mattress inside this frame's 4 1/4 in border.

| Part | Seed (in) | From |
|------|-----------|------|
| Overall width | 85 | listing (king) |
| Headboard top | 42 | owner and listing (the GLB is 38 5/16) |
| Frame | flat border boards 4 1/4 wide, 1 thick, 8 in clear underneath (top at 9) | owner, 2026-12-08 (border from the GLB; the GLB frame is 2 3/16 thick at 11 13/16) |
| Mattress | standard king 76 x 80, 8 thick, resting on top of the platform; top at 17 | owner, 2026-12-08 |
| Slats | 14, 1 x 4, their top flush with the frame top, so frame and slats are one flat platform | owner (the GLB sets them 13/16 in down) |
| Trestles | 2, set 3 in in from the head and the foot; legs 2 in thick, 2 1/2 wide under the frame tapering to 1 3/8 at the floor on the inside edge only, 5 1/2 in in from the sides; 2 3/8 in stretcher | GLB |
| Headboard panel | 25 tall, from the mattress top (17) to 42; 1 7/8 thick, 1/4 in in from each side of the frame, leaning back 5 degrees | height: owner, 2026-12-08; section: GLB (18 7/8 tall there) |
| Posts | 2, 1 1/4 in square, 13 in in from the panel ends, 8 tall from the frame top to the panel | GLB |
| Trestle stretchers | hang under the 1 3/8 in long rails, 4 1/4 in clear above the floor | follows from the heights |
| Centre support | 1 3/8 in square rail on the stretchers, one 2 in square leg at mid-length | listing ("Central support included"); sizes are the studio's |
| Length | 89 frame, 91 7/8 overall with the headboard's lean | follows from the mattress and border; the GLB frame is 89 3/8 |

**Sizes follow standard US mattresses** (owner, 2026-12-08). The frame is
always mattress + 4 1/4 in border each side + 1/2 in fit, so the Mansfield's
frame sizes are: twin 47 x 86 7/8, twin XL 47 x 91 7/8, full 63 x 86 7/8,
queen 69 x 91 7/8, king 85 x 91 7/8, California king 81 x 95 7/8 in overall
(length includes the headboard's 2 7/8 in lean; the frame itself is 89 in
long for an 80 in mattress). The listing's 85 in length and 64 in queen
width don't fit a standard mattress inside this border, so it is the
listing that needs correcting, not the model.

**Heights** (owner, 2026-12-08): 8 in clear from the floor to the frame, a
1 in frame, an 8 in mattress on top of it, and the headboard panel from the
mattress top to 42 in. The studio warns (advisory) if the panel would start
below the mattress top.

**Centre support** (owner, 2026-12-08; the listing says "Central support
included", which the GLB doesn't show): a 1 3/8 in square centre rail runs
head to foot under the slats, resting on both trestle stretchers, with a
square leg to the floor at mid-length. On the king the slats then span about
35 in between supports. The rail and leg sizes are the studio's; confirm
them with the maker.

Open points for the owner:

- **Simplified from the GLB:** the frame is drawn as four boards with the
  corner joint pending (the GLB draws it as one piece); the slats rest on a
  3/4 x 1 1/2 in ledge along each side board and on a 1 3/8 in square long
  rail over each trestle (the GLB's under-frame members, simplified); the legs'
  curved haunch into the stretcher is drawn as a straight taper.
- No concept renders yet (fal costs money, so the card opens on its 3D
  drawing). Costs are placeholders.

## The `slatbed` form (from the Warwick)

Sources: the product listing (queen 86 L x 64 W x 37 H in, king 86 x 80 x
37 in, 10 in clear under the bed, 15 in from the floor to the top of the
footboard and side rails), three product photos, and the owner's 3D model
`The Warwick.glb` from Google Drive, measured on 2026-12-05.

The two sources disagree on size, and the owner's rule (2026-12-05) is:
**construction from the GLB, sizes from the listing.** The GLB is a king-size
file, 85 1/4 in wide, 84 7/16 in long and 36 1/2 in tall, with rails 5 3/4 in
tall whose tops are 14 in off the floor, and an opening between the rails of
81 1/4 x 74 5/8 in, too short for an 80 in mattress. So the seed keeps the
listing's 64 x 86 x 37 in, 15 in rail top and 10 in clearance (a 5 in rail),
and takes these from the GLB:

| Part | From the GLB |
|------|--------------|
| Head posts | 1 5/8 in thick boards, floor to headboard top: 4 11/16 in wide at the rails, 2 9/16 in at the floor, 3 in at the top |
| Centre post | a third post at the centre, 1 1/16 in thick |
| Headboard slats | 10 louvre blades, 7/16 x 1 7/8 in, pitched about 30 degrees, each one length through the centre post |
| Top rail | 2 7/8 in tall, 2 11/16 in deep |
| Lean | about 10 1/2 degrees at the posts (10.3 in the seed, which lands the length on 86 in) |
| Foot legs | 1 in boards on the outside of the side rails, 6 1/8 in in from the foot at the floor, 4 3/16 in wide at the rail top and 2 5/16 in at the floor, raked about 19 degrees toward the head |
| Bed slats | 10 slats, 5/8 x 2 in, on 5/8 x 2 1/2 in cleats and a 4 x 2 in centre beam; no centre legs |

Keeping the listing length changes three things from the GLB, where the
head posts stand behind the head rail and add about 4 in:

- The corner posts stand in line with the side rails, their backs flush with
  the head rail at the rail tops, and lean back only above the rails.
- The centre post is no deeper than the head rail between the rail top and
  the mattress, so the mattress reaches the rail. Below the rail it is a
  full-depth board that carries the centre beam.
- The bed slats sit 1 3/4 in below the rail tops (2 5/16 in in the GLB), so
  the cleats stay inside the shorter 5 in rail.

A queen mattress fits the opening between the rails exactly (60 x 80 in),
with no clearance. The posts' outer faces line up with the foot legs' outer
faces, which is what makes the bed 64 in wide. The seed has no storage
drawers (owner, 2026-12-05): the space under the bed is open, as the listing
describes it. `drawers` can still be set to 1 or 2 for the rolling storage
boxes shown in the photos.

Seed (queen): 64 in (1626 mm) wide over the foot legs and posts, rail box
62 x 82 in (1575 x 2083 mm), 86 in (2184 mm) long overall with the lean,
headboard top 37 in (940 mm), rails 5 in (127 mm) tall with 10 in (254 mm)
clear beneath. Change `mattressWidth` to 1930 for the king (80 in wide). The
seed's cost allowances are placeholders.

Blocking checks: under 100 mm clear beneath the rails, headboard slats less
than 6 mm apart or with no room, a mattress opening narrower than the
mattress, foot legs or posts that flare the wrong way, posts thicker than
the foot leg and rail together or narrower at the top than the top rail,
slat cleats that hang below the rails, storage drawers wider than the space
between the side rails or under rails less than 150 mm off the floor.
Advisory: a headboard that rises less than 150 mm above the mattress.

Not modelled yet: each post as a single shaped board (it is listed as a lower
and an upper length for the drawing), the rounded post tops and the bevel on
the top rail, the slat housings and the notches in the centre post, the metal
slat brackets and beam hangers the GLB shows, bed-rail fasteners, drawer
pulls and casters, and a shop build pack. The top rail is drawn upright; the
slats are drawn pitched, stepped along the lean. The GLB itself is not in the
repo (72 MB).
