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

/** @typedef {"width"|"depth"|"height"|"leftWidth"|"rightWidth"|"towerRise"|"top"|"wall"|"base"|"rightCase"|"leg"|"frame"|"shelfRise"|"shelfDepth"|"gap"|"slideAllowance"|"leftDrawers"|"rightDrawers"|"side"|"overhang"|"apron"|"rail"|"drawers"|"leadShare"|"mattressWidth"|"mattressLength"|"mattressThickness"|"reveal"|"deckHeight"|"railHeight"|"deck"|"legInset"|"legFoot"|"legSplay"|"headboardWidth"|"headboardHeight"|"headboardBottom"|"panel"|"standWidth"|"standDepth"|"standHeight"|"standTop"|"standGap"|"case"} ParamKey */
/** @typedef {Record<ParamKey, number>} Parameters */
/** @typedef {"cabinet"|"apron"|"bed"} Form */
/** @typedef {{oak:number; drawer:number; cane:number; leather:number; slide:number; other:number; finish:number; hours:number; rate:number; packaging:number; contingency:number}} Costs */
/** @typedef {{form?:Form; name:string; brief:string; wood:string; finish:string; cane:string; leather:string; parameters:Parameters; checks:Record<string, boolean>; costs:Costs}} Concept */
/** Horizontal end of a tapered solid: centre x, centre y, size x, size y (mm). @typedef {[number, number, number, number]} RectEnd */
/** A solid that isn't a box (a splayed, tapered leg): rectangular horizontal ends, `foot` at z and `top` at z + h; x…h is its bounding box. @typedef {{foot: RectEnd; top: RectEnd}} Frustum */
/** @typedef {{id:string; label:string; material:"oak"|"drawer"|"cane"|"leather"; x:number; y:number; z:number; w:number; d:number; h:number; note:string; frustum?: Frustum}} Part */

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
  ["overhang", "Top overhang (ends and front)", 0, 60],
  ["apron", "Apron (drawer band) height", 100, 220],
  ["rail", "Deck, divider and front thickness", 18, 30],
  ["drawers", "Drawer count", 1, 3],
  ["leadShare", "Right (lead) drawer share %", 20, 80],
  ["gap", "Drawer front gap", 2, 5],
  ["slideAllowance", "Total runner width allowance", 20, 60],
];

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
  ["mattressWidth", "Mattress width", 990, 1940],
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
    integerFields: ["drawers"],
  },
  bed: {
    label: "Platform bed with floating nightstands",
    description:
      "Rail-box platform on splayed legs, deck flush with the rails, wall-hung headboard panel carrying two one-drawer nightstands.",
    fields: BED_FIELDS,
    integerFields: /** @type {ParamKey[]} */ ([]),
  },
});

export const FORM_KEYS = /** @type {Form[]} */ (Object.keys(FORMS));

/** @param {{form?: unknown}} d @returns {Form} */
export function formOf(d) {
  return d?.form === "apron" || d?.form === "bed" ? d.form : "cabinet";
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
export const DEGREE_FIELDS = /** @type {ParamKey[]} */ (["legSplay"]);

/** Unit suffix for a parameter's range hint. @param {ParamKey} key */
export const unitOf = (key) => (DEGREE_FIELDS.includes(key) ? "°" : "mm");

/**
 * Bed parameters added after the form shipped, with the values that keep an
 * older save's geometry: straight, untapered legs.
 * @type {Partial<Record<ParamKey, (p: Parameters) => number>>}
 */
const BED_UPGRADES = { legFoot: (p) => p.leg, legSplay: () => 0 };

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
  if (!c || typeof c !== "object" || c.form !== "bed") return d;
  const p = c.parameters;
  if (!p || typeof p !== "object") return d;
  const missing = Object.keys(BED_UPGRADES).filter((k) => !(k in p));
  if (!missing.length || !Number.isFinite(p.leg)) return d;
  const parameters = { ...p };
  for (const k of missing) parameters[k] = BED_UPGRADES[k](p);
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
  ["slide", "Runner set each"],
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
    apron: 120,
    rail: 20,
    drawers: 2,
    leadShare: 55,
    gap: 3,
    slideAllowance: 26,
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

const SEEDS = { cabinet: SEED_CONCEPT, apron: APRON_SEED, bed: BED_SEED };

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
 * Design-rule warnings for a valid concept. Only the knee-opening warning is
 * advisory; the others mean the geometry collides and exports are blocked.
 * @param {Concept} d
 */
export function designIssues(d) {
  if (formOf(d) === "apron") return apronIssues(d);
  if (formOf(d) === "bed") return bedIssues(d);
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

/** Seated clearance under the apron for a vanity stool (≈ 24 in). */
const APRON_KNEE_TARGET = 610;

/**
 * Derived apron-desk geometry shared by the checks, parts and summaries.
 * @param {Parameters} p
 */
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
  return {
    x0,
    span,
    openings,
    deckZ,
    openingH,
    kneeClearance: deckZ,
    boxH: openingH - 25,
    boxD: p.depth - p.overhang - 2 * p.rail - 20,
  };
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
  if (Math.min(...l.openings.map((o) => o.w)) - p.slideAllowance < 150)
    warnings.push(
      "A drawer opening is too narrow for a box and runners. Widen the piece, use fewer drawers or rebalance the lead drawer share.",
    );
  if (l.boxH < 50)
    warnings.push(
      "Apron is too shallow for a drawer box. Increase apron height or reduce deck thickness.",
    );
  if (l.boxD < 250)
    warnings.push(
      "Depth is too shallow for drawer boxes. Increase depth or reduce the front overhang.",
    );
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
 * Net volume (mm³): a box, or a frustum by the prismatoid rule.
 * @param {{w:number; d:number; h:number; frustum?: Frustum}} a
 */
export function partVolume(a) {
  if (!a.frustum) return a.w * a.d * a.h;
  const [, , ax, ay] = a.frustum.foot;
  const [, , bx, by] = a.frustum.top;
  return (a.h / 6) * (ax * ay + bx * by + (ax + bx) * (ay + by));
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

/** Warnings that advise but don't block saving or exports. */
const ADVISORY_PREFIXES = [
  "Knee",
  "Nightstand top",
  "Headboard rises",
  "Leg feet",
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
  const front = p.overhang;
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
    const boxX = o.x + p.slideAllowance / 2;
    const boxW = o.w - p.slideAllowance;
    const boxY = front + p.rail + 5;
    for (const sx of [boxX, boxX + boxW - 15])
      add(
        `${name} box side`,
        "drawer",
        sx,
        boxY,
        z + 10,
        15,
        l.boxD,
        l.boxH,
        "15 mm study box; slide notches and dovetails unresolved",
      );
    for (const sy of [boxY, boxY + l.boxD - 15])
      add(
        `${name} box end`,
        "drawer",
        boxX + 15,
        sy,
        z + 10,
        boxW - 30,
        15,
        l.boxH,
      );
    add(
      `${name} bottom`,
      "drawer",
      boxX,
      boxY,
      z + 10,
      boxW,
      l.boxD,
      6,
      "6 mm bottom study; groove allowance and load capacity unresolved",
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
        : d.parameters.leftDrawers + d.parameters.rightDrawers;
  const materials =
    c.oak +
    c.drawer +
    c.cane +
    drawers * (c.leather + c.slide) +
    c.other +
    c.finish;
  const labor = c.hours * c.rate;
  const subtotal = materials + labor + c.packaging;
  return {
    drawers,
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
 * Photoreal render prompt for an image model, dimensions in inches. Does not
 * lock geometry.
 * @param {Concept} d
 */
export function renderPrompt(d) {
  const p = d.parameters;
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
    if "frustum" in p:  # splayed / tapered leg: ruled loft between its ends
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
          p.frustum
            ? `polyhedron(points=${JSON.stringify(partVertices(p).map((v) => v.map(round3)))}, faces=${JSON.stringify(PART_FACES.map((f) => [...f].reverse()))});`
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
    // Front face (min y): a frustum's splay and taper show in this elevation.
    const pts = [0, 1, 5, 4].map((i) => {
      const [x, , z] = partVertices(p)[i];
      return [round3(x), round3(z)];
    });
    for (let i = 0; i < 4; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 4];
      out += `0\nLINE\n8\n${p.material.toUpperCase()}\n10\n${a[0]}\n20\n${a[1]}\n30\n0\n11\n${b[0]}\n21\n${b[1]}\n31\n0\n`;
    }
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
