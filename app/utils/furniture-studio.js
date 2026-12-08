/**
 * Furniture Studio parametric model.
 *
 * Ported from the `/design` tab Codex added to the ChatGPT-hosted prototype
 * Ops Hub on 2026-11-13 (lib/furniture.ts there). That hub is being retired
 * (docs/ops-hub-prototype-retirement.md), so this repo now owns the model.
 * Pure functions, no runtime imports: shared by `/ops/design` and the local
 * `scripts/furniture-studio-mcp.mjs` server.
 *
 * Coordinate system, all mm: x left → right, y front → rear, z floor → up.
 * Output is a CONCEPT STUDY: rectangular blanks stand in for sculpted sleds,
 * rattan is an aperture panel, leather a flat blank. Joinery, radii, wood
 * movement, runner machining, loads and tolerances are unresolved.
 */

/** @typedef {"width"|"depth"|"height"|"leftWidth"|"rightWidth"|"towerRise"|"top"|"wall"|"base"|"rightCase"|"leg"|"frame"|"shelfRise"|"shelfDepth"|"gap"|"slideAllowance"|"leftDrawers"|"rightDrawers"|"side"|"overhang"|"apron"|"rail"|"drawers"|"leadShare"|"mattressWidth"|"mattressLength"|"mattressThickness"|"reveal"|"deckHeight"|"railHeight"|"deck"|"legInset"|"legFoot"|"legSplay"|"headboardWidth"|"headboardHeight"|"headboardBottom"|"panel"|"standWidth"|"standDepth"|"standHeight"|"standTop"|"standGap"|"case"|"blank"|"relief"|"doors"|"facets"|"shelves"|"standFoot"|"stretcher"|"legTop"|"drawerBays"|"postDepth"|"postFoot"|"postTop"|"headboardTilt"|"slats"|"slatRise"|"drawerWidth"|"drawerDepth"|"headboardFoot"|"stands"|"frontOverhang"|"undermount"|"trayRows"|"trayCols"|"legSide"|"postInset"} ParamKey */
/** @typedef {Record<ParamKey, number>} Parameters */
/** @typedef {"cabinet"|"apron"|"bed"|"faceted"|"credenza"|"slatbed"|"panelbed"|"framebed"} Form */
/** @typedef {{oak:number; drawer:number; cane:number; leather:number; slide:number; other:number; finish:number; hours:number; rate:number; packaging:number; contingency:number}} Costs */
/** @typedef {{form?:Form; name:string; brief:string; wood:string; finish:string; cane:string; leather:string; parameters:Parameters; checks:Record<string, boolean>; costs:Costs}} Concept */
/** Horizontal end of a tapered solid: centre x, centre y, size x, size y (mm). @typedef {[number, number, number, number]} RectEnd */
/** A solid that isn't a box (a splayed, tapered leg): rectangular horizontal ends, `foot` at z and `top` at z + h; x…h is its bounding box. @typedef {{foot: RectEnd; top: RectEnd}} Frustum */
/** A closed solid as planar polygon faces (outward, counter-clockwise seen from outside) over `vertices`: a carved, faceted door. @typedef {{vertices: [number, number, number][]; faces: number[][]}} Mesh */
/** @typedef {{id:string; label:string; material:"oak"|"drawer"|"cane"|"leather"; x:number; y:number; z:number; w:number; d:number; h:number; note:string; frustum?: Frustum; mesh?: Mesh}} Part */

/** The ChatGPT Page Codex wrote from the "Furniture Design Ideas" chat. */
export const DESIGN_PAGE_URL =
  "https://chatgpt.com/space/page_896fdec516808191895e43f68dfb9fcc";

/** @type {ReadonlyArray<readonly [ParamKey, string, number, number]>} */
export const FIELDS = [
  ["width", "Overall width", 1200, 2400],
  ["depth", "Overall depth", 450, 800],
  ["height", "Work surface height", 650, 850],
  ["leftWidth", "Left cabinet width", 300, 650],
  ["rightWidth", "Right cabinet width", 300, 650],
  ["towerRise", "Tower above worktop", 80, 300],
  ["top", "Top thickness", 20, 50],
  ["wall", "Case thickness", 18, 30],
  ["base", "Base height", 100, 250],
  ["rightCase", "Right case height", 280, 500],
  ["leg", "Sled rail section", 30, 65],
  ["frame", "Drawer front rail width", 30, 65],
  ["shelfRise", "Shelf above worktop", 70, 180],
  ["shelfDepth", "Shelf depth", 100, 220],
  ["gap", "Drawer front gap", 2, 5],
  ["slideAllowance", "Total runner width allowance", 20, 60],
  ["leftDrawers", "Left drawer count", 2, 6],
  ["rightDrawers", "Right drawer count", 1, 4],
];

export const INTEGER_FIELDS = ["leftDrawers", "rightDrawers"];

/**
 * Slab-side desk: a top on two full-height side panels, with an apron of
 * side-by-side drawers under the top and open knee space below. The last
 * (rightmost) drawer is the lead drawer and takes `leadShare` % of the
 * drawer zone; the others share the rest equally.
 * @type {ReadonlyArray<readonly [ParamKey, string, number, number]>}
 */
export const APRON_FIELDS = [
  ["width", "Overall width", 800, 1600],
  ["depth", "Overall depth", 380, 600],
  ["height", "Work surface height", 700, 800],
  ["top", "Top thickness", 18, 40],
  ["side", "Side panel thickness", 18, 45],
  ["overhang", "Top overhang at the ends", 0, 60],
  ["frontOverhang", "Top overhang at the front", 0, 60],
  ["apron", "Apron (drawer band) height", 100, 220],
  ["rail", "Deck, divider and front thickness", 18, 30],
  ["drawers", "Drawer count", 1, 3],
  ["leadShare", "Right (lead) drawer share %", 20, 80],
  ["gap", "Drawer front gap", 2, 5],
  ["slideAllowance", "Total runner width allowance", 20, 60],
  ["undermount", "Undermount runners (0 = side-mount, 1 = undermount)", 0, 1],
  ["trayRows", "Divider tray rows, front to back (0 = no tray)", 0, 4],
  ["trayCols", "Divider tray columns, side to side (0 = no tray)", 0, 6],
];

/**
 * Undermount runner planning data, mm: Blum TANDEM plus BLUMOTION 563H
 * (Blum, Inc. 2017 specification sheet, "Drawer and Cabinet Specifications").
 * `drawer` is the drawer box length, `runner` the runner body, and `minDepth` /
 * `maxDepth` the inside cabinet depth Blum lists for it. Inside drawer width
 * must be the opening minus `insideDeduction`; the drawer side is at most
 * `maxSide` thick; the box sits `bottomClearance` above the opening floor with
 * `topClearance` over it, and its bottom panel is recessed `bottomRecess` up
 * from the bottom edge of the sides.
 */
export const UNDERMOUNT = Object.freeze({
  name: "Blum TANDEM plus BLUMOTION 563H",
  lengths: Object.freeze([
    Object.freeze({ drawer: 229, runner: 259, minDepth: 266, maxDepth: 299 }),
    Object.freeze({ drawer: 305, runner: 319, minDepth: 328, maxDepth: 370 }),
    Object.freeze({ drawer: 381, runner: 395, minDepth: 404, maxDepth: 446 }),
    Object.freeze({ drawer: 457, runner: 471, minDepth: 480, maxDepth: 522 }),
    Object.freeze({ drawer: 533, runner: 548, minDepth: 557, maxDepth: 599 }),
  ]),
  insideDeduction: 42,
  minInsideWidth: 170,
  minSide: 12,
  maxSide: 16,
  bottomClearance: 14,
  topClearance: 7,
  bottomRecess: 13,
  /** Rear notch for the runner, each side of the drawer back: width × height. */
  rearNotch: Object.freeze({ width: 35, height: 13 }),
  /** Spare inside depth below which the fit is flagged as tight. */
  tightDepth: 3,
});

/**
 * Longest undermount drawer length whose minimum inside cabinet depth fits.
 * @param {number} insideDepth mm, behind the drawer front to the rear member
 */
export function undermountFit(insideDepth) {
  return (
    [...UNDERMOUNT.lengths]
      .reverse()
      .find((r) => r.minDepth <= insideDepth + 1e-6) ?? null
  );
}

/**
 * Platform bed with a wall-hung headboard panel and two floating nightstands
 * (sketches in docs/furniture-studio/sketches/). The frame is a rail box on
 * splayed legs, the deck sits flush with the rail tops and the mattress sits
 * on it, pushed to the head end; the frame shows a reveal at the sides and
 * foot. y = 0 is the foot, the headboard panel is at the head (wall) end and
 * the nightstands hang on its face beside the frame, one drawer each.
 * @type {ReadonlyArray<readonly [ParamKey, string, number, number]>}
 */
export const BED_FIELDS = [
  ["mattressWidth", "Mattress width", 965, 1940],
  ["mattressLength", "Mattress length", 1900, 2140],
  ["mattressThickness", "Mattress thickness", 150, 400],
  ["reveal", "Frame reveal beyond mattress (sides and foot)", 0, 120],
  ["deckHeight", "Platform deck height", 200, 500],
  ["railHeight", "Frame rail height", 100, 300],
  ["rail", "Rail thickness", 18, 45],
  ["deck", "Deck panel thickness", 12, 25],
  ["leg", "Leg section", 40, 90],
  ["legInset", "Leg inset from head and foot", 40, 400],
  ["legFoot", "Leg section at the floor (taper)", 20, 90],
  ["legSplay", "Corner leg splay outward (degrees)", 0, 15],
  ["headboardWidth", "Headboard panel width", 1200, 3800],
  ["headboardHeight", "Headboard top above floor", 900, 1500],
  ["headboardBottom", "Headboard bottom above floor", 0, 400],
  ["panel", "Headboard panel thickness", 18, 40],
  ["standWidth", "Nightstand width", 300, 650],
  ["standDepth", "Nightstand depth", 280, 450],
  ["standHeight", "Nightstand box height", 120, 260],
  ["standTop", "Nightstand top above floor", 400, 750],
  ["standGap", "Gap between frame and nightstand", 0, 200],
  ["case", "Nightstand case thickness", 18, 25],
  ["gap", "Drawer front gap", 2, 5],
  ["slideAllowance", "Total runner width allowance", 20, 60],
];

/**
 * Tall cabinet with a faceted front (sketch 16, 64 in overall). A plain case
 * on a low stand of two tapered slab ends joined by rails; full-overlay,
 * handle-free doors whose faces are carved into long triangular facets. Each
 * door is a thick blank: `facets` columns across it, the facet corners
 * alternating between the blank's face and `relief` deep, so every facet is a
 * flat triangle at its own angle. Doors right of centre are mirrored, so the
 * facets meet in a V. y = 0 is the door faces.
 * @type {ReadonlyArray<readonly [ParamKey, string, number, number]>}
 */
export const FACETED_FIELDS = [
  ["width", "Overall width", 600, 1400],
  ["depth", "Overall depth (doors included)", 350, 650],
  ["height", "Overall height", 1200, 2000],
  ["base", "Stand height (floor to case)", 150, 500],
  ["case", "Case thickness", 15, 25],
  ["blank", "Door blank thickness", 25, 50],
  ["relief", "Facet relief (deepest cut)", 3, 20],
  ["doors", "Door count", 1, 3],
  ["facets", "Facet columns per door", 2, 8],
  ["shelves", "Shelf count", 0, 6],
  ["leg", "Stand end thickness", 25, 80],
  ["standFoot", "Stand end depth at the floor (taper)", 150, 650],
  ["stretcher", "Stand rail height", 50, 200],
  ["gap", "Door gap", 2, 5],
];

/**
 * Credenza on a splayed leg base, taken from the owner's Haven credenza
 * (72 x 20 x 36 in on the product listing). A plain case behind full-overlay
 * doors, one bay per door; the centre-most `drawerBays` bays hold `drawers`
 * interior drawers each and the rest hold `shelves` adjustable shelves. The
 * base is two pairs of board legs that taper from `legTop` under the case to
 * `legFoot` at the floor and lean outward toward the case ends by `legSplay`,
 * joined by rails under the case. y = 0 is the door faces.
 * @type {ReadonlyArray<readonly [ParamKey, string, number, number]>}
 */
export const CREDENZA_FIELDS = [
  ["width", "Overall width", 1000, 2500],
  ["depth", "Overall depth (doors included)", 350, 650],
  ["height", "Overall height", 600, 1100],
  ["base", "Leg base height (floor to case)", 150, 500],
  ["case", "Case thickness", 15, 25],
  ["panel", "Door thickness", 15, 30],
  ["doors", "Door count (one bay each)", 2, 6],
  ["drawerBays", "Bays with drawers (centre first)", 0, 6],
  ["drawers", "Drawers per drawer bay", 1, 5],
  ["shelves", "Shelves per shelf bay", 0, 4],
  ["leg", "Leg and rail thickness", 25, 80],
  ["legTop", "Leg width under the case", 50, 250],
  ["legFoot", "Leg width at the floor (taper)", 25, 150],
  ["legInset", "Leg inset from the case end", 0, 600],
  ["legSplay", "Leg splay toward the case ends (degrees)", 0, 35],
  ["stretcher", "Base rail height", 40, 150],
  ["gap", "Door gap", 2, 5],
  ["slideAllowance", "Total runner width allowance", 20, 60],
];

/**
 * Platform bed with a leaning, louvred headboard, taken from the owner's
 * Warwick bed. Sizes follow the product listing (queen 86 L x 64 W x 37 H in,
 * 10 in clear under the rails and 15 in to their tops); the construction
 * follows the owner's 3D model (The Warwick.glb). A rail box around the
 * mattress on bed slats. At the foot, two flat board legs on the outside of
 * the side rails, set in from the foot by `legInset` and raked toward the head
 * by `legSplay`. At the head, a board post at each corner from the floor to the
 * top of the headboard, widest at the rails and leaning back above them by
 * `headboardTilt`, and a third, thinner post at the centre. Between the outer
 * posts: a top rail and `slats` louvre blades that run the full width through
 * the centre post. `drawers` rolling storage boxes can sit under the foot.
 * y = 0 is the foot.
 * @type {ReadonlyArray<readonly [ParamKey, string, number, number]>}
 */
export const SLATBED_FIELDS = [
  ["mattressWidth", "Mattress width", 965, 1940],
  ["mattressLength", "Mattress length", 1900, 2140],
  ["mattressThickness", "Mattress thickness", 150, 400],
  ["reveal", "Rail outer face beyond the mattress", 18, 120],
  ["height", "Headboard top above floor", 700, 1300],
  ["deckHeight", "Rail top above floor", 250, 500],
  ["railHeight", "Rail height", 90, 250],
  ["rail", "Rail thickness", 18, 45],
  ["leg", "Foot leg thickness", 18, 60],
  ["legTop", "Foot leg width at the rail top", 50, 250],
  ["legFoot", "Foot leg width at the floor (taper)", 30, 250],
  ["legInset", "Foot leg from the foot end (at the floor)", 0, 600],
  ["legSplay", "Foot leg rake toward the head (degrees)", 0, 30],
  ["side", "Head post thickness", 25, 60],
  ["postDepth", "Head post width at the rails", 80, 250],
  ["postFoot", "Head post width at the floor", 40, 250],
  ["postTop", "Head post width at the top", 30, 250],
  ["headboardTilt", "Headboard lean back (degrees)", 0, 20],
  ["top", "Headboard top rail height", 30, 150],
  ["slats", "Headboard slats", 3, 20],
  ["slatRise", "First headboard slat above the rails", 0, 400],
  ["drawers", "Under-bed storage drawers (foot)", 0, 2],
  ["drawerWidth", "Storage drawer width", 300, 900],
  ["drawerDepth", "Storage drawer depth", 300, 900],
];

/**
 * Panel-headboard bed. The mattress sits down inside a rail box on bed slats.
 * A trestle (two tapered legs that splay out to the sides under a stretcher)
 * carries the box at the foot and at the head. The headboard is one solid
 * panel between the side rails that closes the head of the box: it leans back
 * by `headboardTilt` and thins from `headboardFoot` at the rails to `panel` at
 * the top. `stands` freestanding nightstands (one drawer over an open shelf,
 * on the same trestle legs) stand beside the head. y = 0 is the foot; x = 0
 * is the outside of the left nightstand when there is one, else the left rail.
 * @type {ReadonlyArray<readonly [ParamKey, string, number, number]>}
 */
export const PANELBED_FIELDS = [
  ["mattressWidth", "Mattress width", 965, 1940],
  ["mattressLength", "Mattress length", 1900, 2140],
  ["mattressThickness", "Mattress thickness", 150, 400],
  ["reveal", "Rail outer face beyond the mattress", 18, 120],
  ["height", "Headboard top above floor", 700, 1300],
  ["deckHeight", "Rail top above floor", 250, 500],
  ["railHeight", "Rail height", 110, 250],
  ["rail", "Rail thickness", 18, 45],
  ["leg", "Leg thickness", 25, 70],
  ["legTop", "Leg width under the rails", 30, 120],
  ["legFoot", "Leg width at the floor (taper)", 20, 120],
  ["legInset", "Foot legs in from the foot end", 0, 300],
  ["legSplay", "Leg splay out to the sides (degrees)", 0, 20],
  ["stretcher", "Leg stretcher height", 30, 120],
  ["headboardTilt", "Headboard lean back (degrees)", 0, 20],
  ["headboardFoot", "Headboard thickness at the rails", 19, 100],
  ["panel", "Headboard thickness at the top", 19, 100],
  ["stands", "Nightstands", 0, 2],
  ["standWidth", "Nightstand width", 300, 700],
  ["standDepth", "Nightstand depth", 300, 600],
  ["standHeight", "Nightstand height", 450, 800],
  ["standGap", "Gap between bed and nightstand", 0, 400],
  ["case", "Nightstand case thickness", 12, 25],
];

/**
 * Frame-top bed with a floating headboard (the Mansfield). A flat picture
 * frame of wide boards, `reveal` beyond the mattress all round, sits on two
 * leg trestles set in from the head and the foot; the mattress lies on bed
 * slats a little below the frame's top. The headboard is one solid panel
 * held clear above the frame on two square posts, the whole headboard
 * leaning back by `headboardTilt`. y = 0 is the foot; x = 0 is the left edge
 * of the frame.
 * @type {ReadonlyArray<readonly [ParamKey, string, number, number]>}
 */
export const FRAMEBED_FIELDS = [
  ["mattressWidth", "Mattress width", 965, 1940],
  ["mattressLength", "Mattress length", 1900, 2140],
  ["mattressThickness", "Mattress thickness", 150, 400],
  ["reveal", "Frame border beyond the mattress", 50, 180],
  ["deckHeight", "Frame top above floor", 200, 500],
  ["frame", "Frame thickness", 19, 80],
  ["leg", "Leg thickness", 30, 80],
  ["legTop", "Leg width under the frame", 40, 120],
  ["legFoot", "Leg width at the floor (taper)", 25, 120],
  ["legInset", "Leg trestles in from the head and foot ends", 0, 400],
  ["legSide", "Legs in from the frame sides", 50, 400],
  ["stretcher", "Leg stretcher height", 30, 120],
  ["height", "Headboard top above floor", 700, 1300],
  ["headboardHeight", "Headboard panel height", 200, 700],
  ["panel", "Headboard panel thickness", 19, 60],
  ["headboardTilt", "Headboard lean back (degrees)", 0, 15],
  ["side", "Headboard post section", 20, 60],
  ["postInset", "Headboard posts in from the panel ends", 50, 600],
];

/** Template forms. A concept without `form` is a cabinet (older saves). */
export const FORMS = /** @type {const} */ ({
  cabinet: {
    label: "Asymmetric cabinet vanity / desk",
    description:
      "Left drawer tower, right drawer case, bridge worktop, rear shelf, sled bases.",
    fields: FIELDS,
    integerFields: INTEGER_FIELDS,
  },
  apron: {
    label: "Slab-side apron desk / vanity",
    description:
      "Top on two full-height slab side panels, side-by-side drawers in an apron under the top, open knee space.",
    fields: APRON_FIELDS,
    integerFields: /** @type {ParamKey[]} */ ([
      "drawers",
      "undermount",
      "trayRows",
      "trayCols",
    ]),
  },
  bed: {
    label: "Platform bed with floating nightstands",
    description:
      "Rail-box platform on splayed legs, deck flush with the rails, wall-hung headboard panel carrying two one-drawer nightstands.",
    fields: BED_FIELDS,
    integerFields: /** @type {ParamKey[]} */ ([]),
  },
  faceted: {
    label: "Faceted-front tall cabinet",
    description:
      "Tall case on a stand of two tapered slab ends, handle-free doors carved into triangular facets, adjustable shelves.",
    fields: FACETED_FIELDS,
    integerFields: /** @type {ParamKey[]} */ (["doors", "facets", "shelves"]),
  },
  credenza: {
    label: "Credenza on a splayed leg base",
    description:
      "Long low case behind full-overlay doors with integrated pulls, drawer bays and shelf bays inside, on tapered board legs that lean out toward the ends.",
    fields: CREDENZA_FIELDS,
    integerFields: /** @type {ParamKey[]} */ ([
      "doors",
      "drawerBays",
      "drawers",
      "shelves",
    ]),
  },
  slatbed: {
    label: "Slat-headboard platform bed",
    description:
      "Rail-box platform bed on bed slats with a leaning louvred headboard on three full-height board posts, raked board legs outside the rails near the foot and optional rolling storage drawers under the foot.",
    fields: SLATBED_FIELDS,
    integerFields: /** @type {ParamKey[]} */ (["slats", "drawers"]),
  },
  panelbed: {
    label: "Panel-headboard bed with nightstands",
    description:
      "Rail-box bed on bed slats with a solid headboard panel that leans back and thins toward the top, on a splayed-leg trestle at the head and the foot, with freestanding one-drawer nightstands on matching legs.",
    fields: PANELBED_FIELDS,
    integerFields: /** @type {ParamKey[]} */ (["stands"]),
  },
  framebed: {
    label: "Frame-top bed with a floating headboard",
    description:
      "Wide flat board frame around the mattress on bed slats, two tapered-leg trestles set in from the head and foot, and a solid headboard panel held clear above the frame on two square posts, leaning back.",
    fields: FRAMEBED_FIELDS,
    integerFields: /** @type {ParamKey[]} */ ([]),
  },
});

export const FORM_KEYS = /** @type {Form[]} */ (Object.keys(FORMS));

/** @param {{form?: unknown}} d @returns {Form} */
export function formOf(d) {
  const form = d?.form;
  return typeof form === "string" && Object.hasOwn(FORMS, form)
    ? /** @type {Form} */ (form)
    : "cabinet";
}

/** Parameter fields for a concept's form. @param {{form?: unknown}} d */
export function fieldsFor(d) {
  return FORMS[formOf(d)].fields;
}

/** @param {{form?: unknown}} d */
export function integerFieldsFor(d) {
  return FORMS[formOf(d)].integerFields;
}

/** Parameters in degrees; every other parameter is mm (or a count). */
export const DEGREE_FIELDS = /** @type {ParamKey[]} */ ([
  "legSplay",
  "headboardTilt",
]);

/** Unit suffix for a parameter's range hint. @param {ParamKey} key */
export const unitOf = (key) => (DEGREE_FIELDS.includes(key) ? "°" : "mm");

/**
 * Bed parameters added after the form shipped, with the values that keep an
 * older save's geometry: straight, untapered legs.
 * @type {Partial<Record<ParamKey, (p: Parameters) => number>>}
 */
const BED_UPGRADES = { legFoot: (p) => p.leg, legSplay: () => 0 };

/**
 * Apron parameters added after the form shipped: the top used to overhang the
 * front by the same amount as the ends, runners were side-mount and drawers
 * had no divider tray.
 * @type {Partial<Record<ParamKey, (p: Parameters) => number>>}
 */
const APRON_UPGRADES = {
  frontOverhang: (p) => p.overhang,
  undermount: () => 0,
  trayRows: () => 0,
  trayCols: () => 0,
};

/** @type {Record<string, {needs: ParamKey; fill: Partial<Record<ParamKey, (p: Parameters) => number>>}>} */
const UPGRADES = {
  bed: { needs: "leg", fill: BED_UPGRADES },
  apron: { needs: "overhang", fill: APRON_UPGRADES },
};

/**
 * Fills parameters a concept saved before they existed, so older saves still
 * validate and keep their geometry. Returns the same object when nothing is
 * missing; otherwise a copy.
 * @template T
 * @param {T} d
 * @returns {T}
 */
export function upgradeConcept(d) {
  const c = /** @type {any} */ (d);
  if (!c || typeof c !== "object" || !Object.hasOwn(UPGRADES, c.form)) return d;
  const { needs, fill } = UPGRADES[c.form];
  const p = c.parameters;
  if (!p || typeof p !== "object") return d;
  const missing = Object.keys(fill).filter((k) => !(k in p));
  if (!missing.length || !Number.isFinite(p[needs])) return d;
  const parameters = { ...p };
  for (const k of missing) parameters[k] = fill[k](p);
  return /** @type {T} */ ({ ...c, parameters });
}

export const MATERIAL_FIELDS = [
  ["wood", "Primary wood"],
  ["finish", "Finish system"],
  ["cane", "Rattan specification"],
  ["leather", "Pull specification"],
];

export const COST_FIELDS = [
  ["oak", "Oak stock incl. waste"],
  ["drawer", "Drawer box stock"],
  ["cane", "Rattan allowance"],
  ["leather", "Leather pull each"],
  ["slide", "Runner / hinge set each"],
  ["other", "Other hardware"],
  ["finish", "Finish & consumables"],
  ["hours", "Build hours"],
  ["rate", "Shop rate per hour"],
  ["packaging", "Packaging"],
  ["contingency", "Contingency percent"],
];

/** Prototype-readiness review gates (recorded decisions, not automated approval). */
export const GATES = [
  ["envelope", "Approve full-size mockup and chair clearance"],
  ["samples", "Approve oak, cane, leather and finish samples"],
  ["drawer", "Test actual runner, drawer and pull assembly"],
  ["structure", "Resolve sled joints, span support and wood movement"],
  ["drawings", "Complete joinery drawings and critical tolerances"],
  ["quote", "Obtain manufacturer quote and lead times"],
  ["prototype", "Build and measure the full-size prototype"],
  ["testing", "Complete agreed structural, stability and finish tests"],
  ["packing", "Validate packaging and care instructions"],
  ["pilot", "Approve pilot units, master sample and final BOM"],
];

/** @type {Concept} */
export const SEED_CONCEPT = {
  name: "Oak and rattan vanity",
  brief:
    "Higher-end MODERNCRE8VE vanity / desk. Four drawers in a taller left tower, two on the right, sculpted sled bases, elevated rear shelf. Slim light tan leather pulls with discreet fasteners. Mirror is a separate accessory pending scope approval.",
  wood: "Light natural white oak",
  finish: "Low sheen clear finish — sample pending",
  cane: "Pale natural woven rattan",
  leather: "Slim light tan leather",
  parameters: {
    width: 1727,
    depth: 610,
    height: 762,
    leftWidth: 420,
    rightWidth: 420,
    towerRise: 150,
    top: 25,
    wall: 20,
    base: 160,
    rightCase: 390,
    leg: 40,
    frame: 40,
    shelfRise: 110,
    shelfDepth: 140,
    gap: 3,
    slideAllowance: 42,
    leftDrawers: 4,
    rightDrawers: 2,
  },
  checks: {},
  costs: {
    oak: 575,
    drawer: 140,
    cane: 100,
    leather: 11.25,
    slide: 47.5,
    other: 65,
    finish: 110,
    hours: 25,
    rate: 65,
    packaging: 170,
    contingency: 15,
  },
};

/** @type {Concept} */
export const APRON_SEED = {
  form: "apron",
  name: "Slab-side oak vanity",
  brief:
    "Compact MODERNCRE8VE vanity / dressing table. Thin top on two full-height slab side panels, two handle-free drawers side by side in a shallow apron (the right one larger), open knee space for a low stool. Mirror and stool are separate accessories.",
  wood: "Light natural white oak",
  finish: "Matte clear finish — sample pending",
  cane: "None",
  leather: "None — handle-free fronts (finger grip under the front)",
  parameters: {
    width: 1050,
    depth: 450,
    height: 760,
    top: 22,
    side: 25,
    overhang: 15,
    frontOverhang: 15,
    apron: 120,
    rail: 20,
    drawers: 2,
    leadShare: 55,
    gap: 3,
    slideAllowance: 26,
    undermount: 0,
    trayRows: 0,
    trayCols: 0,
  },
  checks: {},
  costs: {
    oak: 420,
    drawer: 70,
    cane: 0,
    leather: 0,
    slide: 47.5,
    other: 40,
    finish: 80,
    hours: 16,
    rate: 65,
    packaging: 130,
    contingency: 15,
  },
};

/** @type {Concept} */
export const BED_SEED = {
  form: "bed",
  name: "Oak platform bed with floating nightstands",
  brief:
    "Queen platform bed in the MODERNCRE8VE Japandi line. A low rail-box platform on splayed tapered legs, the deck flush with the rails and a slim reveal around the mattress. A wide wall-hung headboard panel runs past the bed and carries two floating one-drawer nightstands, handle-free with a finger grip under each front.",
  wood: "Light natural white oak",
  finish: "Matte clear finish — sample pending",
  cane: "None",
  leather: "None — handle-free fronts (finger grip under the front)",
  parameters: {
    mattressWidth: 1524,
    mattressLength: 2032,
    mattressThickness: 280,
    reveal: 40,
    deckHeight: 300,
    railHeight: 180,
    rail: 25,
    deck: 19.05,
    leg: 55,
    legInset: 150,
    legFoot: 35,
    legSplay: 8,
    headboardWidth: 2900,
    headboardHeight: 1100,
    headboardBottom: 150,
    panel: 19.05,
    standWidth: 480,
    standDepth: 380,
    standHeight: 160,
    standTop: 560,
    standGap: 60,
    case: 19.05,
    gap: 3,
    slideAllowance: 26,
  },
  checks: {},
  costs: {
    oak: 780,
    drawer: 60,
    cane: 0,
    leather: 0,
    slide: 47.5,
    other: 90,
    finish: 120,
    hours: 22,
    rate: 65,
    packaging: 220,
    contingency: 15,
  },
};

/** @type {Concept} */
export const FACETED_SEED = {
  form: "faceted",
  name: "Faceted-front oak cabinet",
  brief:
    "Tall MODERNCRE8VE cabinet, 64 in overall. A plain oak case on a low stand of two tapered slab ends, and a pair of handle-free, push-to-open doors whose faces are CNC-carved into long triangular facets that meet in a V at the centre and catch the light at different angles. Adjustable shelves inside.",
  wood: "Light natural white oak",
  finish: "Matte clear finish — sample pending",
  cane: "None",
  leather: "None — push-to-open doors",
  parameters: {
    width: 914.4,
    depth: 457.2,
    height: 1625.6,
    base: 330.2,
    case: 19.05,
    blank: 38.1,
    relief: 12.7,
    doors: 2,
    facets: 4,
    shelves: 3,
    leg: 44.45,
    standFoot: 304.8,
    stretcher: 101.6,
    gap: 3,
  },
  checks: {},
  costs: {
    oak: 650,
    drawer: 0,
    cane: 0,
    leather: 0,
    slide: 35,
    other: 40,
    finish: 110,
    hours: 30,
    rate: 65,
    packaging: 200,
    contingency: 15,
  },
};

/**
 * The Haven credenza. Overall 72 x 20 x 36 in is the product listing; the
 * 20 in case height is the owner's dimension sheet. Leg sizes, inset and
 * splay are read off the product photo, and the costs are placeholders.
 * @type {Concept}
 */
export const CREDENZA_SEED = {
  form: "credenza",
  name: "Haven credenza",
  brief:
    "The Haven: a mid-century modern MODERNCRE8VE credenza in solid walnut, 72 in long. A plain rectangular case with four flush slab doors and a small integrated wood pull routed into each door near its opening edge, on a low base of four tapered board legs that lean outward toward the ends, joined by a rail under the case. Two bays of drawers and two of adjustable shelves inside.",
  wood: "Solid American black walnut",
  finish: "Hand-rubbed oil finish",
  cane: "None",
  leather: "None — integrated walnut pulls",
  parameters: {
    width: 1828.8,
    depth: 508,
    height: 914.4,
    base: 406.4,
    case: 19.05,
    panel: 19.05,
    doors: 4,
    drawerBays: 2,
    drawers: 3,
    shelves: 1,
    leg: 44.45,
    legTop: 152.4,
    legFoot: 38.1,
    legInset: 304.8,
    legSplay: 28,
    stretcher: 76.2,
    gap: 3,
    slideAllowance: 26,
  },
  checks: {},
  costs: {
    oak: 900,
    drawer: 120,
    cane: 0,
    leather: 0,
    slide: 25,
    other: 40,
    finish: 90,
    hours: 24,
    rate: 65,
    packaging: 200,
    contingency: 15,
  },
};

/**
 * The Warwick bed, queen. Overall size, clearance and rail height are the
 * product listing; the post, leg, slat and top-rail sections and the slat
 * count are measured from the owner's 3D model (The Warwick.glb, a king-size
 * file). The costs are placeholders.
 * @type {Concept}
 */
export const SLATBED_SEED = {
  form: "slatbed",
  name: "Warwick bed",
  brief:
    "The Warwick: a Scandinavian MODERNCRE8VE platform bed in solid walnut. A low rail box holds the mattress on bed slats. At the head, three flat board posts rise from the floor to the top of a louvred headboard that leans gently back: a top rail over angled slats that run the full width with open gaps. Two raked board legs on the outside of the rails near the foot, open space under the bed.",
  wood: "Solid American black walnut",
  finish: "Hand-rubbed oil finish",
  cane: "None",
  leather: "None",
  parameters: {
    mattressWidth: 1524,
    mattressLength: 2032,
    mattressThickness: 254,
    reveal: 25.4,
    height: 939.8,
    deckHeight: 381,
    railHeight: 127,
    rail: 25.4,
    leg: 25.4,
    legTop: 106.3625,
    legFoot: 58.7375,
    legInset: 155.575,
    legSplay: 19,
    side: 41.275,
    postDepth: 119.0625,
    postFoot: 65.0875,
    postTop: 76.2,
    headboardTilt: 10.3,
    top: 73.025,
    slats: 10,
    slatRise: 82.55,
    drawers: 0,
    drawerWidth: 609.6,
    drawerDepth: 609.6,
  },
  checks: {},
  costs: {
    oak: 800,
    drawer: 90,
    cane: 0,
    leather: 0,
    slide: 20,
    other: 60,
    finish: 90,
    hours: 22,
    rate: 65,
    packaging: 220,
    contingency: 15,
  },
};

/**
 * The Bosco bed with its two side tables, queen. Width and headboard height
 * are the product listing (64 in wide, 36 in tall); the rail, leg, slat,
 * headboard and nightstand sections are measured from the owner's 3D model
 * (Bosco Bed with Side Tables.glb, a king-size file). The costs are
 * placeholders.
 * @type {Concept}
 */
export const PANELBED_SEED = {
  form: "panelbed",
  name: "Bosco bed with side tables",
  brief:
    "The Bosco: a mid-century modern MODERNCRE8VE bed in solid walnut. The mattress sits down inside a plain rail box. The headboard is one solid walnut panel that leans gently back and thins toward its top edge. Tapered legs splay out to the sides under a straight stretcher at the foot and the head.\n\nSold with two matching side tables: one drawer over an open shelf, on wide board legs that taper to the floor and lean out to the sides.",
  wood: "Solid American black walnut",
  finish: "Three-part oil and wax finish",
  cane: "None",
  leather: "None: finger notch in the top edge of each drawer front",
  parameters: {
    mattressWidth: 1524,
    mattressLength: 2032,
    mattressThickness: 254,
    reveal: 50.8,
    height: 914.4,
    deckHeight: 346.075,
    railHeight: 168.275,
    rail: 38.1,
    leg: 50.8,
    legTop: 57.15,
    legFoot: 47.625,
    legInset: 6.35,
    legSplay: 6.5,
    stretcher: 66.675,
    headboardTilt: 10,
    headboardFoot: 69.85,
    panel: 28.575,
    stands: 2,
    standWidth: 431.8,
    standDepth: 457.2,
    standHeight: 660.4,
    standGap: 128.5875,
    case: 14.2875,
  },
  checks: {},
  costs: {
    oak: 1100,
    drawer: 120,
    cane: 0,
    leather: 0,
    slide: 30,
    other: 80,
    finish: 120,
    hours: 30,
    rate: 65,
    packaging: 260,
    contingency: 15,
  },
};

/**
 * The Mansfield bed, king. Heights are the owner's (2026-12-08): 8 in clear
 * from the floor to the underside of a 1 in frame, an 8 in mattress resting
 * on top of the flat platform, and the headboard panel from the mattress top
 * to 42 in. The frame border, slat, leg, trestle, post and panel sections are
 * measured from the owner's 3D model (The Mansfield.glb, a king-size file
 * scaled to the listing's 85 in width). Width and length follow the standard
 * king mattress (76 x 80 in) and the frame border. The costs are placeholders.
 * @type {Concept}
 */
export const FRAMEBED_SEED = {
  form: "framebed",
  name: "Mansfield bed",
  brief:
    "The Mansfield: a minimalist MODERNCRE8VE platform bed in solid walnut. The mattress rests on a low flat platform, a thin frame of wide boards that shows as a slim border all round it. Two trestles of slim tapered legs, each pair joined by a straight stretcher, are set in from the head and the foot so the frame seems to float. The headboard is a single plain walnut panel held clear above the frame on two slim square posts, leaning gently back.",
  wood: "Solid American black walnut",
  finish: "Hand-rubbed oil finish",
  cane: "None",
  leather: "None",
  parameters: {
    mattressWidth: 1930.4,
    mattressLength: 2032,
    mattressThickness: 203.2,
    reveal: 107.95,
    deckHeight: 228.6,
    frame: 25.4,
    leg: 50.8,
    legTop: 63.5,
    legFoot: 34.925,
    legInset: 76.2,
    legSide: 139.7,
    stretcher: 60.325,
    height: 1066.8,
    headboardHeight: 635,
    panel: 47.625,
    headboardTilt: 5,
    side: 31.75,
    postInset: 330.2,
  },
  checks: {},
  costs: {
    oak: 950,
    drawer: 80,
    cane: 0,
    leather: 0,
    slide: 0,
    other: 60,
    finish: 100,
    hours: 22,
    rate: 65,
    packaging: 240,
    contingency: 15,
  },
};

const SEEDS = {
  framebed: FRAMEBED_SEED,
  slatbed: SLATBED_SEED,
  panelbed: PANELBED_SEED,
  cabinet: SEED_CONCEPT,
  apron: APRON_SEED,
  bed: BED_SEED,
  faceted: FACETED_SEED,
  credenza: CREDENZA_SEED,
};

/** @param {Form} form */
export const seedFor = (form) =>
  structuredClone(Object.hasOwn(SEEDS, form) ? SEEDS[form] : SEED_CONCEPT);

export const EXPORT_NOTICE =
  "CONCEPT STUDY — NOT FOR MANUFACTURE. All dimensions mm. Joinery, runner machining, sculpted profiles, loads and tolerances require engineering and prototype validation.";

const TEXT_KEYS = ["name", "brief", "wood", "finish", "cane", "leather"];
const MAX_TEXT = 4000;
const MAX_COST = 100000;

/** @returns {Concept} */
export function cloneSeed() {
  return structuredClone(SEED_CONCEPT);
}

/**
 * Lists every reason a value is not a valid concept (empty = valid).
 * @param {unknown} value
 * @returns {string[]}
 */
export function conceptErrors(value) {
  if (!value || typeof value !== "object") {
    return ["Concept must be an object."];
  }
  const d = /** @type {Concept} */ (value);
  const errors = [];
  if (d.form !== undefined && !FORM_KEYS.includes(d.form))
    errors.push(`form must be one of ${FORM_KEYS.join(", ")}.`);
  textErrors(d, errors);
  parameterErrors(d.parameters, errors, fieldsFor(d), integerFieldsFor(d));
  costErrors(d.costs, errors);
  checkErrors(d.checks, errors);
  return errors;
}

/** @param {Concept} d @param {string[]} errors */
function textErrors(d, errors) {
  for (const key of TEXT_KEYS) {
    if (typeof d[key] !== "string") {
      errors.push(`${key} must be text.`);
    } else if (d[key].length > MAX_TEXT) {
      errors.push(`${key} is over ${MAX_TEXT} characters.`);
    }
  }
  if (typeof d.name === "string" && !d.name.trim()) {
    errors.push("name is required.");
  }
}

/** @param {unknown} parameters @param {string[]} errors */
function parameterErrors(
  parameters,
  errors,
  fields = FIELDS,
  integers = INTEGER_FIELDS,
) {
  if (!parameters || typeof parameters !== "object") {
    errors.push("parameters are required.");
    return;
  }
  for (const [key, label, min, max] of fields) {
    const v = parameters[key];
    if (!Number.isFinite(v) || v < min || v > max) {
      errors.push(`${label} (${key}) must be ${min}–${max}.`);
    } else if (integers.includes(key) && !Number.isInteger(v)) {
      errors.push(`${label} (${key}) must be a whole number.`);
    }
  }
  for (const key of Object.keys(parameters)) {
    if (!fields.some(([f]) => f === key)) {
      errors.push(`Unknown parameter ${key}.`);
    }
  }
}

/** @param {unknown} costs @param {string[]} errors */
function costErrors(costs, errors) {
  if (!costs || typeof costs !== "object") {
    errors.push("costs are required.");
    return;
  }
  for (const [key, label] of COST_FIELDS) {
    const v = costs[key];
    if (!Number.isFinite(v) || v < 0 || v > MAX_COST) {
      errors.push(`${label} (${key}) must be 0–${MAX_COST}.`);
    }
  }
  for (const key of Object.keys(costs)) {
    if (!COST_FIELDS.some(([f]) => f === key)) {
      errors.push(`Unknown cost ${key}.`);
    }
  }
}

/** @param {unknown} checks @param {string[]} errors */
function checkErrors(checks, errors) {
  if (!checks || typeof checks !== "object") {
    errors.push("checks are required.");
    return;
  }
  for (const [key, v] of Object.entries(checks)) {
    if (!GATES.some(([g]) => g === key)) {
      errors.push(`Unknown check ${key}.`);
    } else if (typeof v !== "boolean") {
      errors.push(`Check ${key} must be true/false.`);
    }
  }
}

/**
 * @param {unknown} value
 * @returns {value is Concept}
 */
export function validConcept(value) {
  return conceptErrors(value).length === 0;
}

/**
 * Standard US mattress sizes, width x length (twin 38 x 75 in up to the
 * California king 72 x 84 in), in mm. Every bed form sizes its frame from
 * the mattress, so a bed made for one of these fits off-the-shelf bedding.
 * @type {ReadonlyArray<readonly [string, number, number]>}
 */
export const MATTRESS_SIZES = [
  ["Twin", 965.2, 1905],
  ["Twin XL", 965.2, 2032],
  ["Full", 1371.6, 1905],
  ["Queen", 1524, 2032],
  ["King", 1930.4, 2032],
  ["California king", 1828.8, 2133.6],
];

/**
 * True for the forms sized from a mattress.
 * @param {unknown} d
 */
export const isBedForm = (d) =>
  fieldsFor(d).some(([key]) => key === "mattressWidth");

/**
 * The standard size the mattress matches to within 1 mm, or null.
 * @param {Record<string, number>} p
 */
export function mattressSizeOf(p) {
  const size = MATTRESS_SIZES.find(
    ([, w, l]) =>
      Math.abs(p.mattressWidth - w) < 1 && Math.abs(p.mattressLength - l) < 1,
  );
  return size ? size[0] : null;
}

/**
 * Design-rule warnings for a valid concept. Only the knee-opening warning is
 * advisory; the others mean the geometry collides and exports are blocked.
 * Bed forms also warn (advisory) when the mattress is not a standard US size.
 * @param {Concept} d
 */
export function designIssues(d) {
  const warnings = formIssues(d);
  if (isBedForm(d)) {
    const p = d.parameters;
    if (!mattressSizeOf(p))
      warnings.push(
        `Mattress is not a standard US size (${inchText(p.mattressWidth)} x ${inchText(p.mattressLength)}). Standard: twin 38 x 75, twin XL 38 x 80, full 54 x 75, queen 60 x 80, king 76 x 80, California king 72 x 84 in.`,
      );
  }
  return warnings;
}

/** @param {Concept} d */
function formIssues(d) {
  if (formOf(d) === "apron") return apronIssues(d);
  if (formOf(d) === "bed") return bedIssues(d);
  if (formOf(d) === "faceted") return facetedIssues(d);
  if (formOf(d) === "credenza") return credenzaIssues(d);
  if (formOf(d) === "slatbed") return slatbedIssues(d);
  if (formOf(d) === "panelbed") return panelbedIssues(d);
  if (formOf(d) === "framebed") return framebedIssues(d);
  const p = d.parameters;
  const warnings = [];
  if (p.width <= p.leftWidth + p.rightWidth)
    warnings.push(
      "Cabinets overlap. Increase overall width or reduce cabinet widths.",
    );
  if (p.width - p.leftWidth - p.rightWidth < 762)
    warnings.push("Knee opening is below the 762 mm / 30 in study target.");
  if (p.height - p.top - p.rightCase < p.base)
    warnings.push(
      "Right cabinet intersects the base. Reduce case height or base height.",
    );
  if (p.shelfRise + p.top > p.towerRise)
    warnings.push(
      "Shelf extends above the left tower. Review the intended silhouette.",
    );
  if (
    p.height - p.base + p.towerRise - 2 * p.wall <
    p.leftDrawers * (2 * p.frame + 30 + p.gap)
  )
    warnings.push(
      "Left drawer height is too small for the selected frame and cane aperture.",
    );
  if (p.rightCase - 2 * p.wall < p.rightDrawers * (2 * p.frame + 30 + p.gap))
    warnings.push(
      "Right drawer height is too small for the selected frame and cane aperture.",
    );
  return warnings;
}

/** Advisory: the inside depth clears the runner's minimum by a hair. */
const UNDERMOUNT_TIGHT = "Undermount runner fit is tight:";

/** Seated clearance under the apron for a vanity stool (≈ 24 in). */
const APRON_KNEE_TARGET = 610;

/**
 * Derived apron-desk geometry shared by the checks, parts and summaries.
 * @param {Parameters} p
 */
/** Study drawer box side thickness in the apron model, mm. */
const APRON_BOX_SIDE = 15;

export function apronLayout(p) {
  const x0 = p.overhang + p.side;
  const span = p.width - 2 * x0;
  const zone = span - (p.drawers - 1) * p.rail;
  const lead = p.drawers === 1 ? zone : (zone * p.leadShare) / 100;
  const other = p.drawers === 1 ? 0 : (zone - lead) / (p.drawers - 1);
  const openings = [];
  let x = x0;
  for (let i = 0; i < p.drawers; i++) {
    const w = i === p.drawers - 1 ? lead : other;
    openings.push({ x, w });
    x += w + p.rail;
  }
  const deckZ = p.height - p.top - p.apron;
  const openingH = p.apron - p.rail;
  // Behind the inset drawer front, to the rear apron rail.
  const insideDepth = p.depth - p.frontOverhang - 2 * p.rail;
  const undermount = p.undermount === 1;
  const runner = undermount ? undermountFit(insideDepth) : null;
  return {
    x0,
    span,
    openings,
    deckZ,
    openingH,
    kneeClearance: deckZ,
    insideDepth,
    undermount,
    runner,
    /** Inside depth left over the runner's minimum (undermount only). */
    spareDepth: runner ? insideDepth - runner.minDepth : 0,
    /** Opening width minus this is the study box's outside width. */
    boxAllowance: undermount
      ? UNDERMOUNT.insideDeduction - 2 * APRON_BOX_SIDE
      : p.slideAllowance,
    /** Box bottom edge above the deck. */
    boxLift: undermount ? UNDERMOUNT.bottomClearance : 10,
    boxH: undermount
      ? openingH - UNDERMOUNT.bottomClearance - UNDERMOUNT.topClearance
      : openingH - 25,
    boxD: undermount ? (runner?.drawer ?? 0) : insideDepth - 20,
    /** Lift-out divider tray in every drawer, or null (trayRows / trayCols 0). */
    tray:
      p.trayRows > 0 && p.trayCols > 0
        ? { rows: p.trayRows, cols: p.trayCols }
        : null,
  };
}

/**
 * Lift-out divider tray, mm: a 1/4 in ply bottom with four walls on it and a
 * half-lapped grid of dividers, sitting on the drawer box bottom with 1/16 in
 * clearance all round.
 */
export const APRON_TRAY = Object.freeze({
  /** Panel thickness: 1/4 in ply. */
  t: 6.35,
  /** Clearance to the box sides, each side (1/16 in). */
  play: 1.5875,
  /** Tallest tray, bottom included (2 in). */
  maxHeight: 50.8,
  /** Room left above the tray inside the box (1/8 in). */
  headroom: 3.175,
  /** Smallest useful compartment either way (1 1/2 in). */
  minCell: 38.1,
});

/**
 * Tray size inside one drawer box, mm. `innerW` × `innerD` is the box's inside
 * and `clear` the height from the top face of its bottom to its top edge.
 * @param {{rows:number; cols:number}} tray
 * @param {number} innerW
 * @param {number} innerD
 * @param {number} clear
 */
export function apronTrayFit(tray, innerW, innerD, clear) {
  const T = APRON_TRAY;
  const w = innerW - 2 * T.play;
  const d = innerD - 2 * T.play;
  const h = Math.min(T.maxHeight, clear - T.headroom);
  const cellW = (w - (tray.cols + 1) * T.t) / tray.cols;
  const cellD = (d - (tray.rows + 1) * T.t) / tray.rows;
  return { ...tray, w, d, h, wall: h - T.t, cellW, cellD };
}

/** Advisory text: a tray compartment is under 1 1/2 in either way. */
const APRON_TRAY_SMALL =
  "A divider tray compartment is under 1 1/2 in (38 mm) wide or deep.";

/**
 * The study tray for one drawer of the model's 15 mm study box.
 * @param {Parameters} p
 * @param {ReturnType<typeof apronLayout>} l
 * @param {{x:number; w:number}} o
 */
function apronStudyTray(p, l, o) {
  const floor = (l.undermount ? UNDERMOUNT.bottomRecess : 0) + 6;
  return apronTrayFit(
    /** @type {{rows:number; cols:number}} */ (l.tray),
    o.w - l.boxAllowance - 2 * APRON_BOX_SIDE,
    l.boxD - 2 * APRON_BOX_SIDE,
    l.boxH - floor,
  );
}

/** @param {Concept} d */
function apronIssues(d) {
  const p = d.parameters;
  const l = apronLayout(p);
  const warnings = [];
  if (l.kneeClearance < APRON_KNEE_TARGET)
    warnings.push(
      `Knee clearance under the apron is below the ${APRON_KNEE_TARGET} mm / 24 in study target.`,
    );
  const narrowest = Math.min(...l.openings.map((o) => o.w));
  // Undermount runners need a minimum inside box width for their locking
  // devices (inside width = opening − insideDeduction, whatever the sides).
  if (
    l.undermount &&
    narrowest - UNDERMOUNT.insideDeduction < UNDERMOUNT.minInsideWidth - 1e-6
  )
    warnings.push(
      `A drawer box is too narrow inside for undermount runners: ${Math.round((narrowest - UNDERMOUNT.insideDeduction) * 10) / 10} mm inside, and the locking devices need ${UNDERMOUNT.minInsideWidth} mm. Widen the piece, use fewer drawers or rebalance the lead drawer share.`,
    );
  else if (narrowest - l.boxAllowance < 150)
    warnings.push(
      "A drawer opening is too narrow for a box and runners. Widen the piece, use fewer drawers or rebalance the lead drawer share.",
    );
  if (l.boxH < 50)
    warnings.push(
      "Apron is too shallow for a drawer box. Increase apron height or reduce deck thickness.",
    );
  if (l.undermount && !l.runner)
    warnings.push(
      `Depth is too shallow for undermount runners: ${Math.round(l.insideDepth)} mm inside, and the shortest (${UNDERMOUNT.lengths[0].drawer} mm drawer) needs ${UNDERMOUNT.lengths[0].minDepth} mm. Increase depth or reduce the front overhang.`,
    );
  else if (!l.undermount && l.boxD < 250)
    warnings.push(
      "Depth is too shallow for drawer boxes. Increase depth or reduce the front overhang.",
    );
  else if (l.runner && l.spareDepth < UNDERMOUNT.tightDepth)
    warnings.push(
      `${UNDERMOUNT_TIGHT} ${Math.round(l.insideDepth * 10) / 10} mm inside against the ${l.runner.minDepth} mm minimum for a ${l.runner.drawer} mm drawer. Add depth or use thinner front and rear stock.`,
    );
  if (l.tray && l.boxH >= 50 && l.boxD > 0) {
    const fits = l.openings.map((o) => apronStudyTray(p, l, o));
    if (fits.some((f) => f.h < 25.4))
      warnings.push(
        "Divider tray would be under 1 in tall in the drawer box. Increase the apron height or drop the tray (tray rows or columns 0).",
      );
    else if (
      fits.some(
        (f) => f.cellW < APRON_TRAY.minCell || f.cellD < APRON_TRAY.minCell,
      )
    )
      warnings.push(`${APRON_TRAY_SMALL} Use fewer tray rows or columns.`);
  }
  return warnings;
}

/** Mattress-top comfort band for a nightstand top (study target). */
const BED_STAND_TOLERANCE = 100;
/** Headboard showing above the mattress top (study target). */
const BED_HEADBOARD_RISE = 250;
/** How far a splayed leg's foot may reach past the frame side (study target). */
const BED_LEG_KICK = 50;

/**
 * Derived bed geometry shared by the checks, parts and summaries.
 * @param {Parameters} p
 */
export function bedLayout(p) {
  const width = p.mattressWidth + 2 * p.reveal;
  const length = p.mattressLength + p.reveal;
  const railZ = p.deckHeight - p.railHeight;
  const innerW = width - 2 * p.rail;
  const deckHalf = (innerW - p.rail) / 2;
  const standZ = p.standTop - p.standHeight;
  const openingW = p.standWidth - 2 * p.case;
  const openingH = p.standHeight - 2 * p.case;
  const standsX = [-p.standGap - p.standWidth, width + p.standGap];
  return {
    width,
    length,
    railZ,
    innerW,
    innerL: length - 2 * p.rail,
    deckHalf,
    mattressTop: p.deckHeight + p.mattressThickness,
    headX: (width - p.headboardWidth) / 2,
    standsX,
    standZ,
    standY: length - p.standDepth,
    openingW,
    openingH,
    boxW: openingW - p.slideAllowance,
    boxH: openingH - 25,
    boxD: p.standDepth - 2 * p.case - 20,
    /** Width the headboard panel needs to carry both nightstands. */
    neededHeadboard: width + 2 * (p.standGap + p.standWidth),
  };
}

const DEG = Math.PI / 180;

/**
 * The bed's six legs as tapered solids from the floor to the underside of the
 * rails. The four corner legs splay outward (sideways) by `legSplay`, their
 * top outer edge flush with the side rail's outer face; the two centre legs
 * under the spine stand straight. Each leg tapers on all four faces from
 * `leg` square at the top to `legFoot` square at the floor, measured square to
 * the leg's axis; its ends are cut parallel to the floor, so a splayed leg's
 * horizontal sections are longer across the splay by 1 / cos(splay).
 * @param {Parameters} p
 */
export function bedLegs(p) {
  const l = bedLayout(p);
  const H = l.railZ;
  const L = l.length;
  /** @param {string} label @param {number} side -1 left, 1 right, 0 centre @param {number} topCx @param {number} cy */
  const leg = (label, side, topCx, cy) => {
    const splay = side ? p.legSplay : 0;
    const k = 1 / Math.cos(splay * DEG);
    const run = H * Math.tan(splay * DEG);
    return {
      label,
      side,
      splay,
      height: H,
      /** Length along the axis between the end-cut centres. */
      axis: H * k,
      /** @type {RectEnd} */
      top: [topCx, cy, p.leg * k, p.leg],
      /** @type {RectEnd} */
      foot: [topCx + side * run, cy, p.legFoot * k, p.legFoot],
      /** How far the foot's centre sits outboard of the top's. */
      run,
    };
  };
  const topHalf = p.leg / Math.cos(p.legSplay * DEG) / 2;
  const footY = p.legInset + p.leg / 2;
  const headY = L - p.legInset - p.leg / 2;
  return [
    leg("Foot left leg", -1, topHalf, footY),
    leg("Foot right leg", 1, l.width - topHalf, footY),
    leg("Head left leg", -1, topHalf, headY),
    leg("Head right leg", 1, l.width - topHalf, headY),
    leg("Centre leg (foot)", 0, l.width / 2, L / 3),
    leg("Centre leg (head)", 0, l.width / 2, (2 * L) / 3),
  ];
}

/**
 * Bounding box of a frustum whose foot is at z and top at z + h.
 * @param {Frustum} f @param {number} z @param {number} h
 */
export function frustumBox(f, z, h) {
  const ends = [f.foot, f.top];
  const lo = (i) => Math.min(...ends.map((e) => e[i] - e[i + 2] / 2));
  const hi = (i) => Math.max(...ends.map((e) => e[i] + e[i + 2] / 2));
  return { x: lo(0), y: lo(1), z, w: hi(0) - lo(0), d: hi(1) - lo(1), h };
}

/**
 * The 8 corners of a part, bottom four then top four, each counter-clockwise
 * from (min x, min y) seen from above: a box's corners, or a frustum's.
 * @param {{x:number; y:number; z:number; w:number; d:number; h:number; frustum?: Frustum}} a
 * @returns {[number, number, number][]}
 */
export function partVertices(a) {
  const ends = a.frustum
    ? [a.frustum.foot, a.frustum.top]
    : [
        [a.x + a.w / 2, a.y + a.d / 2, a.w, a.d],
        [a.x + a.w / 2, a.y + a.d / 2, a.w, a.d],
      ];
  /** @type {[number, number, number][]} */
  const out = [];
  ends.forEach(([cx, cy, sx, sy], t) => {
    const z = a.z + t * a.h;
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      out.push([cx + (u * sx) / 2, cy + (v * sy) / 2, z]);
  });
  return out;
}

/** The six faces of `partVertices` (outward, counter-clockwise). */
export const PART_FACES = Object.freeze([
  [0, 3, 2, 1],
  [4, 5, 6, 7],
  [0, 1, 5, 4],
  [1, 2, 6, 5],
  [2, 3, 7, 6],
  [3, 0, 4, 7],
]);

/**
 * Any part as a mesh: its own (a carved door), or a box's or frustum's
 * corners with `PART_FACES`.
 * @param {{x:number; y:number; z:number; w:number; d:number; h:number; frustum?: Frustum; mesh?: Mesh}} a
 * @returns {Mesh}
 */
export function partMesh(a) {
  if (a.mesh) return a.mesh;
  return { vertices: partVertices(a), faces: PART_FACES.map((f) => [...f]) };
}

/**
 * Outward normal of a mesh face (Newell's method, not normalised).
 * @param {[number, number, number][]} vertices @param {number[]} face
 */
export function faceNormal(vertices, face) {
  const n = [0, 0, 0];
  face.forEach((i, k) => {
    const a = vertices[i];
    const b = vertices[face[(k + 1) % face.length]];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  });
  return n;
}

/**
 * Net volume (mm³): a box, a frustum by the prismatoid rule, or a mesh by the
 * divergence theorem.
 * @param {{w:number; d:number; h:number; frustum?: Frustum; mesh?: Mesh}} a
 */
export function partVolume(a) {
  if (a.mesh) {
    const v = a.mesh.vertices;
    let sum = 0;
    for (const f of a.mesh.faces)
      for (let k = 1; k < f.length - 1; k++) {
        const [p, q, r] = [v[f[0]], v[f[k]], v[f[k + 1]]];
        sum +=
          p[0] * (q[1] * r[2] - q[2] * r[1]) -
          p[1] * (q[0] * r[2] - q[2] * r[0]) +
          p[2] * (q[0] * r[1] - q[1] * r[0]);
      }
    return sum / 6;
  }
  if (!a.frustum) return a.w * a.d * a.h;
  const [, , ax, ay] = a.frustum.foot;
  const [, , bx, by] = a.frustum.top;
  return (a.h / 6) * (ax * ay + bx * by + (ax + bx) * (ay + by));
}

/**
 * An upright panel (thickness along y) with one round hole through it, as a
 * closed mesh. Each face is four pieces, one per corner, split on the hole's
 * centre lines: every piece starts at its corner, which sees all of it, so a
 * fan from a face's first vertex triangulates it. The hole wall is `sides`
 * flats.
 * @param {{x:number; y:number; z:number; w:number; d:number; h:number}} a
 * @param {number} cx @param {number} cz Hole centre.
 * @param {number} diameter @param {number} [sides] A multiple of 4.
 * @returns {Mesh}
 */
export function holedPanelMesh(a, cx, cz, diameter, sides = 24) {
  const [x0, x1, z0, z1] = [a.x, a.x + a.w, a.z, a.z + a.h];
  const r = diameter / 2;
  /** One layer: the corners, where the centre lines meet the edges, the ring. */
  const layer = [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
    [cx, z0],
    [x1, cz],
    [cx, z1],
    [x0, cz],
    ...Array.from({ length: sides }, (_, k) => {
      const t = (2 * Math.PI * k) / sides;
      return [cx + r * Math.cos(t), cz + r * Math.sin(t)];
    }),
  ];
  const n = layer.length;
  /** @type {[number, number, number][]} */
  const vertices = [a.y, a.y + a.d].flatMap((y) =>
    layer.map(([x, z]) => /** @type {[number, number, number]} */ ([x, y, z])),
  );
  const [BL, BR, TR, TL, SB, SR, ST, SL] = [0, 1, 2, 3, 4, 5, 6, 7];
  /** @param {number} k */
  const R = (k) => 8 + (((k % sides) + sides) % sides);
  const q = sides / 4;
  /** A quarter of the ring, clockwise from the k-th quarter point. @param {number} k */
  const arc = (k) => Array.from({ length: q + 1 }, (_, i) => R(k * q - i));
  // Front face (-y), counter-clockwise seen from the front.
  const front = [
    [TR, ST, ...arc(1), SR],
    [TL, SL, ...arc(2), ST],
    [BL, SB, ...arc(3), SL],
    [BR, SR, ...arc(4), SB],
  ];
  /** @type {number[][]} */
  const faces = [
    ...front,
    // Back face: the same pieces from behind, still corner first.
    ...front.map((f) => [f[0], ...f.slice(1).reverse()].map((i) => i + n)),
    [BR, SB, BL, BL + n, SB + n, BR + n],
    [TR, SR, BR, BR + n, SR + n, TR + n],
    [TL, ST, TR, TR + n, ST + n, TL + n],
    [BL, SL, TL, TL + n, SL + n, BL + n],
  ];
  for (let k = 0; k < sides; k++)
    faces.push([R(k), R(k + 1), R(k + 1) + n, R(k) + n]);
  return { vertices, faces };
}

/**
 * An upright panel (thickness along y) with a scoop cut through its top edge,
 * centred: flat-bottomed, each end a quarter round of the scoop's depth. A
 * closed mesh whose every face fans from its first vertex.
 * @param {{x:number; y:number; z:number; w:number; d:number; h:number}} a
 * @param {number} width Scoop width at the top edge. @param {number} depth
 * @param {number} [sides] Flats per rounded end.
 * @returns {Mesh}
 */
export function notchedPanelMesh(a, width, depth, sides = 6) {
  const [x0, x1, z0, z1] = [a.x, a.x + a.w, a.z, a.z + a.h];
  const [nl, nr] = [a.x + (a.w - width) / 2, a.x + (a.w + width) / 2];
  /** Along the scoop from its right end to just short of its left. */
  const scoop = [];
  for (let k = 1; k <= sides; k++) {
    const t = (Math.PI / 2) * (k / sides);
    scoop.push([nr - depth + depth * Math.cos(t), z1 - depth * Math.sin(t)]);
  }
  for (let k = 0; k < sides; k++) {
    const t = (Math.PI / 2) * (1 - k / sides);
    scoop.push([nl + depth - depth * Math.cos(t), z1 - depth * Math.sin(t)]);
  }
  const layer = [
    [x0, z0],
    [nl, z0],
    [nr, z0],
    [x1, z0],
    [x1, z1],
    [nr, z1],
    [nl, z1],
    [x0, z1],
    ...scoop,
    [nr, z1 - depth],
    [nl, z1 - depth],
  ];
  const n = layer.length;
  /** @type {[number, number, number][]} */
  const vertices = [a.y, a.y + a.d].flatMap((y) =>
    layer.map(([x, z]) => /** @type {[number, number, number]} */ ([x, y, z])),
  );
  const [BL, NLB, NRB, BR, TR, NRT, NLT, TL] = [0, 1, 2, 3, 4, 5, 6, 7];
  /** The scoop's edge, right end to left end; its flat runs from A to B. */
  const path = [NRT, ...scoop.map((_, i) => 8 + i), NLT];
  const [A, B] = [8 + sides - 1, 8 + sides];
  /** Under each end of the scoop, level with its flat. */
  const [CR, CL] = [n - 2, n - 1];
  // Front face (-y), counter-clockwise seen from the front: a block either
  // side, one under the scoop and a corner piece outside each rounded end.
  const front = [
    [BL, NLB, CL, NLT, TL],
    [NLB, NRB, CR, A, B, CL],
    [NRB, BR, TR, NRT, CR],
    [CR, ...path.slice(0, sides + 1)],
    [CL, ...path.slice(sides + 1)],
  ];
  /** @type {number[][]} */
  const faces = [
    ...front,
    ...front.map((f) => [f[0], ...f.slice(1).reverse()].map((i) => i + n)),
    [BR, NRB, NLB, BL, BL + n, NLB + n, NRB + n, BR + n],
    [TR, BR, BR + n, TR + n],
    [NRT, TR, TR + n, NRT + n],
    [TL, NLT, NLT + n, TL + n],
    [BL, TL, TL + n, BL + n],
  ];
  for (let i = 0; i < path.length - 1; i++)
    faces.push([path[i + 1], path[i], path[i] + n, path[i + 1] + n]);
  return { vertices, faces };
}

/** @param {Concept} d */
function bedIssues(d) {
  const p = d.parameters;
  const l = bedLayout(p);
  const warnings = [];
  if (p.headboardWidth < l.neededHeadboard)
    warnings.push(
      `Nightstands overhang the headboard panel: it needs to be at least ${Math.ceil(l.neededHeadboard)} mm wide. Widen the headboard, narrow the nightstands or close the gap.`,
    );
  if (l.standZ < p.headboardBottom + 50)
    warnings.push(
      "Nightstands hang below the headboard panel. Raise the nightstand top, reduce the box height or lower the panel.",
    );
  if (p.standTop > p.headboardHeight - 100)
    warnings.push(
      "Nightstands reach the top of the headboard panel. Lower the nightstand top or raise the headboard.",
    );
  if (l.railZ < 50)
    warnings.push(
      "Frame rails come within 50 mm of the floor. Lower the rail height or raise the deck.",
    );
  if (l.boxH < 50)
    warnings.push(
      "Nightstand box is too shallow for a drawer. Increase the box height or reduce the case thickness.",
    );
  if (p.legFoot > p.leg)
    warnings.push(
      "Leg section at the floor is larger than at the top. Set the floor section to the top section or less.",
    );
  const kick = Math.round(
    Math.max(...bedLegs(p).map((g) => -(g.foot[0] - g.foot[2] / 2))),
  );
  if (kick > BED_LEG_KICK)
    warnings.push(
      `Leg feet reach ${kick} mm outside the frame (study target ${BED_LEG_KICK} mm or less); a toe-stubber beside the bed. Reduce the splay or lower the deck.`,
    );
  const offset = Math.round(p.standTop - l.mattressTop);
  if (Math.abs(offset) > BED_STAND_TOLERANCE)
    warnings.push(
      `Nightstand top is ${Math.abs(offset)} mm ${offset > 0 ? "above" : "below"} the mattress top (study target within ${BED_STAND_TOLERANCE} mm).`,
    );
  const rise = Math.round(p.headboardHeight - l.mattressTop);
  if (rise < BED_HEADBOARD_RISE)
    warnings.push(
      `Headboard rises ${rise} mm above the mattress top (study target ${BED_HEADBOARD_RISE} mm or more).`,
    );
  return warnings;
}

/** Widest door a pair of concealed hinges carries comfortably (24 in). */
const FACETED_DOOR_MAX = 610;
/** Thinnest door blank left under the deepest facet cut. */
const FACETED_MIN_WEB = 12;
/** Narrowest facet column worth carving. */
const FACETED_MIN_FACET = 60;
/** Height-to-depth ratio past which the cabinet should ship with a wall anchor. */
const FACETED_TIP_RATIO = 3;
/** 1/4 in back panel. */
export const FACETED_BACK = 6.35;

/**
 * Derived faceted-cabinet geometry shared by the checks, parts and summaries.
 * @param {Parameters} p
 */
export function facetedLayout(p) {
  const caseH = p.height - p.base;
  const caseD = p.depth - p.blank;
  const innerH = caseH - 2 * p.case;
  const doorW = (p.width - (p.doors + 1) * p.gap) / p.doors;
  return {
    caseH,
    /** The case starts behind the doors. */
    caseY: p.blank,
    caseD,
    innerW: p.width - 2 * p.case,
    innerH,
    doorW,
    doorH: caseH - 2 * p.gap,
    doorZ: p.base + p.gap,
    doorsX: Array.from(
      { length: p.doors },
      (_, k) => p.gap + k * (doorW + p.gap),
    ),
    facetW: doorW / p.facets,
    shelfPitch: innerH / (p.shelves + 1),
    shelfD: caseD - FACETED_BACK - 20,
  };
}

/**
 * A faceted door as a closed mesh: flat back at y = blank, carved front.
 * Facet corners sit on the door's top and bottom edges at each column line
 * and alternate between the face (y = 0) and `relief` deep, the top and
 * bottom rows out of step; each column is split by a diagonal that
 * alternates direction, so every facet is a flat triangle at its own angle.
 * The two side edges stay at full thickness for the hinges. `mirror` flips
 * the pattern left to right.
 * @param {Parameters} p @param {number} x0 @param {number} z0
 * @param {number} w @param {number} h @param {boolean} mirror
 * @returns {Mesh}
 */
export function facetedDoorMesh(p, x0, z0, w, h, mirror) {
  const n = p.facets;
  /** @param {number} i @param {boolean} top */
  const depth = (i, top) =>
    i === 0 || i === n ? 0 : (i % 2 === 1) === top ? p.relief : 0;
  /** @param {number} u */
  const X = (u) => x0 + (mirror ? w - u : u);
  /** @type {[number, number, number][]} */
  const vertices = [];
  for (let i = 0; i <= n; i++)
    vertices.push([X((i * w) / n), depth(i, true), z0 + h]);
  for (let i = 0; i <= n; i++)
    vertices.push([X((i * w) / n), depth(i, false), z0]);
  /** @param {number} i */
  const T = (i) => i;
  /** @param {number} i */
  const B = (i) => n + 1 + i;
  const back = vertices.length;
  vertices.push(
    [X(0), p.blank, z0 + h],
    [X(w), p.blank, z0 + h],
    [X(0), p.blank, z0],
    [X(w), p.blank, z0],
  );
  const [BTL, BTR, BBL, BBR] = [back, back + 1, back + 2, back + 3];
  const rows = Array.from({ length: n + 1 }, (_, i) => i);
  /** @type {number[][]} */
  const faces = [];
  for (let i = 0; i < n; i++)
    faces.push(
      ...(i % 2 === 0
        ? [
            [B(i), B(i + 1), T(i)],
            [B(i + 1), T(i + 1), T(i)],
          ]
        : [
            [B(i), B(i + 1), T(i + 1)],
            [B(i), T(i + 1), T(i)],
          ]),
    );
  faces.push(
    [BBR, BBL, BTL, BTR],
    [...rows.map(T), BTR, BTL],
    [B(0), BBL, BBR, ...rows.map((i) => B(n - i))],
    [BBL, B(0), T(0), BTL],
    [B(n), BBR, BTR, T(n)],
  );
  // Mirroring reverses the winding: flip each face back to outward.
  return {
    vertices,
    faces: mirror ? faces.map((f) => [...f].reverse()) : faces,
  };
}

/** @param {Concept} d */
function facetedIssues(d) {
  const p = d.parameters;
  const l = facetedLayout(p);
  const warnings = [];
  if (p.relief > p.blank - FACETED_MIN_WEB)
    warnings.push(
      `Facet relief leaves less than ${FACETED_MIN_WEB} mm of door blank. Reduce the relief or use a thicker blank.`,
    );
  if (l.facetW < FACETED_MIN_FACET)
    warnings.push(
      `Facets are ${Math.round(l.facetW)} mm wide, too narrow to carve (${FACETED_MIN_FACET} mm or more). Use fewer facet columns or fewer doors.`,
    );
  if (p.standFoot > l.caseD)
    warnings.push(
      "Stand ends are deeper at the floor than under the case. Set the floor depth to the case depth or less.",
    );
  if (p.base - p.stretcher < 50)
    warnings.push(
      "Stand rails come within 50 mm of the floor. Lower the rail height or raise the stand.",
    );
  if (p.shelves > 0 && l.shelfPitch < 150)
    warnings.push(
      "Shelves are closer than 150 mm apart. Use fewer shelves or a taller case.",
    );
  if (l.doorW > FACETED_DOOR_MAX)
    warnings.push(
      `Each door is ${Math.round(l.doorW)} mm wide (study target ${FACETED_DOOR_MAX} mm or less for two concealed hinges). Add a door or narrow the cabinet.`,
    );
  const ratio = p.height / p.depth;
  if (ratio > FACETED_TIP_RATIO)
    warnings.push(
      `Tall for its depth (height ${ratio.toFixed(1)} × depth): ship it with an anti-tip wall anchor.`,
    );
  return warnings;
}

/** Credenza legs sit this far in from the case front and back (1 in). */
const CREDENZA_LEG_SETBACK = 25.4;
/** Shortest interior drawer opening worth building. */
const CREDENZA_MIN_DRAWER = 100;

/**
 * Derived credenza geometry shared by the checks, parts and summaries.
 * @param {Parameters} p
 */
export function credenzaLayout(p) {
  const caseH = p.height - p.base;
  const caseD = p.depth - p.panel;
  const innerW = p.width - 2 * p.case;
  const innerH = caseH - 2 * p.case;
  const bayW = (innerW - (p.doors - 1) * p.case) / p.doors;
  const doorW = (p.width - (p.doors + 1) * p.gap) / p.doors;
  const drawerBays = Math.min(p.drawerBays, p.doors);
  const firstDrawerBay = Math.floor((p.doors - drawerBays) / 2);
  const run = p.base * Math.tan(p.legSplay * DEG);
  const topCx = p.legInset + p.legTop / 2;
  const frontY = p.panel + CREDENZA_LEG_SETBACK;
  const rearY = p.depth - CREDENZA_LEG_SETBACK - p.leg;
  /** @param {string} label @param {number} side -1 left, 1 right @param {number} y */
  const leg = (label, side, y) => {
    const cx = side < 0 ? topCx : p.width - topCx;
    const cy = y + p.leg / 2;
    return {
      label,
      side,
      /** @type {RectEnd} */
      top: [cx, cy, p.legTop, p.leg],
      /** @type {RectEnd} */
      foot: [cx + side * run, cy, p.legFoot, p.leg],
    };
  };
  return {
    caseH,
    /** The case starts behind the doors. */
    caseY: p.panel,
    caseD,
    innerW,
    innerH,
    bayW,
    baysX: Array.from(
      { length: p.doors },
      (_, k) => p.case + k * (bayW + p.case),
    ),
    /** Per bay, left to right: true when it holds drawers. */
    drawerBay: Array.from(
      { length: p.doors },
      (_, k) => k >= firstDrawerBay && k < firstDrawerBay + drawerBays,
    ),
    drawerCount: drawerBays * p.drawers,
    doorW,
    doorH: caseH - 2 * p.gap,
    doorZ: p.base + p.gap,
    doorsX: Array.from(
      { length: p.doors },
      (_, k) => p.gap + k * (doorW + p.gap),
    ),
    shelfPitch: innerH / (p.shelves + 1),
    shelfD: caseD - FACETED_BACK - 20,
    openingH: innerH / p.drawers,
    boxW: bayW - p.slideAllowance,
    boxD: caseD - FACETED_BACK - 30,
    boxH: innerH / p.drawers - 25,
    /** How far a foot's centre sits outboard of the leg's top. */
    legRun: run,
    /** Outer edge of a foot, measured in from the case end (negative: past it). */
    footInset: topCx - run - p.legFoot / 2,
    frontLegY: frontY,
    rearLegY: rearY,
    /** Clear span of the long rails between the two leg pairs. */
    railSpan: p.width - 2 * (p.legInset + p.legTop),
    legs: [
      leg("Front left leg", -1, frontY),
      leg("Front right leg", 1, frontY),
      leg("Rear left leg", -1, rearY),
      leg("Rear right leg", 1, rearY),
    ],
  };
}

/** @param {Concept} d */
function credenzaIssues(d) {
  const p = d.parameters;
  const l = credenzaLayout(p);
  const warnings = [];
  if (p.drawerBays > p.doors)
    warnings.push(
      "More drawer bays than doors. There is one bay behind each door.",
    );
  if (l.railSpan < 100)
    warnings.push(
      "The two leg pairs meet in the middle. Reduce the leg inset or the leg width under the case.",
    );
  if (p.legFoot > p.legTop)
    warnings.push(
      "Legs are wider at the floor than under the case. Set the floor width to the top width or less.",
    );
  if (p.base - p.stretcher < 100)
    warnings.push(
      "Base rails come within 100 mm of the floor. Lower the rail height or raise the base.",
    );
  if (p.drawerBays > 0 && l.openingH < CREDENZA_MIN_DRAWER)
    warnings.push(
      `Drawer openings are ${Math.round(l.openingH)} mm tall (${CREDENZA_MIN_DRAWER} mm or more). Use fewer drawers or a taller case.`,
    );
  if (p.drawerBays > 0 && l.boxW < 150)
    warnings.push(
      "Drawer boxes are narrower than 150 mm. Use fewer doors or a wider case.",
    );
  if (p.drawerBays < p.doors && p.shelves > 0 && l.shelfPitch < 150)
    warnings.push(
      "Shelves are closer than 150 mm apart. Use fewer shelves or a taller case.",
    );
  if (l.doorW > FACETED_DOOR_MAX)
    warnings.push(
      `Each door is ${Math.round(l.doorW)} mm wide (study target ${FACETED_DOOR_MAX} mm or less for two concealed hinges). Add a door or narrow the credenza.`,
    );
  if (l.footInset < 0)
    warnings.push(
      `Leg feet reach ${Math.round(-l.footInset)} mm outside the case ends: a trip point. Reduce the splay or move the legs in.`,
    );
  if (p.legInset > p.width / 4)
    warnings.push(
      `Case overhangs the legs by ${Math.round(p.legInset)} mm at each end, more than a quarter of its width. Check for tipping when an end is leaned on.`,
    );
  return warnings;
}

/**
 * Headboard slat: a 7/16 x 1 7/8 in louvre blade pitched 30° from level, its
 * upper edge toward the bed. `h` and `d` are the pitched blade's envelope.
 */
const SLATBED_SLAT = (() => {
  const t = 11.1125;
  const w = 47.625;
  const a = 30 * DEG;
  return {
    t,
    w,
    /** Height the blade's faces climb, and how far forward they travel. */
    rise: w * Math.sin(a),
    run: w * Math.cos(a),
    /** A level cut through the blade, front to back. */
    cut: t / Math.sin(a),
    h: w * Math.sin(a) + t * Math.cos(a),
    d: w * Math.cos(a) + t * Math.sin(a),
    /** Blade's back edge, in from the back of the posts. */
    inset: 10,
  };
})();
/** Headboard top rail depth (2 11/16 in). */
const SLATBED_TOP_DEPTH = 68.2625;
/** Centre post thickness (1 1/16 in). */
const SLATBED_CENTRE = 26.9875;
/** Bed slat section (5/8 x 2 in) and how far its top sits below the rail tops. */
const SLATBED_DECK = { h: 15.875, w: 50.8, drop: 44.45, count: 10 };
/** Slat cleat (5/8 x 2 1/2 in) and centre beam (4 x 2 in) under the bed slats. */
const SLATBED_CLEAT = { w: 15.875, h: 63.5 };
const SLATBED_BEAM = { w: 101.6, h: 50.8 };
/** Smallest open gap between headboard slats. */
const SLATBED_MIN_GAP = 6;

/**
 * Derived slat-bed geometry shared by the checks, parts and summaries.
 * @param {Parameters} p
 */
export function slatbedLayout(p) {
  /** Rail box, outside faces. */
  const boxW = p.mattressWidth + 2 * p.reveal;
  const length = p.mattressLength + 2 * p.reveal;
  /** Overall width: the foot legs stand outside the side rails. */
  const width = boxW + 2 * p.leg;
  const tan = Math.tan(p.headboardTilt * DEG);
  const railZ = p.deckHeight - p.railHeight;
  /** Back edge of the posts at height z: plumb to the rail tops, leaning above. */
  const backY = (z) => length + Math.max(0, z - p.deckHeight) * tan;
  const slatZ0 = p.deckHeight + p.slatRise;
  const slatZ1 = p.height - p.top;
  const pitch = (slatZ1 - slatZ0) / p.slats;
  const deckZ = p.deckHeight - SLATBED_DECK.drop - SLATBED_DECK.h;
  const sideRailL = length - p.postDepth;
  /** How far the foot leg's centre line travels toward the head, floor to rail top. */
  const legRake = p.deckHeight * Math.tan(p.legSplay * DEG);
  return {
    width,
    boxW,
    length,
    /** Underside of the rails: the clearance under the bed. */
    railZ,
    backY,
    /** Overall length, the leaning headboard included. */
    overallLength: backY(p.height),
    sideRailL,
    legRake,
    /** Clear opening for the mattress between the rails. */
    openW: boxW - 2 * p.rail,
    openL: length - 2 * p.rail,
    slatZ0,
    slatPitch: pitch,
    slatGap: pitch - SLATBED_SLAT.h,
    /** Headboard slat length: outer post to outer post. */
    slatW: width - 2 * p.side,
    deckZ,
    mattressTop: deckZ + SLATBED_DECK.h + p.mattressThickness,
    deckPitch: (sideRailL - p.rail - SLATBED_DECK.w) / (SLATBED_DECK.count - 1),
    drawerH: railZ - 30,
    /** Clear floor between the side rails for the drawers. */
    drawerZone: boxW - 2 * p.rail - 50,
  };
}

/** @param {Concept} d */
function slatbedIssues(d) {
  const p = d.parameters;
  const l = slatbedLayout(p);
  const warnings = [];
  if (l.railZ < 100)
    warnings.push(
      "Less than 100 mm clear under the rails. Raise the rail top or reduce the rail height.",
    );
  if (p.height - p.deckHeight - p.top - p.slatRise < 100)
    warnings.push(
      "No room for the headboard slats. Raise the headboard, lower the first slat or reduce the top rail.",
    );
  else if (l.slatGap < SLATBED_MIN_GAP)
    warnings.push(
      `Headboard slats are ${Math.round(l.slatGap)} mm apart (${SLATBED_MIN_GAP} mm or more). Use fewer slats or a taller headboard.`,
    );
  if (p.reveal < p.rail)
    warnings.push(
      `Mattress opening is ${Math.round(l.openW)} mm wide, narrower than the mattress. Set the rail's outer face beyond the mattress to the rail thickness or more.`,
    );
  if (p.legFoot > p.legTop)
    warnings.push(
      "Foot legs are wider at the floor than at the rail top. Set the floor width to the rail-top width or less.",
    );
  if (SLATBED_CLEAT.h > p.railHeight - SLATBED_DECK.drop - SLATBED_DECK.h)
    warnings.push(
      `Slat cleats hang below the rails. Use a rail ${Math.ceil(SLATBED_CLEAT.h + SLATBED_DECK.drop + SLATBED_DECK.h)} mm tall or more.`,
    );
  if (p.postTop < SLATBED_TOP_DEPTH)
    warnings.push(
      `Head posts are narrower at the top than the ${Math.round(SLATBED_TOP_DEPTH)} mm top rail. Widen the post top.`,
    );
  if (p.side > p.leg + p.rail)
    warnings.push(
      "Head posts are thicker than the foot leg and rail together and would press into the mattress. Reduce the post thickness.",
    );
  if (p.postFoot > p.postDepth || p.postTop > p.postDepth)
    warnings.push(
      "Head posts are widest at the rails. Set the floor and top widths to the width at the rails or less.",
    );
  if (
    p.drawers > 0 &&
    p.drawers * p.drawerWidth + (p.drawers - 1) * 50 > l.drawerZone
  )
    warnings.push(
      "Storage drawers are wider than the space between the side rails. Narrow them or use fewer.",
    );
  if (p.drawers > 0 && l.railZ < 150)
    warnings.push(
      "Under 150 mm clear beneath the rails: too low for storage drawers. Raise the bed or set drawers to 0.",
    );
  if (l.mattressTop > p.height - p.top - 150)
    warnings.push(
      `Headboard rises only ${Math.round(p.height - l.mattressTop)} mm above the mattress. Raise the headboard or use a thinner mattress.`,
    );
  return warnings;
}

/** Bed slat (1 x 4 in), 12 of them, on a 1 1/2 x 1 5/8 in ledge along each side rail. */
const PANELBED_SLAT = { h: 25.4, w: 101.6, count: 12 };
const PANELBED_CLEAT = { w: 38.1, h: 41.275 };
/** Flat centre beam under the slats (1 x 5 5/8 in) on one 1 1/4 in square leg. */
const PANELBED_BEAM = { w: 142.875, h: 25.4, leg: 31.75 };
/** Mattress clearance inside the box, end to end (1/2 in). */
const PANELBED_FIT = 12.7;
/** Headboard end stile: its width across the face (1 3/4 in), from the product photos. */
const PANELBED_STILE = 44.45;
/** Top outside edge of a bed leg, in from the rail's outside face (1 11/16 in). */
const PANELBED_LEG_SIDE = 42.8625;
/**
 * Nightstand. Its base follows the product photos of the nightstand listing,
 * not the 3D file (which draws the bed's slim legs): two trestles of wide
 * board legs that taper to the floor, a short apron between each pair.
 */
const PANELBED_STAND = {
  /** Leg height; the leg's top outside edge in from the case side; trestles in from the front and back. */
  legH: 179.3875,
  legSide: 47.625,
  legEnd: 19.05,
  /** Board leg: width under the case and at the floor, thickness, and how far its outside edge rakes out (degrees). */
  legTop: 95.25,
  legFoot: 47.625,
  leg: 38.1,
  legRake: 10.5,
  /** Apron between each pair of legs, tight under the case. */
  apron: 57.15,
  /** Finger notch cut through the top edge of the drawer front, centred: width (7 3/4 in), depth (7/8 in, also its end radius) and the least wood left each side. */
  notchW: 196.85,
  notchD: 22.225,
  notchEdge: 25.4,
  /** Drawer front height and thickness; drawer box depth, front included. */
  frontH: 200.025,
  front: 19.05,
  boxD: 279.4,
  /** Drawer box stock and its clearance to the case side for the runner. */
  box: 12.7,
  runner: 12.7,
  gap: 3.175,
  /** Cable hole through the back (1 3/4 in), centred across the open shelf and this share of the way up it, and the least wood left around it. */
  cable: 44.45,
  cableRise: 0.72,
  cableEdge: 19.05,
};

/**
 * Derived panel-bed geometry shared by the checks, parts and summaries.
 * @param {Parameters} p
 */
export function panelbedLayout(p) {
  const boxW = p.mattressWidth + 2 * p.reveal;
  /** Rail box length: the foot rail's outside face to the back of the side rails. */
  const length = p.mattressLength + 2 * p.rail + PANELBED_FIT;
  const railZ = p.deckHeight - p.railHeight;
  const tan = Math.tan(p.headboardTilt * DEG);
  /** Front face of the headboard at height z; it stands where a head rail would. */
  const faceY = (z) => length - p.rail + Math.max(0, z - railZ) * tan;
  const slatZ = railZ + PANELBED_CLEAT.h;
  const stands = Math.round(p.stands);
  /** Left rail's outside face: a left nightstand shifts the bed to the right. */
  const x0 = stands > 0 ? p.standWidth + p.standGap : 0;
  const legRun = railZ * Math.tan(p.legSplay * DEG);
  /** A nightstand foot's centre sits this far outside its top's centre. */
  const standRun =
    PANELBED_STAND.legH * Math.tan(PANELBED_STAND.legRake * DEG) +
    (PANELBED_STAND.legTop - PANELBED_STAND.legFoot) / 2;
  const caseH = p.standHeight - PANELBED_STAND.legH;
  const shelfH =
    caseH - 2 * p.case - PANELBED_STAND.frontH - 2 * PANELBED_STAND.gap;
  return {
    boxW,
    length,
    railZ,
    faceY,
    x0,
    stands,
    /** Overall width, nightstands included, and length to whichever reaches furthest back: the side rails, the headboard at the rails, the head legs under it or its leaning top. */
    width: boxW + stands * (p.standWidth + p.standGap),
    overallLength: Math.max(
      length,
      faceY(railZ) + Math.max(p.headboardFoot, p.leg),
      faceY(p.height) + p.panel,
    ),
    openW: boxW - 2 * p.rail,
    /** Clear length for the mattress at the slats: foot rail to headboard face. */
    openL: faceY(slatZ + PANELBED_SLAT.h) - p.rail,
    slatZ,
    slatPitch:
      (length - 2 * p.rail - PANELBED_SLAT.w) / (PANELBED_SLAT.count - 1),
    mattressTop: slatZ + PANELBED_SLAT.h + p.mattressThickness,
    /** How far a leg's foot sits outside its top, and the foot's outside edge in from the rail face. */
    legRun,
    footInset: PANELBED_LEG_SIDE + p.legTop / 2 - legRun - p.legFoot / 2,
    standRun,
    standFootInset:
      PANELBED_STAND.legSide +
      PANELBED_STAND.legTop / 2 -
      standRun -
      PANELBED_STAND.legFoot / 2,
    /** Back of the nightstands: in line with the back of the headboard at the rails. */
    standBack: length - p.rail + p.headboardFoot,
    caseH,
    /** Open shelf height under the drawer. */
    shelfH,
    /** Cable hole diameter in each nightstand back; 0 when the open shelf or the back is too small for it. */
    cable:
      Math.min(
        2 * (1 - PANELBED_STAND.cableRise) * shelfH,
        p.standWidth - 2 * p.case,
      ) >=
      PANELBED_STAND.cable + 2 * PANELBED_STAND.cableEdge
        ? PANELBED_STAND.cable
        : 0,
  };
}

/** @param {Concept} d */
function panelbedIssues(d) {
  const p = d.parameters;
  const l = panelbedLayout(p);
  const warnings = [];
  if (l.railZ < 100)
    warnings.push(
      "Less than 100 mm clear under the rails. Raise the rail top or reduce the rail height.",
    );
  if (p.reveal < p.rail)
    warnings.push(
      `Mattress opening is ${Math.round(l.openW)} mm wide, narrower than the mattress. Set the rail's outer face beyond the mattress to the rail thickness or more.`,
    );
  if (p.railHeight < PANELBED_CLEAT.h + PANELBED_SLAT.h + 25)
    warnings.push(
      `Bed slats sit at the rail tops, so nothing holds the mattress. Use a rail ${Math.ceil(PANELBED_CLEAT.h + PANELBED_SLAT.h + 25)} mm tall or more.`,
    );
  if (p.legFoot > p.legTop)
    warnings.push(
      "Legs are wider at the floor than under the rails. Set the floor width to the width under the rails or less.",
    );
  if (p.stretcher > l.railZ - 25)
    warnings.push(
      "Leg stretcher reaches the floor. Reduce the stretcher height or raise the bed.",
    );
  if (p.legInset + p.leg > l.length / 3)
    warnings.push(
      "Foot legs sit too far up the bed to carry the foot. Reduce the leg inset.",
    );
  if (p.panel > p.headboardFoot)
    warnings.push(
      "Headboard is thicker at the top than at the rails. Set the top thickness to the thickness at the rails or less.",
    );
  if (p.height < p.deckHeight + 100)
    warnings.push(
      "Headboard stops at the rails. Raise the headboard top or lower the rails.",
    );
  if (l.stands > 0 && l.shelfH < 100)
    warnings.push(
      `Nightstand is too low for a drawer over an open shelf. Use a nightstand ${Math.ceil(p.standHeight + 100 - l.shelfH)} mm tall or more.`,
    );
  if (l.stands > 0 && p.standDepth < PANELBED_STAND.boxD + p.case + 25)
    warnings.push(
      `Nightstand is too shallow for its drawer. Use a depth of ${Math.ceil(PANELBED_STAND.boxD + p.case + 25)} mm or more.`,
    );
  const out = Math.max(-l.footInset, l.stands > 0 ? -l.standFootInset : 0);
  if (out > 0)
    warnings.push(
      `Leg feet reach ${Math.round(out)} mm outside the piece: a trip point. Reduce the splay.`,
    );
  if (l.mattressTop > p.height - 150)
    warnings.push(
      `Headboard rises only ${Math.round(p.height - l.mattressTop)} mm above the mattress. Raise the headboard or use a thinner mattress.`,
    );
  return warnings;
}

/**
 * Bed slat (1 x 4 in), 14 of them, their top flush with the frame's top so
 * frame and slats make one flat platform and the mattress rests on top of it
 * (owner, 2026-12-08; the GLB sets them 13/16 in down).
 */
const FRAMEBED_SLAT = { h: 25.4, w: 101.6, count: 14, drop: 0 };
/**
 * Slat ledge along each side board (3/4 x 1 1/2 in), its top at the slats'
 * underside: on the board's inside face when the frame is deeper than the
 * slats, otherwise doubled in width under both the board's inner edge and
 * the slat ends, screwed up into the board.
 */
const FRAMEBED_LEDGE = { w: 19.05, h: 38.1 };
/** Long rail on each trestle, under the slats, head trestle to foot trestle (1 3/8 in square). */
const FRAMEBED_LONG = 34.925;
/** Mattress clearance inside the frame, end to end and side to side (1/2 in). */
const FRAMEBED_FIT = 12.7;
/** Headboard panel ends in from the frame sides (1/4 in), as in the model. */
const FRAMEBED_HB_INSET = 6.35;
/** Slat span between supports above which more support is advised (50 in). */
const FRAMEBED_SPAN = 1270;

/**
 * Derived frame-bed geometry shared by the checks, parts and summaries.
 * @param {Parameters} p
 */
export function framebedLayout(p) {
  const width = p.mattressWidth + 2 * p.reveal + FRAMEBED_FIT;
  const length = p.mattressLength + 2 * p.reveal + FRAMEBED_FIT;
  const frameZ = p.deckHeight - p.frame;
  /** Slats are no thicker than the frame, so they never hang below it. */
  const slatH = Math.min(FRAMEBED_SLAT.h, p.frame);
  const slatZ = p.deckHeight - FRAMEBED_SLAT.drop - slatH;
  const tan = Math.tan(p.headboardTilt * DEG);
  /** Back face of the headboard at height z: flush with the frame's head end at the frame top, leaning back above it. */
  const backY = (z) => length + Math.max(0, z - p.deckHeight) * tan;
  const panelZ = p.height - p.headboardHeight;
  const panelW = width - 2 * FRAMEBED_HB_INSET;
  const openW = width - 2 * p.reveal;
  /** Clear slat span between a long rail and the centre rail. */
  const span = (width - 2 * (p.legSide + FRAMEBED_LONG) - FRAMEBED_LONG) / 2;
  return {
    width,
    length,
    frameZ,
    slatZ,
    backY,
    panelZ,
    panelW,
    /** Posts: from the frame top to the underside of the panel. */
    postH: panelZ - p.deckHeight,
    overallLength: Math.max(length, backY(p.height)),
    openW,
    openL: length - 2 * p.reveal,
    slatPitch:
      (length - 2 * p.reveal - FRAMEBED_SLAT.w) / (FRAMEBED_SLAT.count - 1),
    slatH,
    mattressTop: slatZ + slatH + p.mattressThickness,
    /** Clear height under the trestle stretchers, which hang under the long rails. */
    stretcherClear: slatZ - FRAMEBED_LONG - p.stretcher,
    span,
    /** Legs straight on their outside edge, tapered on the inside: each foot's centre sits this far outside its top's. */
    legRun: (p.legTop - p.legFoot) / 2,
  };
}

/** @param {Concept} d */
function framebedIssues(d) {
  const p = d.parameters;
  const l = framebedLayout(p);
  const warnings = [];
  if (l.stretcherClear < 75)
    warnings.push(
      "Less than 75 mm clear under the leg stretchers. Raise the frame or reduce the stretcher height.",
    );
  if (p.frame < 19)
    warnings.push(
      "Frame is too thin to carry the mattress at its edges. Use a frame 19 mm (3/4 in) thick or more.",
    );
  if (p.legFoot > p.legTop)
    warnings.push(
      "Legs are wider at the floor than under the frame. Set the floor width to the width under the frame or less.",
    );
  if (p.legInset + p.leg > l.length / 3)
    warnings.push(
      "Leg trestles sit too far in to carry the ends of the frame. Reduce the leg inset.",
    );
  if (2 * (p.legSide + p.legTop) + 100 > l.width)
    warnings.push(
      "Legs of a trestle meet in the middle. Reduce the legs' distance from the frame sides.",
    );
  if (p.legSide < p.reveal - 25)
    warnings.push(
      "Legs sit under the frame border, outside the slat ledges. Move them in to the border's width or more.",
    );
  if (l.postH < 25)
    warnings.push(
      "Headboard panel reaches down to the frame, so it does not float. Lower the panel height or raise the headboard top.",
    );
  if (2 * (p.postInset + p.side) + 100 > l.panelW)
    warnings.push(
      "Headboard posts meet in the middle. Reduce the posts' distance from the panel ends.",
    );
  if (l.panelZ < l.mattressTop)
    warnings.push(
      `Headboard panel starts ${Math.round(l.mattressTop - l.panelZ)} mm below the mattress top. Make the panel shorter or raise the headboard top so the panel starts above the mattress.`,
    );
  if (l.mattressTop > p.height - 150)
    warnings.push(
      `Headboard rises only ${Math.round(p.height - l.mattressTop)} mm above the mattress. Raise the headboard or use a thinner mattress.`,
    );
  if (l.span > FRAMEBED_SPAN)
    warnings.push(
      `Slats span ${Math.round(l.span)} mm between the long rails and the centre rail. Add support or move the trestle legs out; confirm with the maker.`,
    );
  return warnings;
}

/** Warnings that advise but don't block saving or exports. */
const ADVISORY_PREFIXES = [
  "Knee",
  "Nightstand top",
  "Headboard rises",
  "Leg feet",
  "Each door",
  "Tall for its depth",
  "Case overhangs",
  "Undermount runner fit is tight",
  "A divider tray compartment",
  "Slats span",
  "Headboard panel starts",
  "Mattress is not a standard US size",
];

/** @param {string} warning */
export const isAdvisory = (warning) =>
  ADVISORY_PREFIXES.some((prefix) => warning.startsWith(prefix));

/**
 * True when exports should be withheld: invalid input or a geometry warning
 * that isn't advisory (knee room, bed nightstand / headboard heights).
 * @param {unknown} d
 */
export function isBlocked(d) {
  if (!validConcept(d)) return true;
  return designIssues(d).some((w) => !isAdvisory(w));
}

/**
 * Part collector: numbers parts P001… and drops non-positive blanks.
 * @param {Part[]} out
 */
function partAdder(out) {
  let seq = 0;
  /** @param {string} label @param {Part["material"]} material */
  return (
    label,
    material,
    x,
    y,
    z,
    w,
    depth,
    h,
    note = "Net study size; machining and joinery allowances pending",
  ) => {
    if (!(Math.min(w, depth, h) > 0)) return undefined;
    /** @type {Part} */
    const part = {
      id: `P${String(++seq).padStart(3, "0")}`,
      label,
      material,
      x,
      y,
      z,
      w,
      d: depth,
      h,
      note,
    };
    out.push(part);
    return part;
  };
}

/**
 * Net component list derived from the parameters.
 * @param {Concept} d
 * @returns {Part[]}
 */
export function conceptParts(d) {
  const p = d.parameters;
  /** @type {Part[]} */
  const out = [];
  const add = partAdder(out);
  if (formOf(d) === "apron") {
    apronParts(p, add);
    return out;
  }
  if (formOf(d) === "bed") {
    bedParts(p, add);
    return out;
  }
  if (formOf(d) === "faceted") {
    facetedParts(p, add);
    return out;
  }
  if (formOf(d) === "credenza") {
    credenzaParts(p, add);
    return out;
  }
  if (formOf(d) === "slatbed") {
    slatbedParts(p, add);
    return out;
  }
  if (formOf(d) === "panelbed") {
    panelbedParts(p, add);
    return out;
  }
  if (formOf(d) === "framebed") {
    framebedParts(p, add);
    return out;
  }
  add(
    "Bridge worktop",

    "oak",
    p.leftWidth,
    0,
    p.height - p.top,
    p.width - p.leftWidth,
    p.depth,
    p.top,
  );
  const cabinets = [
    {
      label: "Left",
      x: 0,
      w: p.leftWidth,
      z: p.base,
      h: p.height + p.towerRise - p.base,
      n: p.leftDrawers,
    },
    {
      label: "Right",
      x: p.width - p.rightWidth,
      w: p.rightWidth,
      z: p.height - p.top - p.rightCase,
      h: p.rightCase,
      n: p.rightDrawers,
    },
  ];
  for (const c of cabinets) {
    add(`${c.label} side A`, "oak", c.x, 0, c.z, p.wall, p.depth, c.h);
    add(
      `${c.label} side B`,
      "oak",
      c.x + c.w - p.wall,
      0,
      c.z,
      p.wall,
      p.depth,
      c.h,
    );
    for (const z of [c.z, c.z + c.h - p.wall])
      add(
        `${c.label} case horizontal`,
        "oak",
        c.x + p.wall,
        0,
        z,
        c.w - 2 * p.wall,
        p.depth,
        p.wall,
      );
    add(
      `${c.label} rear panel`,
      "oak",
      c.x + p.wall,
      p.depth - p.wall,
      c.z + p.wall,
      c.w - 2 * p.wall,
      p.wall,
      c.h - 2 * p.wall,
      "Floating solid panel concept; movement and fastening unresolved",
    );
    const frontH = (c.h - 2 * p.wall - (c.n + 1) * p.gap) / c.n;
    const frontW = c.w - 2 * p.wall - 2 * p.gap;
    for (let i = 0; i < c.n; i++) {
      const z = c.z + p.wall + p.gap + i * (frontH + p.gap);
      const x = c.x + p.wall + p.gap;
      const name = `${c.label} drawer ${i + 1}`;
      for (const railZ of [z, z + frontH - p.frame])
        add(
          `${name} front rail`,
          "oak",
          x,
          -p.wall,
          railZ,
          frontW,
          p.wall,
          p.frame,
        );
      for (const railX of [x, x + frontW - p.frame])
        add(
          `${name} front stile`,
          "oak",
          railX,
          -p.wall,
          z + p.frame,
          p.frame,
          p.wall,
          frontH - 2 * p.frame,
        );
      add(
        `${name} cane`,
        "cane",
        x + p.frame,
        -5,
        z + p.frame,
        frontW - 2 * p.frame,
        3,
        frontH - 2 * p.frame,
        "Visible aperture only; add supplier retention allowance",
      );
      const boxX = c.x + p.wall + p.slideAllowance / 2;
      const boxW = c.w - 2 * p.wall - p.slideAllowance;
      const boxD = p.depth - p.wall - 35;
      const boxH = frontH - 30;
      for (const sx of [boxX, boxX + boxW - 15])
        add(
          `${name} box side`,
          "drawer",
          sx,
          10,
          z + 10,
          15,
          boxD,
          boxH,
          "15 mm study box; slide notches and dovetails unresolved",
        );
      for (const sy of [10, 10 + boxD - 15])
        add(
          `${name} box end`,
          "drawer",
          boxX + 15,
          sy,
          z + 10,
          boxW - 30,
          15,
          boxH,
        );
      add(
        `${name} bottom`,
        "drawer",
        boxX,
        10,
        z + 10,
        boxW,
        boxD,
        6,
        "6 mm bottom study; groove allowance and load capacity unresolved",
      );
      add(
        `${name} leather pull`,
        "leather",
        x + frontW / 2 - 50,
        -p.wall - 10,
        z + frontH - 24,
        100,
        4,
        15,
        "Flat study blank; fold, hole spacing and fasteners pending",
      );
    }
    const sledNote =
      "Rectangular study blank; sculpted profile and joint design pending";
    for (const sx of [c.x + 5, c.x + c.w - p.leg - 5]) {
      add(
        `${c.label} sled floor rail`,
        "oak",
        sx,
        0,
        0,
        p.leg,
        p.depth,
        p.leg,
        sledNote,
      );
      for (const sy of [0, p.depth - p.leg])
        add(
          `${c.label} sled upright`,
          "oak",
          sx,
          sy,
          p.leg,
          p.leg,
          p.leg,
          c.z - p.leg,
          sledNote,
        );
    }
  }
  add(
    "Rear shelf",
    "oak",
    p.leftWidth,
    p.depth - p.shelfDepth,
    p.height + p.shelfRise,
    p.width - p.leftWidth,
    p.shelfDepth,
    p.top,
  );
  for (const sx of [p.leftWidth + 80, p.width - 120])
    add(
      "Shelf support",
      "oak",
      sx,
      p.depth - p.shelfDepth + 30,
      p.height,
      40,
      p.shelfDepth - 60,
      p.shelfRise,
    );
  return out;
}

/**
 * Apron-desk components. Sides start behind the front overhang and run to
 * the rear edge (wall side); fronts are inset slabs flush with the sides.
 * @param {Parameters} p
 * @param {ReturnType<typeof partAdder>} add
 */
function apronParts(p, add) {
  const l = apronLayout(p);
  const front = p.frontOverhang;
  const underTop = p.height - p.top;
  add("Top", "oak", 0, 0, underTop, p.width, p.depth, p.top);
  for (const [label, x] of [
    ["Left slab side", p.overhang],
    ["Right slab side", p.width - p.overhang - p.side],
  ])
    add(
      label,
      "oak",
      x,
      front,
      0,
      p.side,
      p.depth - front,
      underTop,
      "Solid panel study; grain vertical, top attachment must allow movement",
    );
  add(
    "Drawer deck",
    "oak",
    l.x0,
    front,
    l.deckZ,
    l.span,
    p.depth - front,
    p.rail,
    "Visible underside of the apron; carries the runners",
  );
  add(
    "Rear apron rail",
    "oak",
    l.x0,
    p.depth - p.rail,
    l.deckZ + p.rail,
    l.span,
    p.rail,
    l.openingH,
    "Main racking resistance with the deck; joint to sides unresolved",
  );
  for (let i = 0; i < l.openings.length - 1; i++) {
    const o = l.openings[i];
    add(
      `Drawer divider ${i + 1}`,
      "oak",
      o.x + o.w,
      front,
      l.deckZ + p.rail,
      p.rail,
      p.depth - front - p.rail,
      l.openingH,
    );
  }
  l.openings.forEach((o, i) => {
    const name = `Drawer ${i + 1}${i === l.openings.length - 1 && l.openings.length > 1 ? " (lead)" : ""}`;
    const z = l.deckZ + p.rail;
    add(
      `${name} front`,
      "oak",
      o.x + p.gap,
      front,
      z + p.gap,
      o.w - 2 * p.gap,
      p.rail,
      l.openingH - 2 * p.gap,
      "Slab front, handle-free; finger-grip profile under the front pending",
    );
    const boxX = o.x + l.boxAllowance / 2;
    const boxW = o.w - l.boxAllowance;
    // An undermount box is fixed to the back of its front.
    const boxY = front + p.rail + (l.undermount ? 0 : 5);
    const boxZ = z + l.boxLift;
    for (const sx of [boxX, boxX + boxW - 15])
      add(
        `${name} box side`,
        "drawer",
        sx,
        boxY,
        boxZ,
        15,
        l.boxD,
        l.boxH,
        l.undermount
          ? `15 mm study box for ${UNDERMOUNT.name} runners; rear notches, hook bores and locking devices per the maker's drawing`
          : "15 mm study box; slide notches and dovetails unresolved",
      );
    for (const sy of [boxY, boxY + l.boxD - 15])
      add(
        `${name} box end`,
        "drawer",
        boxX + 15,
        sy,
        boxZ,
        boxW - 30,
        15,
        l.boxH,
      );
    add(
      `${name} bottom`,
      "drawer",
      boxX,
      boxY,
      boxZ + (l.undermount ? UNDERMOUNT.bottomRecess : 0),
      boxW,
      l.boxD,
      6,
      "6 mm bottom study; groove allowance and load capacity unresolved",
    );
    if (!l.tray) return;
    const tr = apronStudyTray(p, l, o);
    const t = APRON_TRAY.t;
    if (tr.h <= t || tr.w <= 0 || tr.d <= 0) return;
    const tx = boxX + APRON_BOX_SIDE + APRON_TRAY.play;
    const ty = boxY + APRON_BOX_SIDE + APRON_TRAY.play;
    const tz = boxZ + (l.undermount ? UNDERMOUNT.bottomRecess : 0) + 6;
    const note = "Lift-out divider tray, 1/4 in ply; half-lapped grid";
    add(`${name} tray bottom`, "drawer", tx, ty, tz, tr.w, tr.d, t, note);
    for (const y of [ty, ty + tr.d - t])
      add(
        `${name} tray front / back`,
        "drawer",
        tx,
        y,
        tz + t,
        tr.w,
        t,
        tr.wall,
      );
    for (const x of [tx, tx + tr.w - t])
      add(
        `${name} tray side`,
        "drawer",
        x,
        ty + t,
        tz + t,
        t,
        tr.d - 2 * t,
        tr.wall,
      );
    for (let r = 1; r < tr.rows; r++)
      add(
        `${name} tray cross divider`,
        "drawer",
        tx + t,
        ty + t + r * (tr.cellD + t) - t,
        tz + t,
        tr.w - 2 * t,
        t,
        tr.wall,
      );
    for (let c = 1; c < tr.cols; c++)
      add(
        `${name} tray long divider`,
        "drawer",
        tx + t + c * (tr.cellW + t) - t,
        ty + t,
        tz + t,
        t,
        tr.d - 2 * t,
        tr.wall,
      );
  });
}

/**
 * Bed components. y = 0 is the foot; the headboard panel stands behind the
 * head rail against the wall, and the nightstands hang on its face.
 * @param {Parameters} p
 * @param {ReturnType<typeof partAdder>} add
 */
function bedParts(p, add) {
  const l = bedLayout(p);
  const W = l.width;
  const L = l.length;
  const deckZ = p.deckHeight - p.deck;
  for (const [label, x] of [
    ["Left side rail", 0],
    ["Right side rail", W - p.rail],
  ])
    add(
      label,
      "oak",
      x,
      0,
      l.railZ,
      p.rail,
      L,
      p.railHeight,
      "Corner joint (bed-rail fittings or bolts) and leg attachment unresolved",
    );
  for (const [label, y] of [
    ["Foot rail", 0],
    ["Head rail", L - p.rail],
  ])
    add(label, "oak", p.rail, y, l.railZ, l.innerW, p.rail, p.railHeight);
  add(
    "Centre spine",
    "oak",
    (W - p.rail) / 2,
    p.rail,
    l.railZ,
    p.rail,
    l.innerL,
    p.railHeight - p.deck,
    "Carries the deck seam; joint to the end rails unresolved",
  );
  for (const [label, x] of [
    ["Left deck cleat", p.rail],
    ["Right deck cleat", W - p.rail - 25],
  ])
    add(
      label,
      "oak",
      x,
      p.rail,
      deckZ - 40,
      25,
      l.innerL,
      40,
      "Glued and screwed to the rail; deck rests on it",
    );
  for (const [label, x] of [
    ["Left deck panel", p.rail],
    ["Right deck panel", (W + p.rail) / 2],
  ])
    add(
      label,
      "oak",
      x,
      p.rail,
      deckZ,
      l.deckHalf,
      l.innerL,
      p.deck,
      "Sheet panel flush with the rail tops; ventilation holes pending",
    );
  for (const g of bedLegs(p)) {
    const frustum = { foot: g.foot, top: g.top };
    const b = frustumBox(frustum, 0, g.height);
    const part = add(
      g.label,
      "oak",
      b.x,
      b.y,
      b.z,
      b.w,
      b.d,
      b.h,
      g.splay
        ? `Splayed ${g.splay}° outward, tapered ${p.leg} → ${p.legFoot} mm; mounting plate or bolt to the rail pending`
        : `Straight, tapered ${p.leg} → ${p.legFoot} mm; mounting plate or bolt to the spine pending`,
    );
    if (part && (g.splay || p.legFoot !== p.leg)) part.frustum = frustum;
  }

  const panelH = p.headboardHeight - p.headboardBottom;
  add(
    "Headboard panel",
    "oak",
    l.headX,
    L,
    p.headboardBottom,
    p.headboardWidth,
    p.panel,
    panelH,
    "Veneered sheet or solid panel; wall-hung, grain horizontal",
  );
  add(
    "Headboard French cleat",
    "oak",
    l.headX + 100,
    L + p.panel,
    p.headboardHeight - 200,
    p.headboardWidth - 200,
    20,
    80,
    "Wall half fixed to studs; load rating for the nightstands unresolved",
  );

  l.standsX.forEach((sx, i) => {
    const name = i === 0 ? "Left nightstand" : "Right nightstand";
    const y0 = l.standY;
    const z0 = l.standZ;
    const sideH = p.standHeight - 2 * p.case;
    for (const [part, z] of [
      ["bottom", z0],
      ["top", p.standTop - p.case],
    ])
      add(
        `${name} ${part}`,
        "oak",
        sx,
        y0,
        z,
        p.standWidth,
        p.standDepth,
        p.case,
      );
    for (const [part, x] of [
      ["left side", sx],
      ["right side", sx + p.standWidth - p.case],
    ])
      add(
        `${name} ${part}`,
        "oak",
        x,
        y0,
        z0 + p.case,
        p.case,
        p.standDepth,
        sideH,
      );
    add(
      `${name} back`,
      "oak",
      sx + p.case,
      L - p.case,
      z0 + p.case,
      l.openingW,
      p.case,
      sideH,
      "Hangs on a cleat screwed through the headboard panel; fixing unresolved",
    );
    const front = `${name} drawer`;
    add(
      `${front} front`,
      "oak",
      sx + p.case + p.gap,
      y0,
      z0 + p.case + p.gap,
      l.openingW - 2 * p.gap,
      p.case,
      l.openingH - 2 * p.gap,
      "Slab front, handle-free; finger-grip profile under the front pending",
    );
    const boxX = sx + p.case + p.slideAllowance / 2;
    const boxY = y0 + p.case + 5;
    const boxZ = z0 + p.case + 10;
    for (const bx of [boxX, boxX + l.boxW - 15])
      add(
        `${front} box side`,
        "drawer",
        bx,
        boxY,
        boxZ,
        15,
        l.boxD,
        l.boxH,
        "15 mm study box; slide notches and dovetails unresolved",
      );
    for (const by of [boxY, boxY + l.boxD - 15])
      add(
        `${front} box end`,
        "drawer",
        boxX + 15,
        by,
        boxZ,
        l.boxW - 30,
        15,
        l.boxH,
      );
    add(
      `${front} bottom`,
      "drawer",
      boxX,
      boxY,
      boxZ,
      l.boxW,
      l.boxD,
      6,
      "6 mm bottom study; groove allowance and load capacity unresolved",
    );
  });
}

/**
 * Overall bounding box of the concept's parts (mm): every form has a size
 * even when it isn't a parameter (the bed's comes from mattress + reveal).
 * @param {Concept} d
 */
/**
 * Faceted-cabinet components: case, back, shelves, stand, carved doors.
 * @param {Parameters} p @param {ReturnType<typeof partAdder>} add
 */
function facetedParts(p, add) {
  const l = facetedLayout(p);
  for (const [side, x] of /** @type {const} */ ([
    ["Left", 0],
    ["Right", p.width - p.case],
  ]))
    add(
      `${side} case side`,
      "oak",
      x,
      l.caseY,
      p.base,
      p.case,
      l.caseD,
      l.caseH,
    );
  for (const [name, z] of /** @type {const} */ ([
    ["Case bottom", p.base],
    ["Case top", p.height - p.case],
  ]))
    add(
      name,
      "oak",
      p.case,
      l.caseY,
      z,
      l.innerW,
      l.caseD - FACETED_BACK,
      p.case,
    );
  add(
    "Back panel",
    "oak",
    p.case,
    p.depth - FACETED_BACK,
    p.base + p.case,
    l.innerW,
    FACETED_BACK,
    l.innerH,
    "1/4 in back panel; rabbet and fixing pending",
  );
  for (let k = 1; k <= p.shelves; k++)
    add(
      `Shelf ${k}`,
      "oak",
      p.case + 1,
      l.caseY + 20,
      p.base + p.case + k * l.shelfPitch - p.case / 2,
      l.innerW - 2,
      l.shelfD,
      p.case,
      "Adjustable shelf on pins; pin spacing pending",
    );
  const cy = l.caseY + l.caseD / 2;
  for (const [side, x] of /** @type {const} */ ([
    ["Left", 0],
    ["Right", p.width - p.leg],
  ])) {
    const end = add(
      `${side} stand end`,
      "oak",
      x,
      l.caseY,
      0,
      p.leg,
      l.caseD,
      p.base,
      "Slab end tapering front and back toward the floor; joints pending",
    );
    if (end)
      end.frustum = {
        foot: [x + p.leg / 2, cy, p.leg, p.standFoot],
        top: [x + p.leg / 2, cy, p.leg, l.caseD],
      };
  }
  for (const [name, y] of /** @type {const} */ ([
    ["Stand front rail", l.caseY],
    ["Stand rear rail", p.depth - p.case],
  ]))
    add(
      name,
      "oak",
      p.leg,
      y,
      p.base - p.stretcher,
      p.width - 2 * p.leg,
      p.case,
      p.stretcher,
    );
  l.doorsX.forEach((x, k) => {
    const door = add(
      `Door ${k + 1}`,
      "oak",
      x,
      0,
      l.doorZ,
      l.doorW,
      p.blank,
      l.doorH,
      "Carved door blank; facet toolpath, grain and hinge boring pending",
    );
    // Doors right of centre mirror the pattern, so the facets meet in a V.
    const mirror = x + l.doorW / 2 > p.width / 2 + 1;
    if (door)
      door.mesh = facetedDoorMesh(p, x, l.doorZ, l.doorW, l.doorH, mirror);
  });
}

/**
 * Credenza components: case, dividers, back, shelves, interior drawers,
 * doors and the leg base.
 * @param {Parameters} p @param {ReturnType<typeof partAdder>} add
 */
function credenzaParts(p, add) {
  const l = credenzaLayout(p);
  for (const [side, x] of /** @type {const} */ ([
    ["Left", 0],
    ["Right", p.width - p.case],
  ]))
    add(
      `${side} case side`,
      "oak",
      x,
      l.caseY,
      p.base,
      p.case,
      l.caseD,
      l.caseH,
    );
  for (const [name, z] of /** @type {const} */ ([
    ["Case bottom", p.base],
    ["Case top", p.height - p.case],
  ]))
    add(
      name,
      "oak",
      p.case,
      l.caseY,
      z,
      l.innerW,
      l.caseD - FACETED_BACK,
      p.case,
    );
  add(
    "Back panel",
    "oak",
    p.case,
    p.depth - FACETED_BACK,
    p.base + p.case,
    l.innerW,
    FACETED_BACK,
    l.innerH,
    "1/4 in back panel; cord cut-outs, rabbet and fixing pending",
  );
  const floorZ = p.base + p.case;
  l.baysX.forEach((bx, k) => {
    if (k > 0)
      add(
        `Divider ${k}`,
        "oak",
        bx - p.case,
        l.caseY,
        floorZ,
        p.case,
        l.caseD - FACETED_BACK,
        l.innerH,
      );
    const bay = `Bay ${k + 1}`;
    if (!l.drawerBay[k]) {
      for (let s = 1; s <= p.shelves; s++)
        add(
          `${bay} shelf ${s}`,
          "oak",
          bx + 1,
          l.caseY + 20,
          floorZ + s * l.shelfPitch - p.case / 2,
          l.bayW - 2,
          l.shelfD,
          p.case,
          "Adjustable shelf on pins; pin spacing pending",
        );
      return;
    }
    const boxX = bx + p.slideAllowance / 2;
    const boxY = l.caseY + 10;
    for (let n = 0; n < p.drawers; n++) {
      const name = `${bay} drawer ${n + 1}`;
      const boxZ = floorZ + n * l.openingH + 10;
      for (const sx of [boxX, boxX + l.boxW - 15])
        add(
          `${name} box side`,
          "drawer",
          sx,
          boxY,
          boxZ,
          15,
          l.boxD,
          l.boxH,
          "15 mm study box behind the door; slide spacers to clear the hinges and dovetails unresolved",
        );
      for (const by of [boxY, boxY + l.boxD - 15])
        add(
          `${name} box end`,
          "drawer",
          boxX + 15,
          by,
          boxZ,
          l.boxW - 30,
          15,
          l.boxH,
        );
      add(
        `${name} bottom`,
        "drawer",
        boxX,
        boxY,
        boxZ,
        l.boxW,
        l.boxD,
        6,
        "6 mm bottom study; groove allowance and load capacity unresolved",
      );
    }
  });
  l.doorsX.forEach((x, k) =>
    add(
      `Door ${k + 1}`,
      "oak",
      x,
      0,
      l.doorZ,
      l.doorW,
      p.panel,
      l.doorH,
      "Slab door on concealed soft-close hinges; integrated pull routed near the opening edge, hinge boring and grain match pending",
    ),
  );
  for (const g of l.legs) {
    const frustum = { foot: g.foot, top: g.top };
    const b = frustumBox(frustum, 0, p.base);
    const part = add(
      g.label,
      "oak",
      b.x,
      b.y,
      b.z,
      b.w,
      b.d,
      b.h,
      "Board leg tapering to the floor and leaning toward the case end; angles and leg-to-rail joint pending",
    );
    if (part) part.frustum = frustum;
  }
  const railZ = p.base - p.stretcher;
  for (const [name, y] of /** @type {const} */ ([
    ["Base front rail", l.frontLegY],
    ["Base rear rail", l.rearLegY],
  ]))
    add(
      name,
      "oak",
      p.legInset + p.legTop,
      y,
      railZ,
      l.railSpan,
      p.leg,
      p.stretcher,
      "Rail between the leg pairs under the case; the product's rail is shaped, drawn straight here",
    );
  for (const [side, x] of /** @type {const} */ ([
    ["Left", p.legInset + (p.legTop - p.leg) / 2],
    ["Right", p.width - p.legInset - (p.legTop + p.leg) / 2],
  ]))
    add(
      `${side} base cross rail`,
      "oak",
      x,
      l.frontLegY + p.leg,
      railZ,
      p.leg,
      l.rearLegY - l.frontLegY - p.leg,
      p.stretcher,
    );
}

/**
 * Slat-bed components: rail box, bed slats and their supports, foot legs,
 * head posts, louvred headboard and the rolling storage drawers.
 * @param {Parameters} p @param {ReturnType<typeof partAdder>} add
 */
function slatbedParts(p, add) {
  const l = slatbedLayout(p);
  const W = l.width;
  const L = l.length;
  /** Outside face of the left side rail. */
  const x0 = p.leg;
  add("Foot rail", "oak", x0, 0, l.railZ, l.boxW, p.rail, p.railHeight);
  for (const [side, x] of /** @type {const} */ ([
    ["Left", x0],
    ["Right", W - p.leg - p.rail],
  ]))
    add(
      `${side} side rail`,
      "oak",
      x,
      p.rail,
      l.railZ,
      p.rail,
      l.sideRailL - p.rail,
      p.railHeight,
      "Meets the head post; bed-rail fastener and joint pending",
    );
  add(
    "Head rail",
    "oak",
    p.side,
    L - p.rail,
    l.railZ,
    W - 2 * p.side,
    p.rail,
    p.railHeight,
    "Runs post to post; let into the centre post",
  );
  // Bed slats on side cleats and a centre beam.
  const innerL = l.sideRailL - p.rail;
  const inner = x0 + p.rail;
  for (const [side, x] of /** @type {const} */ ([
    ["Left", inner],
    ["Right", W - inner - SLATBED_CLEAT.w],
  ]))
    add(
      `${side} slat cleat`,
      "drawer",
      x,
      p.rail,
      l.deckZ - SLATBED_CLEAT.h,
      SLATBED_CLEAT.w,
      innerL,
      SLATBED_CLEAT.h,
      "5/8 x 2 1/2 in secondary hardwood cleat screwed to the side rail",
    );
  add(
    "Centre beam",
    "drawer",
    (W - SLATBED_BEAM.w) / 2,
    p.rail,
    l.deckZ - SLATBED_BEAM.h,
    SLATBED_BEAM.w,
    innerL,
    SLATBED_BEAM.h,
    "Foot rail to centre post on metal hangers; the model file shows no centre legs, confirm for the shop build",
  );
  for (let k = 0; k < SLATBED_DECK.count; k++)
    add(
      `Bed slat ${k + 1}`,
      "drawer",
      inner,
      p.rail + k * l.deckPitch,
      l.deckZ,
      l.openW,
      SLATBED_DECK.w,
      SLATBED_DECK.h,
      "5/8 x 2 in secondary hardwood slat, rail to rail on the cleats",
    );
  // Foot legs: flat boards outside the side rails, raked toward the head.
  for (const [name, x] of /** @type {const} */ ([
    ["Foot left leg", 0],
    ["Foot right leg", W - p.leg],
  ])) {
    const cx = x + p.leg / 2;
    const cy = p.legInset + p.legFoot / 2;
    /** @type {Frustum} */
    const f = {
      foot: [cx, cy, p.leg, p.legFoot],
      top: [cx, cy + l.legRake, p.leg, p.legTop],
    };
    const b = frustumBox(f, 0, p.deckHeight);
    const part = add(
      name,
      "oak",
      b.x,
      b.y,
      b.z,
      b.w,
      b.d,
      b.h,
      "Board leg on the outside face of the side rail, floor to rail top; fixing pending",
    );
    if (part) part.frustum = f;
  }
  // Head posts: one board each, drawn as a lower and an upper tapered solid.
  /** @param {number} z @param {number} depth @returns {[number, number]} centre y and depth */
  const section = (z, depth) => [l.backY(z) - depth / 2, depth];
  for (const [side, x] of /** @type {const} */ ([
    ["Left", 0],
    ["Right", W - p.side],
  ])) {
    const cx = x + p.side / 2;
    const [fy, fd] = section(0, p.postFoot);
    const [my, md] = section(p.deckHeight, p.postDepth);
    const [ty, td] = section(p.height, p.postTop);
    for (const [name, frustum, z, h] of /** @type {const} */ ([
      [
        `${side} head post (floor to rails)`,
        { foot: [cx, fy, p.side, fd], top: [cx, my, p.side, md] },
        0,
        p.deckHeight,
      ],
      [
        `${side} head post (rails to top)`,
        { foot: [cx, my, p.side, md], top: [cx, ty, p.side, td] },
        p.deckHeight,
        p.height - p.deckHeight,
      ],
    ])) {
      const f = /** @type {Frustum} */ (frustum);
      const b = frustumBox(f, z, h);
      const part = add(
        name,
        "oak",
        b.x,
        b.y,
        b.z,
        b.w,
        b.d,
        b.h,
        "One board from the floor to the headboard top, widest at the rails; listed in two lengths for the drawing only",
      );
      if (part) part.frustum = f;
    }
  }
  // Centre post: thinner, cut around the head rail so the mattress reaches it.
  const topZ = p.height - p.top;
  const ccx = W / 2;
  for (const [name, frustum, z, h, note] of /** @type {const} */ ([
    [
      "Centre post (floor to rails)",
      {
        foot: [ccx, ...section(0, p.postFoot)],
        top: [ccx, ...section(l.railZ, p.postDepth)],
      },
      0,
      l.railZ,
      "Under the head rail; carries the centre beam",
    ],
    [
      "Centre post (rails to top rail)",
      {
        foot: [ccx, ...section(p.deckHeight, p.rail)],
        top: [ccx, ...section(topZ, Math.min(p.postTop, SLATBED_TOP_DEPTH))],
      },
      p.deckHeight,
      topZ - p.deckHeight,
      "One board with the lower length in the model file; here it is no deeper than the head rail at the rails so the mattress reaches the rail. Notched for the slats",
    ],
  ])) {
    const [fc, fd] = [frustum.foot[1], frustum.foot[2]];
    const [tc, td] = [frustum.top[1], frustum.top[2]];
    /** @type {Frustum} */
    const f = {
      foot: [ccx, fc, SLATBED_CENTRE, fd],
      top: [ccx, tc, SLATBED_CENTRE, td],
    };
    const b = frustumBox(f, z, h);
    const part = add(name, "oak", b.x, b.y, b.z, b.w, b.d, b.h, note);
    if (part) part.frustum = f;
  }
  // Headboard between the outer posts, following the lean.
  add(
    "Headboard top rail",
    "oak",
    p.side,
    l.backY(topZ) - SLATBED_TOP_DEPTH,
    topZ,
    l.slatW,
    SLATBED_TOP_DEPTH,
    p.top,
    "Leans with the posts; drawn upright at its lower edge",
  );
  for (let k = 0; k < p.slats; k++) {
    const z =
      l.slatZ0 + k * l.slatPitch + (l.slatPitch - SLATBED_SLAT.rise) / 2;
    const back = l.backY(z) - SLATBED_SLAT.inset;
    /** @type {Frustum} */
    const f = {
      foot: [W / 2, back - SLATBED_SLAT.cut / 2, l.slatW, SLATBED_SLAT.cut],
      top: [
        W / 2,
        back - SLATBED_SLAT.run - SLATBED_SLAT.cut / 2,
        l.slatW,
        SLATBED_SLAT.cut,
      ],
    };
    const b = frustumBox(f, z, SLATBED_SLAT.rise);
    const part = add(
      `Headboard slat ${k + 1}`,
      "oak",
      b.x,
      b.y,
      b.z,
      b.w,
      b.d,
      b.h,
      "7/16 x 1 7/8 in louvre blade pitched 30°, one length post to post through the centre post; housing detail pending",
    );
    if (part) part.frustum = f;
  }
  // Rolling storage drawers under the foot.
  const span = p.drawers * p.drawerWidth + (p.drawers - 1) * 50;
  const zone0 = p.leg + p.rail + 25;
  const step =
    p.drawers > 1
      ? (l.drawerZone - span) / (p.drawers - 1) + p.drawerWidth + 50
      : 0;
  for (let k = 0; k < p.drawers; k++) {
    const name = `Storage drawer ${k + 1}`;
    const x0 = p.drawers > 1 ? zone0 + k * step : (W - p.drawerWidth) / 2;
    const y0 = p.rail + 10;
    const z0 = 15;
    const t = 19.05;
    add(
      `${name} front`,
      "oak",
      x0,
      y0,
      z0,
      p.drawerWidth,
      t,
      l.drawerH,
      "Slab front with an integrated routed pull; rolls on casters",
    );
    for (const sx of [x0, x0 + p.drawerWidth - 15])
      add(
        `${name} side`,
        "drawer",
        sx,
        y0 + t,
        z0,
        15,
        p.drawerDepth - t,
        l.drawerH,
      );
    add(
      `${name} back`,
      "drawer",
      x0 + 15,
      y0 + p.drawerDepth - 15,
      z0,
      p.drawerWidth - 30,
      15,
      l.drawerH,
    );
    add(
      `${name} bottom`,
      "drawer",
      x0 + 15,
      y0 + t,
      z0,
      p.drawerWidth - 30,
      p.drawerDepth - t - 15,
      12,
      "12 mm bottom carrying four casters; load and caster height pending",
    );
  }
}

/**
 * A pair of legs splayed out to the sides with a stretcher between them, tight
 * under the piece: the bed's trestles and the nightstands'. The stretcher's
 * ends follow the legs' inside edges.
 * @param {ReturnType<typeof partAdder>} add @param {string} name
 * @param {number} xa @param {number} xb Outside edges of the leg tops.
 * @param {number} y Front face. @param {number} h Height.
 * @param {{legTop:number; legFoot:number; leg:number; run:number; stretcher:number; rail:string}} g
 *   Leg width at the top and the floor, thickness, how far a foot's centre
 *   sits outside its top's, the stretcher's height and what the notes call it.
 */
function panelbedTrestle(add, name, xa, xb, y, h, g) {
  const cy = y + g.leg / 2;
  for (const [side, top, sign] of /** @type {const} */ ([
    ["left", xa + g.legTop / 2, -1],
    ["right", xb - g.legTop / 2, 1],
  ])) {
    /** @type {Frustum} */
    const f = {
      foot: [top + sign * g.run, cy, g.legFoot, g.leg],
      top: [top, cy, g.legTop, g.leg],
    };
    const b = frustumBox(f, 0, h);
    const part = add(
      `${name} ${side} leg`,
      "oak",
      b.x,
      b.y,
      b.z,
      b.w,
      b.d,
      b.h,
      `Tapered leg splayed out to the side; joint to the ${g.rail} pending`,
    );
    if (part) part.frustum = f;
  }
  // The legs' inside edges lean out toward the floor by this much per mm, so
  // the stretcher is longer along its bottom edge than under the piece.
  const lean = (g.run + (g.legTop - g.legFoot) / 2) / h;
  const span = xb - xa - 2 * g.legTop;
  const cx = (xa + xb) / 2;
  /** @type {Frustum} */
  const f = {
    foot: [cx, cy, span + 2 * lean * g.stretcher, g.leg],
    top: [cx, cy, span, g.leg],
  };
  const b = frustumBox(f, h - g.stretcher, g.stretcher);
  const part = add(
    `${name} ${g.rail}`,
    "oak",
    b.x,
    b.y,
    b.z,
    b.w,
    b.d,
    b.h,
    "Between the legs, tight under the piece; ends cut to the leg splay",
  );
  if (part && lean > 0) part.frustum = f;
}

/**
 * Panel-bed components: rail box, bed slats and their supports, the two leg
 * trestles, the headboard panel and the nightstands.
 * @param {Parameters} p @param {ReturnType<typeof partAdder>} add
 */
function panelbedParts(p, add) {
  const l = panelbedLayout(p);
  const x0 = l.x0;
  const L = l.length;
  const inner = x0 + p.rail;
  const innerL = L - 2 * p.rail;
  add("Foot rail", "oak", x0, 0, l.railZ, l.boxW, p.rail, p.railHeight);
  for (const [side, x] of /** @type {const} */ ([
    ["Left", x0],
    ["Right", x0 + l.boxW - p.rail],
  ]))
    add(
      `${side} side rail`,
      "oak",
      x,
      p.rail,
      l.railZ,
      p.rail,
      L - p.rail,
      p.railHeight,
      "Runs past the headboard panel; bed-rail fastener and joint pending",
    );
  for (const [side, x] of /** @type {const} */ ([
    ["Left", inner],
    ["Right", x0 + l.boxW - p.rail - PANELBED_CLEAT.w],
  ]))
    add(
      `${side} slat ledge`,
      "oak",
      x,
      p.rail,
      l.railZ,
      PANELBED_CLEAT.w,
      innerL,
      PANELBED_CLEAT.h,
      "1 1/2 x 1 5/8 in ledge along the foot of the side rail; glued or one piece with the rail, to confirm",
    );
  add(
    "Centre beam",
    "drawer",
    x0 + (l.boxW - PANELBED_BEAM.w) / 2,
    p.rail,
    l.slatZ - PANELBED_BEAM.h,
    PANELBED_BEAM.w,
    innerL,
    PANELBED_BEAM.h,
    "1 x 5 5/8 in flat beam under the slats, foot rail to headboard; hangers pending",
  );
  add(
    "Centre leg",
    "drawer",
    x0 + (l.boxW - PANELBED_BEAM.leg) / 2,
    p.rail + (innerL - PANELBED_BEAM.leg) / 2,
    0,
    PANELBED_BEAM.leg,
    PANELBED_BEAM.leg,
    l.slatZ - PANELBED_BEAM.h,
    "1 1/4 in square leg under the middle of the beam",
  );
  for (let k = 0; k < PANELBED_SLAT.count; k++)
    add(
      `Bed slat ${k + 1}`,
      "drawer",
      inner,
      p.rail + k * l.slatPitch,
      l.slatZ,
      l.openW,
      PANELBED_SLAT.w,
      PANELBED_SLAT.h,
      "1 x 4 in secondary hardwood slat, rail to rail on the ledges",
    );
  const xa = x0 + PANELBED_LEG_SIDE;
  const xb = x0 + l.boxW - PANELBED_LEG_SIDE;
  const bedLeg = {
    legTop: p.legTop,
    legFoot: p.legFoot,
    leg: p.leg,
    run: l.legRun,
    stretcher: p.stretcher,
    rail: "stretcher",
  };
  panelbedTrestle(add, "Foot", xa, xb, p.legInset, l.railZ, bedLeg);
  panelbedTrestle(add, "Head", xa, xb, L - p.rail, l.railZ, bedLeg);
  // Headboard: a panel between two end stiles, all between the side rails,
  // leaning back and thinning together.
  const hbH = p.height - l.railZ;
  const stile = Math.min(PANELBED_STILE, l.openW / 4);
  /** @param {number} cx @param {number} w @returns {Frustum} */
  const lean = (cx, w) => ({
    foot: [cx, l.faceY(l.railZ) + p.headboardFoot / 2, w, p.headboardFoot],
    top: [cx, l.faceY(p.height) + p.panel / 2, w, p.panel],
  });
  const hbX = x0 + p.rail;
  for (const [label, cx, w, note] of /** @type {const} */ ([
    [
      "Headboard left stile",
      hbX + stile / 2,
      stile,
      "Upright end stile, grain vertical, framing the panel's end grain; joint to the panel pending",
    ],
    [
      "Headboard panel",
      hbX + l.openW / 2,
      l.openW - 2 * stile,
      "Solid glued-up panel, grain horizontal, between the end stiles, closing the head of the box; the model file curves its back face, drawn here flat",
    ],
    [
      "Headboard right stile",
      hbX + l.openW - stile / 2,
      stile,
      "Upright end stile, grain vertical, framing the panel's end grain; joint to the panel pending",
    ],
  ])) {
    const f = lean(cx, w);
    const b = frustumBox(f, l.railZ, hbH);
    const part = add(label, "oak", b.x, b.y, b.z, b.w, b.d, b.h, note);
    if (part) part.frustum = f;
  }
  // Nightstands: the first on the left, the second on the right.
  const S = PANELBED_STAND;
  const t = p.case;
  for (let k = 0; k < l.stands; k++) {
    const name = `${k === 0 ? "Left" : "Right"} nightstand`;
    const sx = k === 0 ? 0 : x0 + l.boxW + p.standGap;
    const sy = l.standBack - p.standDepth;
    const z0 = S.legH;
    add(
      `${name} top`,
      "oak",
      sx,
      sy,
      p.standHeight - t,
      p.standWidth,
      p.standDepth,
      t,
    );
    add(`${name} bottom`, "oak", sx, sy, z0, p.standWidth, p.standDepth, t);
    for (const [side, x] of /** @type {const} */ ([
      ["left", sx],
      ["right", sx + p.standWidth - t],
    ]))
      add(
        `${name} ${side} side`,
        "oak",
        x,
        sy,
        z0 + t,
        t,
        p.standDepth,
        l.caseH - 2 * t,
      );
    const back = add(
      `${name} back`,
      "oak",
      sx + t,
      l.standBack - t,
      z0 + t,
      p.standWidth - 2 * t,
      t,
      l.caseH - 2 * t,
      l.cable
        ? "1 3/4 in cable hole through the panel, centred across the open shelf and high in it"
        : "No cable hole: the open shelf is too small for one",
    );
    if (back && l.cable)
      back.mesh = holedPanelMesh(
        back,
        sx + p.standWidth / 2,
        z0 + t + S.cableRise * l.shelfH,
        l.cable,
      );
    const frontW = p.standWidth - 2 * t - 2 * S.gap;
    const frontZ = p.standHeight - t - S.gap - S.frontH;
    const notched = frontW >= S.notchW + 2 * S.notchEdge;
    const drawerFront = add(
      `${name} drawer front`,
      "oak",
      sx + t + S.gap,
      sy,
      frontZ,
      frontW,
      S.front,
      S.frontH,
      `${notched ? "7 3/4 x 7/8 in finger notch cut through the top edge, centred, ends rounded" : "No finger notch drawn: the front is too narrow for it"}; the model file laps the front over the case sides, drawn here inset`,
    );
    if (drawerFront && notched)
      drawerFront.mesh = notchedPanelMesh(drawerFront, S.notchW, S.notchD);
    const boxW = p.standWidth - 2 * t - 2 * S.runner;
    const boxX = sx + t + S.runner;
    const boxH = S.frontH - 25.4;
    const boxL = S.boxD - S.front;
    for (const x of [boxX, boxX + boxW - S.box])
      add(
        `${name} drawer side`,
        "drawer",
        x,
        sy + S.front,
        frontZ + 12.7,
        S.box,
        boxL,
        boxH,
      );
    add(
      `${name} drawer back`,
      "drawer",
      boxX + S.box,
      sy + S.boxD - S.box,
      frontZ + 12.7,
      boxW - 2 * S.box,
      S.box,
      boxH,
    );
    add(
      `${name} drawer bottom`,
      "drawer",
      boxX + S.box,
      sy + S.front,
      frontZ + 12.7,
      boxW - 2 * S.box,
      boxL - S.box,
      6.35,
      "1/4 in bottom; groove detail pending",
    );
    for (const [end, y] of /** @type {const} */ ([
      ["front", sy + S.legEnd],
      ["back", l.standBack - S.legEnd - S.leg],
    ]))
      panelbedTrestle(
        add,
        `${name} ${end}`,
        sx + S.legSide,
        sx + p.standWidth - S.legSide,
        y,
        S.legH,
        {
          legTop: S.legTop,
          legFoot: S.legFoot,
          leg: S.leg,
          run: l.standRun,
          stretcher: S.apron,
          rail: "apron",
        },
      );
  }
}

/**
 * Frame-bed components: the border frame, slat ledges and slats, the two leg
 * trestles with their long rails, and the floating headboard on its posts.
 * @param {Parameters} p @param {ReturnType<typeof partAdder>} add
 */
function framebedParts(p, add) {
  const l = framebedLayout(p);
  const W = l.width;
  const L = l.length;
  const b = p.reveal;
  for (const [end, y] of /** @type {const} */ ([
    ["Foot", 0],
    ["Head", L - b],
  ]))
    add(
      `${end} frame board`,
      "oak",
      0,
      y,
      l.frameZ,
      W,
      b,
      p.frame,
      "Full-width border board; corner joint to the side boards pending (the model draws the frame as one piece)",
    );
  for (const [side, x] of /** @type {const} */ ([
    ["Left", 0],
    ["Right", W - b],
  ]))
    add(
      `${side} frame board`,
      "oak",
      x,
      b,
      l.frameZ,
      b,
      L - 2 * b,
      p.frame,
      "Border board between the end boards; corner joint pending",
    );
  // A slat as deep as the frame leaves no inside face to fix a ledge to.
  const under = l.slatZ <= l.frameZ + 1e-6;
  const ledgeW = under ? 2 * FRAMEBED_LEDGE.w : FRAMEBED_LEDGE.w;
  for (const [side, x] of /** @type {const} */ ([
    ["Left", under ? b - FRAMEBED_LEDGE.w : b],
    ["Right", W - b - FRAMEBED_LEDGE.w],
  ]))
    add(
      `${side} slat ledge`,
      "oak",
      x,
      b,
      l.slatZ - FRAMEBED_LEDGE.h,
      ledgeW,
      L - 2 * b,
      FRAMEBED_LEDGE.h,
      under
        ? "1 1/2 x 1 1/2 in ledge under the side board's inner edge and the slat ends, screwed up into the board"
        : "3/4 x 1 1/2 in ledge on the inside of the side board, under the slat ends",
    );
  for (let k = 0; k < FRAMEBED_SLAT.count; k++)
    add(
      `Bed slat ${k + 1}`,
      "drawer",
      b,
      b + k * l.slatPitch,
      l.slatZ,
      l.openW,
      FRAMEBED_SLAT.w,
      l.slatH,
      "1 x 4 in secondary hardwood slat on the ledges, long rails and centre rail, its top flush with the frame top",
    );
  const xa = p.legSide;
  const xb = W - p.legSide;
  const leg = {
    legTop: p.legTop,
    legFoot: p.legFoot,
    leg: p.leg,
    run: l.legRun,
    stretcher: p.stretcher,
    rail: "stretcher",
  };
  // The legs stop under the long rails, which carry the slats and the frame.
  const legH = l.slatZ - FRAMEBED_LONG;
  panelbedTrestle(add, "Foot", xa, xb, p.legInset, legH, leg);
  panelbedTrestle(add, "Head", xa, xb, L - p.legInset - p.leg, legH, leg);
  for (const [side, x] of /** @type {const} */ ([
    ["Left", xa],
    ["Right", xb - FRAMEBED_LONG],
  ]))
    add(
      `${side} long rail`,
      "oak",
      x,
      b,
      legH,
      FRAMEBED_LONG,
      L - 2 * b,
      FRAMEBED_LONG,
      "1 3/8 in square rail on the trestle legs under the slats, end board to end board; simplified from the model",
    );
  // Centre support (the listing: "Central support included"): a rail down the
  // middle under the slats, resting on both trestle stretchers, with a leg to
  // the floor at mid-length.
  add(
    "Centre rail",
    "oak",
    W / 2 - FRAMEBED_LONG / 2,
    b,
    legH,
    FRAMEBED_LONG,
    L - 2 * b,
    FRAMEBED_LONG,
    "1 3/8 in square centre support under the slats, on the two trestle stretchers",
  );
  add(
    "Centre support leg",
    "oak",
    W / 2 - p.leg / 2,
    L / 2 - p.leg / 2,
    0,
    p.leg,
    p.leg,
    legH,
    "Square leg under the centre rail at mid-length, floor to rail; set back from view",
  );
  // Headboard: posts from the frame top up into the panel's underside, the
  // panel above them, all leaning back together.
  const cx = W / 2;
  /** @param {number} z @param {number} t */
  const centreY = (z, t) => l.backY(z) - t / 2;
  /** @type {Frustum} */
  const panel = {
    foot: [cx, centreY(l.panelZ, p.panel), l.panelW, p.panel],
    top: [cx, centreY(p.height, p.panel), l.panelW, p.panel],
  };
  const pb = frustumBox(panel, l.panelZ, p.headboardHeight);
  const part = add(
    "Headboard panel",
    "oak",
    pb.x,
    pb.y,
    pb.z,
    pb.w,
    pb.d,
    pb.h,
    "Solid glued-up panel, grain horizontal, held clear above the frame on the two posts",
  );
  if (part) part.frustum = panel;
  const half = l.panelW / 2;
  for (const [side, px] of /** @type {const} */ ([
    ["left", cx - half + p.postInset + p.side / 2],
    ["right", cx + half - p.postInset - p.side / 2],
  ])) {
    /** @type {Frustum} */
    const f = {
      foot: [px, centreY(p.deckHeight, p.panel), p.side, p.side],
      top: [px, centreY(l.panelZ, p.panel), p.side, p.side],
    };
    const bx = frustumBox(f, p.deckHeight, l.postH);
    const post = add(
      `Headboard ${side} post`,
      "oak",
      bx.x,
      bx.y,
      bx.z,
      bx.w,
      bx.d,
      bx.h,
      "Square post leaning with the panel, from the head frame board into the panel's underside; joints and the fixing through the frame pending",
    );
    if (post) post.frustum = f;
  }
}

export function overallSize(d) {
  const parts = conceptParts(d);
  const span = (lo, size) => {
    const min = Math.min(...parts.map((x) => x[lo]));
    const max = Math.max(...parts.map((x) => x[lo] + x[size]));
    return Math.round(max - min);
  };
  return {
    width: span("x", "w"),
    depth: span("y", "d"),
    height: span("z", "h"),
  };
}

/** Cubic millimetres in one board foot (144 in³). */
const MM3_PER_BOARD_FOOT = 2359737.216;

/**
 * Totals per material, plus net oak board feet (not a stock order quantity).
 * @param {Concept} d
 */
export function materialSchedule(d) {
  const totals = {};
  for (const part of conceptParts(d)) {
    const t = (totals[part.material] ||= { count: 0, netVolumeMm3: 0 });
    t.count += 1;
    t.netVolumeMm3 += partVolume(part);
  }
  return {
    byMaterial: totals,
    oakBoardFeet: Number(
      ((totals.oak?.netVolumeMm3 || 0) / MM3_PER_BOARD_FOOT).toFixed(1),
    ),
    specification: {
      wood: d.wood,
      finish: d.finish,
      cane: d.cane,
      leather: d.leather,
    },
  };
}

/**
 * Illustrative repeat-unit budget in USD. Allowances do not scale with size;
 * excludes mirror, freight, taxes, tooling and profit.
 * @param {Concept} d
 */
export function costEstimate(d) {
  const c = d.costs;
  const form = formOf(d);
  const drawers =
    form === "apron"
      ? d.parameters.drawers
      : form === "bed"
        ? 2
        : form === "faceted"
          ? 0
          : form === "credenza"
            ? credenzaLayout(d.parameters).drawerCount
            : form === "slatbed"
              ? d.parameters.drawers
              : form === "panelbed"
                ? panelbedLayout(d.parameters).stands
                : form === "framebed"
                  ? 0
                  : d.parameters.leftDrawers + d.parameters.rightDrawers;
  // Doors: `slide` is the hinge pair (and push latch, faceted) for each door.
  const doors =
    form === "faceted" || form === "credenza" ? d.parameters.doors : 0;
  const materials =
    c.oak +
    c.drawer +
    c.cane +
    (drawers + doors) * (c.leather + c.slide) +
    c.other +
    c.finish;
  const labor = c.hours * c.rate;
  const subtotal = materials + labor + c.packaging;
  return {
    drawers,
    doors,
    materials,
    labor,
    subtotal,
    // subtotal × (100 + %) is exact in cents; × (1 + %/100) drifts below .5.
    total: Math.round(subtotal * (100 + c.contingency)) / 100,
  };
}

/** First paragraph of the brief (≤ 450 chars): later paragraphs are notes. @param {Concept} d */
const briefLead = (d) =>
  d.brief
    .split(/\n\s*\n/)[0]
    .trim()
    .slice(0, 450);

/**
 * Inches for prompts and labels, to the nearest 1/2 in: 1604 → "63 in",
 * 40 → "1 1/2 in". Shop-facing text is imperial; the model stays in mm.
 * @param {number} mm
 */
export function inchText(mm) {
  const halves = Math.round((mm / 25.4) * 2);
  const whole = Math.floor(halves / 2);
  const half = halves % 2 ? "1/2" : "";
  return `${whole && half ? `${whole} ${half}` : whole ? whole : half || 0} in`;
}

/**
 * The nightstand sentence of the panel bed's render prompt.
 * @param {Parameters} p @param {ReturnType<typeof panelbedLayout>} l
 */
const panelbedStandsText = (p, l) =>
  l.stands === 0
    ? "No nightstands."
    : `Exactly ${l.stands} matching freestanding ${l.stands === 1 ? "nightstand stands" : "nightstands stand"} beside the head of the bed${l.stands === 2 ? ", one each side" : ""}, not attached to it: a small plain square case ${inchText(p.standWidth)} wide, ${inchText(p.standDepth)} deep and ${inchText(p.standHeight)} tall overall, with exactly 1 flat drawer at the top over 1 open shelf${l.cable ? " with a small round cable hole in its back" : ""}, a small finger notch in the top edge of the drawer front and no other hardware, on four wide flat board legs that taper toward the floor and lean out to the sides, each pair joined by a short apron under the case.`;

/**
 * Photoreal render prompt for an image model, dimensions in inches. Does not
 * lock geometry.
 * @param {Concept} d
 */
export function renderPrompt(d) {
  const p = d.parameters;
  if (formOf(d) === "framebed") {
    const l = framebedLayout(p);
    return `Photorealistic interior product visualization of a premium MODERNCRE8VE platform bed with a floating headboard. ${briefLead(d)} Primary wood: ${d.wood}. Finish: ${d.finish}. Bed ${inchText(l.width)} wide and ${inchText(l.overallLength)} long overall, headboard top ${inchText(p.height)} above the floor. The base is one flat frame of wide boards, ${inchText(p.frame)} thick and ${inchText(p.reveal)} wide all round the mattress, its underside ${inchText(l.frameZ)} above the floor; the frame and the slats inside it make one flat low platform, and the mattress rests on top of it with the frame showing as a slim border all round, plain white bedding. Under the frame, exactly two trestles: at the head and at the foot, each set about ${inchText(p.legInset)} in from the end, two slim legs ${inchText(p.legSide)} in from the sides, straight on the outside and tapering on the inside toward the floor, joined by a straight stretcher tight under the frame. No legs at the corners: the frame overhangs the trestles and seems to float. The headboard is one plain solid wood rectangle ${inchText(l.panelW)} wide and ${inchText(p.headboardHeight)} tall, no slats and no upholstery, held about ${inchText(l.postH)} clear above the frame on exactly two slim square posts${p.headboardTilt ? `, the whole headboard leaning back about ${Math.round(p.headboardTilt)}°` : ""}. Calm neutral bedroom, warm daylight, three-quarter view from the foot, whole bed in frame. No text, labels or watermark. Concept visualization only; no dimensional accuracy claim.`.slice(
      0,
      1900,
    );
  }
  if (formOf(d) === "panelbed") {
    const l = panelbedLayout(p);
    const stands = panelbedStandsText(p, l);
    return `Photorealistic interior product visualization of a premium MODERNCRE8VE bed with a solid panel headboard. ${briefLead(d)} Primary wood: ${d.wood}. Finish: ${d.finish}. Bed ${inchText(l.boxW)} wide and ${inchText(l.overallLength)} long overall, headboard top ${inchText(p.height)} above the floor. A plain rail box of boards ${inchText(p.railHeight)} tall, its top edge ${inchText(p.deckHeight)} above the floor with ${inchText(l.railZ)} of open space beneath; the mattress sits down inside the rails, plain white bedding. The headboard is one solid flat wood panel as wide as the mattress, horizontal grain between 2 narrow upright end stiles, no slats, no upholstery and no gaps${p.headboardTilt ? `, leaning back about ${Math.round(p.headboardTilt)}°` : ""}, thick where it meets the rails and thinning to a slim top edge. Exactly four bed legs, one near each corner under the rails, each ${inchText(p.leg)} thick, slightly tapered toward the floor${p.legSplay ? " and splayed out to the sides" : ""}, the two at the foot joined by a straight stretcher tight under the foot rail. ${stands} Calm neutral bedroom, warm daylight, three-quarter view from the foot, whole bed${l.stands ? " and nightstands" : ""} in frame. No text, labels or watermark. Concept visualization only; no dimensional accuracy claim.`.slice(
      0,
      1900,
    );
  }
  if (formOf(d) === "slatbed") {
    const l = slatbedLayout(p);
    const storage =
      p.drawers === 0
        ? "Open floor under the bed, no drawers."
        : `Exactly ${p.drawers} low wooden storage ${p.drawers === 1 ? "box" : "boxes"} on the floor under the foot rail, ${p.drawers === 1 ? "its" : "each"} plain slab front ${inchText(p.drawerWidth)} wide with one small recessed wood pull.`;
    return `Photorealistic interior product visualization of a premium MODERNCRE8VE platform bed with a slatted headboard. ${briefLead(d)} Primary wood: ${d.wood}. Finish: ${d.finish}. Bed ${inchText(l.width)} wide and ${inchText(l.overallLength)} long overall, headboard top ${inchText(p.height)} above the floor. A plain rail box of boards ${inchText(p.railHeight)} tall, its top edge ${inchText(p.deckHeight)} above the floor with ${inchText(l.railZ)} of open space beneath; the mattress sits down inside the rails, plain white bedding. The headboard is an open louvre: a top rail over exactly ${p.slats} slim angled slats, each one long piece running the full width, open gaps between them with the wall visible through${p.headboardTilt ? `; the whole headboard leans back about ${Math.round(p.headboardTilt)}°` : ""}. Exactly three flat board posts carry it, one at each head corner and a thinner one at the centre, each from the floor to the top of the headboard: edge-on from the foot, ${inchText(p.postDepth)} wide from the side at the rails, narrowing toward the floor and the top. No legs under the foot corners: one flat board leg is fixed to the outside face of each side rail about ${inchText(p.legInset)} in from the foot end, thin from the front, ${inchText(p.legTop)} wide at the rail and narrower at the floor${p.legSplay ? ", raked so its foot sits nearer the foot of the bed" : ""}. ${storage} Calm neutral bedroom, warm daylight, three-quarter view from the foot, whole bed in frame. No text, labels or watermark. Concept visualization only; no dimensional accuracy claim.`.slice(
      0,
      1900,
    );
  }
  if (formOf(d) === "credenza") {
    const l = credenzaLayout(p);
    return `Photorealistic studio product visualization of a premium MODERNCRE8VE credenza. ${briefLead(d)} Primary wood: ${d.wood}. Finish: ${d.finish}. Credenza ${inchText(p.width)} wide, ${inchText(p.depth)} deep and ${inchText(p.height)} tall overall: a plain rectangular case ${inchText(l.caseH)} tall, clearly longer than it is high, raised ${inchText(p.base)} off the floor. The front is exactly ${p.doors} flat slab doors side by side, all the same width, covering the whole case with thin even gaps and continuous horizontal grain; no drawers show on the outside. Each door has one small vertical wood pull set flush into its face near the top of its opening edge. The base is four flat board legs set well in from the ends, each about ${inchText(p.legTop)} wide under the case and tapering to ${inchText(p.legFoot)} at the floor${p.legSplay ? `, leaning outward toward the ends of the credenza by about ${p.legSplay}°` : ", standing straight"}, joined by a straight rail tight under the case. Warm neutral seamless background, soft daylight, straight-on front view at case height, full piece in frame. No text, labels, props covering the piece or watermark. Concept visualization only; no dimensional accuracy claim.`.slice(
      0,
      1500,
    );
  }
  if (formOf(d) === "faceted") {
    const l = facetedLayout(p);
    const doors =
      p.doors === 1
        ? "a single handle-free door"
        : `exactly ${p.doors} handle-free doors side by side`;
    return `Photorealistic studio product visualization of a premium MODERNCRE8VE tall cabinet with a faceted front. ${briefLead(d)} Primary wood: ${d.wood}. Finish: ${d.finish}. Cabinet ${inchText(p.width)} wide, ${inchText(p.depth)} deep and ${inchText(p.height)} tall overall: a plain square case on a low stand ${inchText(p.base)} high, two slab ends tapering toward the floor joined by a recessed rail. The front is ${doors}, push to open with no hardware, covering the whole case; their faces are carved into a relief of long, thin triangular facets, ${p.facets} columns across each door with diagonal folds${p.doors > 1 ? " mirrored about the centre so the facets meet in a V" : ""}, up to ${inchText(p.relief)} deep, each facet a flat plane at its own angle catching the light differently. Facet columns about ${inchText(l.facetW)} wide. Warm neutral seamless background, soft raking daylight from one side to show the facets, three-quarter front view, full piece in frame. No text, labels, props covering the piece or watermark. Concept visualization only; no dimensional accuracy claim.`.slice(
      0,
      1500,
    );
  }
  if (formOf(d) === "bed") {
    const l = bedLayout(p);
    return `Photorealistic interior product visualization of a premium MODERNCRE8VE platform bed with floating nightstands. ${briefLead(d)} Primary wood: ${d.wood}. Finish: ${d.finish}. Low rail-box platform ${inchText(l.width)} wide and ${inchText(l.length)} long, deck ${inchText(p.deckHeight)} above the floor, on six slim legs${p.legFoot < p.leg ? " tapering toward the floor" : ""}${p.legSplay ? `, the four corner legs splayed ${p.legSplay}° outward to the sides and the two centre legs straight` : ""}; the mattress sits on the platform with a ${inchText(p.reveal)} wood reveal at the sides and foot, plain white bedding. Behind it a single wide wood headboard panel ${inchText(p.headboardWidth)} wide hangs on the wall from ${inchText(p.headboardBottom)} to ${inchText(p.headboardHeight)} above the floor. Exactly 2 floating nightstands, one each side, mounted on the headboard panel with no legs, each ${inchText(p.standWidth)} wide with exactly 1 handle-free drawer. Calm neutral bedroom, warm daylight, three-quarter view from the foot, whole bed and both nightstands in frame. No text, labels or watermark. Concept visualization only; no dimensional accuracy claim.`.slice(
      0,
      1500,
    );
  }
  if (formOf(d) === "apron") {
    const l = apronLayout(p);
    const [first, ...rest] = l.openings;
    const lead = rest.at(-1)?.w ?? first.w;
    const others = l.openings.slice(0, -1).map((o) => o.w);
    const sizing = others.every((w) => Math.abs(w - lead) < 1)
      ? "all the same width"
      : lead > Math.max(...others)
        ? "the rightmost one widest"
        : "the rightmost one narrowest";
    const drawers =
      p.drawers === 1
        ? "Exactly 1 drawer in the apron"
        : `Exactly ${p.drawers} drawers side by side in the apron, ${sizing}`;
    return `Photorealistic studio product visualization of a premium MODERNCRE8VE slab-side vanity / desk. ${briefLead(d)} Primary wood: ${d.wood}. Finish: ${d.finish}. ${drawers}; flat slab drawer fronts with no hardware. Study envelope ${inchText(p.width)} wide, ${inchText(p.depth)} deep, ${inchText(p.height)} worktop height. Thin top on two full-height solid side panels that reach the floor, no legs, ${inchText(p.apron)} apron, open knee space about ${inchText(l.kneeClearance)} high. Warm neutral seamless background, physically plausible oak grain, soft daylight, three-quarter front view, full piece in frame. No text, labels, props covering the piece or watermark. Concept visualization only; no dimensional accuracy claim.`.slice(
      0,
      1500,
    );
  }
  return `Photorealistic studio product visualization of a premium MODERNCRE8VE asymmetric vanity / desk. ${briefLead(d)} Primary wood: ${d.wood}. Finish: ${d.finish}. Drawer inserts: ${d.cane}. Pulls: ${d.leather}, discreet fasteners. Exactly ${p.leftDrawers} left drawers and ${p.rightDrawers} right drawers. Study envelope ${inchText(p.width)} wide, ${inchText(p.depth)} deep, ${inchText(p.height)} worktop height. Left tower ${inchText(p.leftWidth)} wide, right case ${inchText(p.rightWidth)} wide, knee opening ${inchText(p.width - p.leftWidth - p.rightWidth)}. Sculpted sled bases, softened corners, elevated slim rear shelf. Warm neutral seamless background, physically plausible oak grain and woven texture, soft daylight, three-quarter front view, full piece in frame. No text, labels, props covering the piece or watermark. Concept visualization only; no dimensional accuracy claim.`.slice(
    0,
    1500,
  );
}

/** @param {Concept} d */
export function toCsv(d) {
  const rows = [
    [
      "Part",
      "Description",
      "Material",
      "X mm",
      "Y mm",
      "Z mm",
      "Width mm",
      "Depth mm",
      "Height mm",
      "Note",
    ],
    ...conceptParts(d).map((p) => [
      p.id,
      p.label,
      p.material,
      p.x,
      p.y,
      p.z,
      p.w,
      p.d,
      p.h,
      p.note,
    ]),
  ];
  return rows
    .map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(","))
    .join("\n");
}

/** CadQuery Python that writes a neutral STEP assembly when run externally. @param {Concept} d */
export function toCadQuery(d) {
  return `# ${EXPORT_NOTICE}
# Install CadQuery in a Python environment, then run this file.
# Component snapshot plus neutral STEP assembly; regenerate after parameter changes.
import cadquery as cq
import json

parameters = json.loads(${JSON.stringify(JSON.stringify(d.parameters))})
# Component study generated from the parameter snapshot above.
parts = json.loads(${JSON.stringify(JSON.stringify(conceptParts(d)))})
assembly = cq.Assembly(name="MODERNCRE8VE_concept")
def rect(end, z):
    cx, cy, sx, sy = end
    return cq.Wire.makePolygon([cq.Vector(cx + u * sx / 2, cy + v * sy / 2, z) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))], close=True)
for p in parts:
    if "mesh" in p:  # carved, faceted door: a shell of its planar faces
        m = p["mesh"]
        faces = [cq.Face.makeFromWires(cq.Wire.makePolygon([cq.Vector(*m["vertices"][i]) for i in f], close=True)) for f in m["faces"]]
        solid = cq.Workplane("XY").add(cq.Solid.makeSolid(cq.Shell.makeShell(faces)))
    elif "frustum" in p:  # splayed / tapered leg: ruled loft between its ends
        f = p["frustum"]
        solid = cq.Workplane("XY").add(cq.Solid.makeLoft([rect(f["foot"], p["z"]), rect(f["top"], p["z"] + p["h"])], True))
    else:
        solid = cq.Workplane("XY").box(p["w"], p["d"], p["h"], centered=(False,False,False)).translate((p["x"],p["y"],p["z"]))
    assembly.add(solid, name=p["id"])
assembly.save("moderncre8ve_concept.step")
print("Exported study STEP assembly; engineering approval required.")
`;
}

const SCAD_COLORS = {
  cane: "Wheat",
  leather: "Tan",
  drawer: "BurlyWood",
  oak: "PeachPuff",
};

const round3 = (n) => Math.round(n * 1000) / 1000;

/** OpenSCAD study solids. @param {Concept} d */
export function toScad(d) {
  return `// ${EXPORT_NOTICE}\n// Rectangular solids show envelope and component layout, not sculpted final profiles.\n${conceptParts(
    d,
  )
    .map(
      (p) =>
        `// ${p.id} ${p.label}\ncolor("${SCAD_COLORS[p.material]}") ${
          p.frustum || p.mesh
            ? `polyhedron(points=${JSON.stringify(partMesh(p).vertices.map((v) => v.map(round3)))}, faces=${JSON.stringify(partMesh(p).faces.map((f) => [...f].reverse()))});`
            : `translate([${p.x},${p.y},${p.z}]) cube([${p.w},${p.d},${p.h}]);`
        }`,
    )
    .join("\n")}`;
}

/** Front-elevation DXF (x/z plane, mm, one layer per material). @param {Concept} d */
export function toDxf(d) {
  let out =
    "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n";
  for (const p of conceptParts(d)) {
    // Edges of the faces looking forward (-y): a box's front rectangle, a
    // frustum's splay and taper, a carved door's facet lines.
    const { vertices, faces } = partMesh(p);
    /** Each drawn edge, with how many faces square to the view share it. */
    const edges = new Map();
    for (const f of faces) {
      const n = faceNormal(vertices, f);
      if (!(n[1] < -1e-9)) continue;
      const square = Math.abs(n[0]) < 1e-9 && Math.abs(n[2]) < 1e-9;
      f.forEach((i, k) => {
        const [a, b] = [vertices[i], vertices[f[(k + 1) % f.length]]].map(
          ([x, , z]) => [round3(x), round3(z)],
        );
        if (a[0] === b[0] && a[1] === b[1]) return;
        const key = [a.join(","), b.join(",")].sort().join("|");
        const e = edges.get(key) ?? { a, b, flat: 0 };
        if (square) e.flat++;
        edges.set(key, e);
      });
    }
    // An edge between two faces square to the view is a seam inside one flat
    // face (a panel split around its hole), not a line on the part.
    for (const { a, b, flat } of edges.values())
      if (flat < 2)
        out += `0\nLINE\n8\n${p.material.toUpperCase()}\n10\n${a[0]}\n20\n${a[1]}\n30\n0\n11\n${b[0]}\n21\n${b[1]}\n31\n0\n`;
  }
  return `${out}0\nENDSEC\n0\nEOF\n`;
}

/**
 * Portable JSON export, the same shape `/ops/design` imports.
 * @param {Concept} d
 * @param {{id?: string; revision?: number}} [meta]
 */
export function toJsonExport(d, meta = {}) {
  return JSON.stringify(
    {
      schemaVersion: 1,
      notice: EXPORT_NOTICE,
      id: meta.id || "",
      revision: meta.revision || 0,
      document: d,
    },
    null,
    2,
  );
}

/**
 * Export formats: key → [file extension, MIME type, builder].
 * @type {Record<"json"|"csv"|"scad"|"dxf"|"cadquery"|"prompt", [string, string, (d: Concept, meta?: {id?: string; revision?: number}) => string]>}
 */
export const EXPORT_FORMATS = {
  json: ["json", "application/json", (d, meta) => toJsonExport(d, meta)],
  csv: ["csv", "text/csv", toCsv],
  scad: ["scad", "text/plain", toScad],
  dxf: ["dxf", "application/dxf", toDxf],
  cadquery: ["py", "text/x-python", toCadQuery],
  prompt: ["txt", "text/plain", renderPrompt],
};

/** File-name stem for a concept, e.g. "oak-and-rattan-vanity-r2". */
export function exportStem(d, revision = 0) {
  const slug =
    d.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 70) || "concept";
  return `${slug}-r${revision}`;
}

/**
 * Applies a partial update (throws on unknown parameter / cost keys); any design change clears the review checks, as in
 * the original studio, unless only `checks` were supplied.
 * @param {Concept} base
 * @param {{form?:Form; name?:string; brief?:string; wood?:string; finish?:string; cane?:string; leather?:string; parameters?:Partial<Parameters>; costs?:Partial<Costs>; checks?:Record<string, boolean>}} patch
 * @returns {Concept}
 */
export function applyConceptPatch(base, patch = {}) {
  const next = structuredClone(base);
  let designChanged = false;
  if (patch.form !== undefined && patch.form !== formOf(next)) {
    if (!FORM_KEYS.includes(patch.form))
      throw new Error(`Unknown form "${patch.form}".`);
    // A form has its own parameters and cost allowances (an apron has no cane
    // or leather): start from that form's seed values, then apply the patch.
    const seed = seedFor(patch.form);
    next.form = patch.form;
    next.parameters = seed.parameters;
    next.costs = seed.costs;
    designChanged = true;
  }
  for (const key of TEXT_KEYS) {
    if (patch[key] !== undefined && patch[key] !== next[key]) {
      next[key] = patch[key];
      designChanged = true;
    }
  }
  const known = {
    parameters: fieldsFor(next).map(([key]) => key),
    costs: COST_FIELDS.map(([key]) => key),
  };
  for (const group of ["parameters", "costs"]) {
    for (const [key, value] of Object.entries(patch[group] || {})) {
      // Reject typos (and __proto__) instead of saving a no-op revision.
      if (!known[group].includes(key))
        throw new Error(`Unknown ${group.slice(0, -1)} "${key}".`);
      if (next[group][key] !== value) {
        next[group][key] = value;
        designChanged = true;
      }
    }
  }
  if (designChanged) next.checks = {};
  if (patch.checks) next.checks = { ...next.checks, ...patch.checks };
  return next;
}
