/**
 * The owner's furniture GLBs, shown on /ops/design as reference models.
 *
 * Source: Google Drive, "3d Models, Moderncre8ve / Robert GLBS", uploaded
 * 2026-12-03 (the same files sit in three more "Robert GLBS" folders). The
 * originals are 47-72 MB, almost all of it 4K textures, and carry no
 * real-world unit: each file was modelled at its own scale. The copies in
 * `app/assets/furniture-studio/reference/` were made with
 * `scripts/furniture-reference-glb.mjs prepare`: scaled to metres from
 * `inPerUnit`, standing on the floor (y = 0), front toward +Z, textures at
 * 1024 px WebP and meshopt geometry.
 *
 * `scaleFrom` says which single dimension set the scale. `size` is the
 * prepared model's overall size in inches (width across the front, height,
 * depth front to back). `listing` is the product listing it was checked
 * against, where there is one, and `notes` lists where the model and the
 * listing disagree. Nothing here feeds the parametric forms: a model becomes
 * a form only through `docs/furniture-studio/workflow.md`.
 *
 * Checked 2026-12-08: every model loads in three.js 0.170 with
 * GLTFLoader + MeshoptDecoder, stands on the floor with its front toward
 * +Z, and keeps its walnut texture.
 */

/** @typedef {[number, number, number]} Inches W x H x D */

export const REFERENCE_MODELS = [
  {
    key: "bosco",
    name: "Bosco Bed with Side Tables",
    driveId: "1d4GU4cE6J-_82DVASmXB0qJjOJEQrhfD",
    sourceMb: 59.4,
    inPerUnit: 28.6,
    scaleFrom:
      "1 x 4 in bed slats and 2 in legs (measured 2026-12-05 for the panelbed form)",
    size: [124, 31.1875, 83.6875],
    listing: {
      title: "The Bosco: Walnut Mid Century Modern Bed",
      handle: "bosco-walnut-mid-century-modern-bed-handmade",
      size: "queen 64 in wide, 85 in long, headboard 36 in",
    },
    form: "panelbed",
    notes: [
      "A king with both nightstands; 124 in is bed and nightstands together.",
      "Already in the studio as the panelbed form, with its open points in docs/furniture-studio/README.md.",
    ],
  },
  {
    key: "warwick",
    name: "The Warwick",
    driveId: "1J_zfbElOP5psEeQUL9ZLL2HNTaEqMyq8",
    sourceMb: 71.9,
    inPerUnit: 39.3701,
    scaleFrom: "the file is in metres",
    size: [85.25, 36.5, 84.4375],
    listing: {
      title: "Warwick Solid Wood Bed Frame",
      handle: "scandinavian-solid-hardwood-bed-frame",
      size: "queen 64 x 86 x 37 in, king 80 x 86 x 37 in",
    },
    form: "slatbed",
    notes: [
      "A king. Already in the studio as the slatbed form (construction from this model, sizes from the listing).",
      "The largest file here (3.4 MB, 564,000 triangles in the louvred headboard).",
    ],
  },
  {
    key: "mansfield",
    name: "The Mansfield",
    driveId: "1Uxaogh_r0NfJH1bMr-M5RovkV9Yfbl4j",
    sourceMb: 56.2,
    inPerUnit: 31.672,
    scaleFrom: "the listing's king width, 85 in",
    size: [85, 38.3125, 91.6875],
    listing: {
      title: "The Mansfield",
      handle: "minimalist-bed-frame-ohio",
      size: "king 85 W x 85 L x 42 H in (queen 64 x 85 x 42)",
    },
    form: "framebed",
    notes: [
      "At the listing's width the model is 91 11/16 in long (listing 85) and 38 5/16 in tall (listing 42).",
      "The slats are 77 1/16 in long, about a king mattress width (76 in), so the width scale is the likely one.",
      "In the studio as the framebed form since 2026-12-08: construction from this model; sizes from standard mattresses and the owner's heights; a centre support the model doesn't show (the listing has one).",
    ],
  },
  {
    key: "midcentury",
    name: "Midcentury Bed and Nightstands",
    driveId: "1Gny-GAaymjGP2eUomdMMH_SxlPm892_q",
    sourceMb: 60.1,
    inPerUnit: 24.151,
    scaleFrom: "a queen bed frame 64 in wide (no product listing found)",
    size: [108.25, 31.5, 85.75],
    listing: null,
    form: null,
    notes: [
      "No product with this name in the store. Scaled so the frame is 64 in wide, like the Bosco queen; the slats then come out 60 5/8 in long, a queen mattress width.",
      "108 1/4 in is bed and both nightstands.",
    ],
  },
  {
    key: "nightstand-1",
    name: "Nightstand 1",
    driveId: "17nE6Cc1XihmCqzJjmZI2RXH6z11pMMae",
    sourceMb: 49.2,
    inPerUnit: 16.449,
    scaleFrom:
      "the Larchmere open nightstand's 26 1/2 in height (same case as Nightstand 2)",
    size: [24.9375, 26.5, 13.3125],
    listing: {
      title: "Larchmere: Mid Century Modern Nightstands",
      handle: "the-larchmere-collection-mid-century-modern-nightstand",
      size: "1-drawer 24 W x 18 D x 22 3/4 H in; open 24 x 18 x 26 1/2 in",
    },
    form: null,
    notes: [
      "One drawer on tall splayed legs. Width matches the listing (24 15/16 in) but depth is 13 5/16 in, not 18.",
      "If this is the 1-drawer Larchmere, the listing says 22 3/4 in tall; at that height the model is 21 3/8 in wide.",
    ],
  },
  {
    key: "nightstand-2",
    name: "Nightstand 2",
    driveId: "1psz02d9VzdLMHcyDXbhCLIgifC7SvoxJ",
    sourceMb: 48.5,
    inPerUnit: 16.449,
    scaleFrom: "the Larchmere open nightstand's 26 1/2 in height",
    size: [24.9375, 26.5, 13.3125],
    listing: {
      title: "Larchmere: Mid Century Modern Nightstands",
      handle: "the-larchmere-collection-mid-century-modern-nightstand",
      size: "open + 1 drawer, 24 W x 18 D x 26 1/2 H in",
    },
    form: null,
    notes: [
      "Drawer over an open shelf. Height and width match the listing; depth is 13 5/16 in, not 18.",
    ],
  },
  {
    key: "larchmere-dresser",
    name: "Larchmere Dresser",
    driveId: "1Ra2ambK5ddqxRI2MD-KlxviXWLiJmIkF",
    sourceMb: 47.8,
    inPerUnit: 24.666,
    scaleFrom: "the Larchmere range's 19 in depth",
    size: [33.8125, 43.625, 19],
    listing: {
      title: "Larchmere Tallboy: Mid Century Dresser",
      handle: "mid-century-dresser-larchmere-tallboy",
      size: "4 drawer 34.5 W x 19 D x 38.5 H in; 5 drawer 42.5 H",
    },
    form: null,
    notes: [
      "Four drawers, so the 4-drawer Tallboy, but at 43 5/8 in it is nearer the 5-drawer height (42 1/2). Width 33 13/16 in against 34 1/2.",
    ],
  },
  {
    key: "larchmere-wideboy",
    name: "Larchmere Wideboy",
    driveId: "1QEDZMifmpQEORasl28tQGFhANQ3vUVmS",
    sourceMb: 47.8,
    inPerUnit: 24.666,
    scaleFrom: "the listing's 19 in depth",
    size: [65.4375, 33.75, 19],
    listing: {
      title: "Larchmere Wideboy: Mid Century Modern Dresser",
      handle: "larchmere-wideboy-mid-century-modern-dresser",
      size: "66 W x 19 D x 34 H in (also 56 x 19 x 30.5 and 66 x 19 x 42)",
    },
    form: null,
    notes: [
      "Six drawers, 2 x 3. Matches the 66 x 19 x 34 in size to within 9/16 in.",
    ],
  },
  {
    key: "colombo",
    name: "Colombo Table",
    driveId: "1QifnziNSunOTvE-IFzWlgc2Pb0zbIePD",
    sourceMb: 52.7,
    inPerUnit: 37.88,
    scaleFrom: "a 30 in dining-table height (no product listing found)",
    size: [68.375, 30, 40.125],
    listing: null,
    form: null,
    notes: [
      "No product with this name in the store. Rectangular top on four square legs.",
      "The file is close to metres (it would be 31 3/16 in tall); confirm the real size.",
    ],
  },
  {
    key: "vista",
    name: "VistaW w Leaves",
    driveId: "1IBep4-3bPSSDeN5FOIYXRE-KP4l3uda1",
    sourceMb: 55.3,
    inPerUnit: 38.875,
    scaleFrom: "a 30 in dining-table height",
    size: [94.5625, 30, 39.125],
    listing: {
      title: "The Vista: Scandinavian Oval Extendable Dining Table",
      handle: "scandinavian-dining-table-extendable-dining-table",
      size: "64 x 32/36, 72 x 34/38, 84 x 36/40 in, plus up to three 18 in leaves",
    },
    form: null,
    notes: [
      "Oval top with leaves in. Its 94 9/16 x 39 1/8 in does not match one listing size: confirm which size and how many leaves it shows.",
      "Not in the Models for Ali copy of the folder.",
    ],
  },
  {
    key: "tulip",
    name: "Tulip Table and Chair",
    driveId: "1dwh0-HeZ1xDoR42lAv8iGv9GSzcxubZD",
    sourceMb: 49.4,
    inPerUnit: 21.352,
    scaleFrom: "a 30 in table-top height (no product listing found)",
    size: [67.0625, 33.75, 67.0625],
    listing: null,
    form: null,
    notes: [
      "Round pedestal table (57 3/4 in top) with four spindle-back chairs. At this scale the seats are 17 1/2 in high, a normal dining seat, which backs the scale.",
      "The pedestal is plain white with no texture in the file.",
    ],
  },
  {
    key: "table",
    name: "Table",
    driveId: "17rBecNVA6FEjkbe7EPKfW2moGAVRUM2u",
    sourceMb: 48.7,
    inPerUnit: 39.3701,
    scaleFrom: "the file is in metres (exactly 30 in tall)",
    size: [90.375, 30, 36.1875],
    listing: null,
    form: null,
    notes: [
      "Boat-shaped top on splayed legs. The only file with a real unit; which product it is was not identified.",
    ],
  },
];

export const REFERENCE_KEYS = REFERENCE_MODELS.map((m) => m.key);

export const driveUrl = (id) => `https://drive.google.com/file/d/${id}/view`;
