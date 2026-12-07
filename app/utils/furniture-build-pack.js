/**
 * Furniture Studio build pack: shop numbers for the apron (slab-side) and
 * bed (platform + floating nightstands) forms.
 *
 * Pure functions on top of the parametric model in ./furniture-studio.js,
 * shared by `/ops/design` and `scripts/furniture-studio-mcp.mjs`:
 *   - drawer boxes sized from each opening, with a side-mount slide fit, or
 *     the undermount runner fit when the apron concept asks for it
 *   - a lettered cut list (inches: exact to 0.001 and nearest 1/16, plus mm)
 *   - a guillotine nest of the sheet goods (3/4 ply on 48 × 96, 1/4 luan on 24 × 48)
 *   - CNC DXF (R12, inches) of each nested sheet
 *   - a named-box assembly (mm) and a minimal binary glTF (GLB) of it
 *
 * Shop decisions (Rob, 2026-12): carcass panels and drawer fronts are cut from
 * the ply sheet, drawer boxes are 1/2 in solid wood with 1/4 in luan bottoms,
 * shop numbers are in inches. The model itself stays in mm.
 */

import {
  APRON_TRAY,
  apronLayout,
  apronTrayFit,
  bedLayout,
  bedLegs,
  formOf,
  frustumBox,
  isBlocked,
  overallSize,
  partVertices,
  UNDERMOUNT,
} from "./furniture-studio.js";

/** Millimetres per inch. */
export const MM_PER_IN = 25.4;

/** Shop standards used by every build pack (inches). */
export const BUILD_PACK_SPEC = Object.freeze({
  boxSide: 0.5,
  bottomThickness: 0.25,
  grooveDepth: 0.25,
  grooveUp: 0.25,
  /** Total play of the luan bottom in its grooves, each direction. */
  bottomClearance: 1 / 16,
  /** Side-mount slide clearance, each side of the box. */
  slideClearance: 0.5,
  slideLengths: Object.freeze([10, 12, 14, 16, 18, 20, 22]),
  /** Box height = opening height − this, rounded down to `boxHeightStep`. */
  boxHeightAllowance: 0.75,
  boxHeightStep: 0.25,
  /** Box bottom sits this far above the deck (at most half the spare height). */
  boxLift: 0.5,
  plySheet: Object.freeze({ length: 96, width: 48, margin: 0.5, kerf: 0.375 }),
  luanSheet: Object.freeze({ length: 48, width: 24, margin: 0.5, kerf: 0.375 }),
  /** Divider trays: 1/4 in ply project panel (2 × 4 ft). */
  traySheet: Object.freeze({ length: 48, width: 24, margin: 0.5, kerf: 0.375 }),
});

/** Part letters: I and O are skipped (they read as 1 and 0 on a shop floor). */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const EPS = 1e-9;

/**
 * Disclaimer printed on every build pack. Shop numbers are imperial (owner,
 * 2026-12); the summary and cut list quote mm alongside.
 */
export const BUILD_PACK_NOTICE =
  "CONCEPT STUDY — NOT FOR MANUFACTURE. Inches; mm alongside in the summary and cut list for reference. Joinery, runner machining, sculpted profiles, loads and tolerances require engineering and prototype validation.";

/* -------------------------------- numbers ------------------------------- */

/** mm → inches. */
export const toIn = (mm) => mm / MM_PER_IN;

/** Exact inches to 3 decimals. */
export const in3 = (inches) => Number(inches.toFixed(3));

/**
 * Nearest 1/16 in as a shop fraction: 15.428 → "15 7/16", 3 → "3", 0.5 → "1/2".
 * @param {number} inches
 */
export function frac16(inches) {
  const sign = inches < 0 ? "-" : "";
  const sixteenths = Math.round(Math.abs(inches) * 16);
  const whole = Math.floor(sixteenths / 16);
  let num = sixteenths % 16;
  let den = 16;
  while (num && num % 2 === 0) {
    num /= 2;
    den /= 2;
  }
  if (!num) return `${sign}${whole}`;
  return `${sign}${whole ? `${whole} ` : ""}${num}/${den}`;
}

/**
 * Parses a length typed in the shop's way and returns mm, or null when it
 * isn't one: inches as "60", "2.1875", "2 3/16", "2-3/16", "3/4", with an
 * optional in / " mark, or mm as "1524 mm" / "55mm".
 * @param {string} text
 * @returns {number | null}
 */
export function parseLength(text) {
  const t = String(text).trim().toLowerCase();
  const mm = t.match(/^(\d+(?:\.\d*)?|\.\d+)\s*mm$/);
  if (mm) return Number(mm[1]);
  const m = t.match(
    /^(?:(\d+(?:\.\d*)?|\.\d+)(?:(?:\s+|\s*-\s*)(\d+)\s*\/\s*(\d+))?|(\d+)\s*\/\s*(\d+))\s*(?:in|inch|inches|"|″)?$/,
  );
  if (!m) return null;
  const frac = (n, dd) => {
    const den = Number(dd);
    return den ? Number(n) / den : Number.NaN;
  };
  const inches = m[4]
    ? frac(m[4], m[5])
    : Number(m[1]) + (m[2] ? frac(m[2], m[3]) : 0);
  if (m[2] && frac(m[2], m[3]) >= 1) return null;
  return Number.isFinite(inches)
    ? Number((inches * MM_PER_IN).toFixed(6))
    : null;
}

/** "15.428 (15 7/16)" */
export const fmtIn = (inches) => `${in3(inches)} (${frac16(inches)})`;

/* ----------------------------- availability ----------------------------- */

/** Forms that have a build pack. */
export const PACK_FORMS = Object.freeze(["apron", "bed"]);

/**
 * Why no build pack can be made for this concept (empty = available).
 * @param {import("./furniture-studio.js").Concept} d
 */
export function buildPackUnavailable(d) {
  if (!PACK_FORMS.includes(formOf(d)))
    return [
      "Build packs are available for the slab-side apron and platform bed forms; not available for this form.",
    ];
  if (isBlocked(d))
    return ["Fix the concept's errors and colliding geometry first."];
  const fit = drawerFit(d);
  return fit.issues;
}

/* --------------------------- drawer box + slide -------------------------- */

/**
 * Sizes each drawer box from its opening and checks the side-mount slide fit.
 * All results in inches.
 * @param {import("./furniture-studio.js").Concept} d
 */
export function drawerFit(d) {
  const p = d.parameters;
  if (formOf(d) === "bed") {
    const l = bedLayout(p);
    return fitDrawers({
      sideDepth: toIn(p.standDepth),
      front: toIn(p.case),
      rearRail: toIn(p.case),
      openingH: toIn(l.openingH),
      openings: l.standsX.map((x, i) => ({
        x: toIn(x + p.case),
        w: toIn(l.openingW),
        label: `${i === 0 ? "Left" : "Right"} nightstand drawer`,
        lead: false,
      })),
      frame: {
        side: toIn(p.case),
        top: toIn(p.case),
        bottom: toIn(p.case),
        topOverhang: 0,
        gap: toIn(p.gap),
        rear: "back",
        floor: "case bottom",
        heightHint: "Increase the nightstand box height.",
        depthHint: "Increase the nightstand depth.",
      },
    });
  }
  const l = apronLayout(p);
  return fitDrawers({
    sideDepth: toIn(p.depth - p.frontOverhang),
    undermount: p.undermount === 1,
    front: toIn(p.rail),
    rearRail: toIn(p.rail),
    openingH: toIn(l.openingH),
    openings: l.openings.map((o, i) => {
      const lead = i === l.openings.length - 1 && l.openings.length > 1;
      return {
        x: toIn(o.x),
        w: toIn(o.w),
        label: `Drawer ${i + 1}${lead ? " (lead)" : ""}`,
        lead,
      };
    }),
    frame: {
      side: toIn(p.rail),
      top: toIn(p.top),
      bottom: toIn(p.rail),
      topOverhang: toIn(p.frontOverhang),
      gap: toIn(p.gap),
      rear: "rail",
      floor: "deck",
      heightHint: "Increase the apron height.",
      depthHint: "Increase depth or reduce the front overhang.",
    },
  });
}

/**
 * Box and slide sizing shared by every form (inches). `frame` describes what
 * surrounds an opening, for the slide-fit drawing: side / top / bottom
 * thickness, how far the top overhangs the front, the front gap and what the
 * rear member is called.
 * With `undermount` the boxes follow the undermount runner's planning data
 * (UNDERMOUNT in the model) instead of the side-mount shop standard.
 * @param {{undermount?:boolean; sideDepth:number; front:number; rearRail:number; openingH:number; openings:{x:number; w:number; label:string; lead:boolean}[]; frame:{side:number; top:number; bottom:number; topOverhang:number; gap:number; rear:string; floor:string; heightHint:string; depthHint:string}}} a
 */
function fitDrawers({
  undermount = false,
  sideDepth,
  front,
  rearRail,
  openingH,
  openings,
  frame,
}) {
  const S = BUILD_PACK_SPEC;
  const U = UNDERMOUNT;
  const insideDepth = sideDepth - front - rearRail;
  /** Undermount runner whose minimum inside depth fits, if any. */
  const runner = undermount
    ? ([...U.lengths]
        .reverse()
        .find((r) => toIn(r.minDepth) <= insideDepth + EPS) ?? null)
    : null;
  // `slide` is the box depth: the slide length (side-mount) or the runner's
  // nominal drawer length (undermount).
  // Runner lengths are nominal inches (457 mm is sold as 18 in).
  const slide = undermount
    ? runner
      ? Math.round(toIn(runner.drawer))
      : null
    : ([...S.slideLengths].reverse().find((len) => len <= insideDepth + EPS) ??
      null);
  const openingHeight = openingH;
  const heightAllowance = undermount
    ? toIn(U.bottomClearance + U.topClearance)
    : S.boxHeightAllowance;
  const boxHeight =
    Math.floor((openingHeight - heightAllowance) / S.boxHeightStep + EPS) *
    S.boxHeightStep;
  /** Gap between the opening and the box, each side. */
  const clearance = undermount
    ? toIn(U.insideDeduction) / 2 - S.boxSide
    : S.slideClearance;
  /** Underside of the bottom panel above the bottom edge of the box sides. */
  const grooveUp = undermount ? toIn(U.bottomRecess) : S.grooveUp;
  /** Bottom edge of the box above the opening's floor. */
  const lift = undermount
    ? toIn(U.bottomClearance)
    : Math.min(S.boxLift, (openingHeight - boxHeight) / 2);
  const issues = [];
  if (!slide)
    issues.push(
      undermount
        ? `Inside depth ${fmtIn(insideDepth)} in is under the ${fmtIn(toIn(U.lengths[0].minDepth))} in the shortest undermount runner needs (${frac16(toIn(U.lengths[0].drawer))} in drawer). ${frame.depthHint}`
        : `Inside depth ${fmtIn(insideDepth)} in is shorter than the shortest standard slide (${S.slideLengths[0]} in). ${frame.depthHint}`,
    );
  if (boxHeight < 2)
    issues.push(
      `Drawer box would be ${frac16(boxHeight)} in tall (under 2 in). ${frame.heightHint}`,
    );
  const drawers = openings.map((o, i) => {
    const openingWidth = o.w;
    const boxWidth = openingWidth - 2 * clearance;
    const innerWidth = boxWidth - 2 * S.boxSide;
    const depth = slide ?? 0;
    if (undermount && innerWidth < toIn(U.minInsideWidth) - EPS)
      issues.push(
        `${o.label} box would be ${frac16(innerWidth)} in wide inside; the undermount locking devices need ${frac16(toIn(U.minInsideWidth))} in.`,
      );
    else if (innerWidth < 4)
      issues.push(
        `${o.label} box would be ${frac16(innerWidth)} in wide inside (under 4 in).`,
      );
    return {
      index: i,
      label: o.label,
      lead: o.lead,
      openingX: o.x,
      openingWidth,
      openingHeight,
      boxWidth,
      boxDepth: depth,
      boxHeight,
      innerWidth,
      clearanceEachSide: clearance,
      bottom: {
        width: innerWidth + 2 * S.grooveDepth - S.bottomClearance,
        depth: depth - 2 * S.boxSide + 2 * S.grooveDepth - S.bottomClearance,
      },
    };
  });
  return {
    sideDepth,
    front,
    rearRail,
    insideDepth,
    slide,
    /** "side-mount" or "undermount". */
    kind: undermount ? "undermount" : "side-mount",
    /** Undermount only: the runner's planning row, mm. */
    runner,
    clearance,
    grooveUp,
    lift,
    // Side-mount: depth left behind the slide. Undermount: inside depth over
    // the runner's minimum.
    spareDepth: !slide
      ? 0
      : runner
        ? insideDepth - toIn(runner.minDepth)
        : insideDepth - slide,
    openingHeight,
    boxHeight,
    drawers,
    frame,
    issues,
  };
}

/* ------------------------------ lettered parts --------------------------- */

/**
 * @typedef {{letter:string; key:string; name:string; qty:number; length:number; width:number; thickness:number; material:string; stock:"ply"|"solid"|"luan"|"tray"; stockKey:string; grain:string; group:"carcass"|"frame"|"drawer"|"tray"; drawer?:number; sheets?:string[]}} PackPart
 */

/**
 * Sheet-stock identity of a ply thickness. Parts share a sheet (and a nest,
 * and a DXF) only at the exact same thickness: 20 mm and 21 mm both round to
 * 13/16 in but are different stock. Exact sixteenths keep their inch name;
 * anything else is named in mm, with the fraction for reference only.
 * @param {number} t thickness, inches
 */
export function plyStock(t) {
  const sixteenths = t * 16;
  if (Math.abs(sixteenths - Math.round(sixteenths)) < 1e-6)
    return {
      key: `ply-${frac16(t)}`,
      label: `${frac16(t)} ply`,
      material: `${frac16(t)} in plywood`,
    };
  const mm = Number((t * MM_PER_IN).toFixed(2));
  return {
    key: `ply-${mm}mm`,
    label: `~${frac16(t)} in ply (${mm} mm)`,
    material: `~${frac16(t)} in plywood (${mm} mm)`,
  };
}

/**
 * Every part of the build, lettered: carcass A–…, then drawer boxes.
 * Lengths run along the grain; inches.
 * @param {import("./furniture-studio.js").Concept} d
 * @returns {PackPart[]}
 */
export function packParts(d) {
  const p = d.parameters;
  const fit = drawerFit(d);
  const S = BUILD_PACK_SPEC;
  /** @type {PackPart[]} */
  const parts = [];
  let next = 0;
  const letter = () => LETTERS[next++] ?? `Z${next}`;
  const ply = (key, name, length, width, thickness, grain, qty = 1) =>
    parts.push({
      letter: letter(),
      key,
      name,
      qty,
      length,
      width,
      thickness,
      material: plyStock(thickness).material,
      stock: "ply",
      stockKey: plyStock(thickness).key,
      grain,
      group: "carcass",
    });
  const solidPart = (key, name, length, width, thickness, grain, qty = 1) =>
    parts.push({
      letter: letter(),
      key,
      name,
      qty,
      length,
      width,
      thickness,
      material: `${frac16(thickness)} in solid wood`,
      stock: "solid",
      stockKey: "solid",
      grain,
      group: "frame",
    });
  if (formOf(d) === "bed") {
    bedCarcass(p, ply, solidPart);
    drawerBoxParts(fit, parts, letter, true);
    return parts;
  }
  apronCarcass(p, fit, ply);
  drawerBoxParts(fit, parts, letter, false);
  trayParts(d, fit, parts, letter);
  return parts;
}

/**
 * Divider tray size for one drawer of the shop box (inches), or null when the
 * concept has no tray.
 * @param {import("./furniture-studio.js").Concept} d
 * @param {ReturnType<typeof drawerFit>} fit
 * @param {ReturnType<typeof drawerFit>["drawers"][number]} b
 */
export function trayFit(d, fit, b) {
  const tray = apronLayout(d.parameters).tray;
  if (!tray || !fit.slide || fit.boxHeight <= 0) return null;
  const S = BUILD_PACK_SPEC;
  const mm = (inches) => inches * MM_PER_IN;
  const f = apronTrayFit(
    tray,
    mm(b.innerWidth),
    mm(fit.slide - 2 * S.boxSide),
    mm(fit.boxHeight - fit.grooveUp - S.bottomThickness),
  );
  if (f.h <= APRON_TRAY.t) return null;
  return {
    rows: f.rows,
    cols: f.cols,
    t: toIn(APRON_TRAY.t),
    width: toIn(f.w),
    depth: toIn(f.d),
    height: toIn(f.h),
    wall: toIn(f.wall),
    cellWidth: toIn(f.cellW),
    cellDepth: toIn(f.cellD),
  };
}

/**
 * Lift-out divider trays, one per drawer: a 1/4 ply bottom, four walls glued
 * on it (front / back run full width, sides between them) and a half-lapped
 * grid of dividers inside the walls.
 * @param {import("./furniture-studio.js").Concept} d
 * @param {ReturnType<typeof drawerFit>} fit
 * @param {PackPart[]} parts
 * @param {() => string} letter
 */
function trayParts(d, fit, parts, letter) {
  // Face veneer to match the piece's wood (the summary names it).
  const material = "1/4 in face ply";
  for (const b of fit.drawers) {
    const tr = trayFit(d, fit, b);
    if (!tr) continue;
    const n = b.index + 1;
    const part = (key, name, qty, length, width, grain) =>
      qty > 0 &&
      parts.push({
        letter: letter(),
        key: `tray-${key}-${n}`,
        name: `Drawer ${n} tray ${name}`,
        qty,
        length,
        width,
        thickness: tr.t,
        material,
        stock: "tray",
        stockKey: "tray-ply-1/4",
        grain,
        group: "tray",
        drawer: b.index,
      });
    part("bottom", "bottom", 1, tr.width, tr.depth, "Along width");
    part("end", "front / back", 2, tr.width, tr.wall, "Along length");
    part("side", "side", 2, tr.depth - 2 * tr.t, tr.wall, "Along length");
    part(
      "cross",
      "cross divider",
      tr.rows - 1,
      tr.width - 2 * tr.t,
      tr.wall,
      "Along length",
    );
    part(
      "long",
      "long divider",
      tr.cols - 1,
      tr.depth - 2 * tr.t,
      tr.wall,
      "Along length",
    );
  }
}

/**
 * Apron carcass: top, deck, slab sides, rear rail, fronts, dividers.
 * @param {import("./furniture-studio.js").Parameters} p
 * @param {ReturnType<typeof drawerFit>} fit
 * @param {Function} ply
 */
function apronCarcass(p, fit, ply) {
  const l = apronLayout(p);
  const depthBehindFront = toIn(p.depth - p.frontOverhang);
  ply("top", "Top", toIn(p.width), toIn(p.depth), toIn(p.top), "Along width");
  ply(
    "deck",
    "Drawer deck",
    toIn(l.span),
    depthBehindFront,
    toIn(p.rail),
    "Along width",
  );
  for (const side of ["Left", "Right"])
    ply(
      `side-${side.toLowerCase()}`,
      `${side} slab side`,
      toIn(p.height - p.top),
      depthBehindFront,
      toIn(p.side),
      "Vertical",
    );
  ply(
    "rail",
    "Rear apron rail",
    toIn(l.span),
    toIn(l.openingH),
    toIn(p.rail),
    "Along width",
  );
  l.openings.forEach((o, i) =>
    ply(
      `front-${i + 1}`,
      `Drawer ${i + 1}${fit.drawers[i].lead ? " (lead)" : ""} front`,
      toIn(o.w - 2 * p.gap),
      toIn(l.openingH - 2 * p.gap),
      toIn(p.rail),
      "Along width (continuous across fronts)",
    ),
  );
  for (let i = 0; i < l.openings.length - 1; i++)
    ply(
      `divider-${i + 1}`,
      `Drawer divider ${i + 1}`,
      toIn(p.depth - p.frontOverhang - p.rail),
      toIn(l.openingH),
      toIn(p.rail),
      "Front to back",
    );
}

/** Longest panel the ply sheet takes along its grain, inside the margins. */
const plyRunLength = () =>
  BUILD_PACK_SPEC.plySheet.length - 2 * BUILD_PACK_SPEC.plySheet.margin;

/** Deck cleat section (mm), as in the model's bed parts. */
const BED_CLEAT = Object.freeze({ w: 25, h: 40 });

/**
 * Bed carcass. Sheet parts: headboard panel (split into equal sections when
 * it is longer than a sheet), the two deck panels and the nightstand cases
 * and fronts. Solid parts: rails, spine, deck cleats, legs, French cleat.
 * @param {import("./furniture-studio.js").Parameters} p
 * @param {Function} ply
 * @param {Function} solidPart
 */
function bedCarcass(p, ply, solidPart) {
  const l = bedLayout(p);
  const headLength = toIn(p.headboardWidth);
  const sections = Math.ceil(headLength / plyRunLength() - EPS);
  ply(
    "headboard",
    sections > 1 ? "Headboard panel section" : "Headboard panel",
    headLength / sections,
    toIn(p.headboardHeight - p.headboardBottom),
    toIn(p.panel),
    "Along width (horizontal)",
    sections,
  );
  ply(
    "deck",
    "Deck panel",
    toIn(l.innerL),
    toIn(l.deckHalf),
    toIn(p.deck),
    "Head to foot",
    2,
  );
  const sideH = toIn(p.standHeight - 2 * p.case);
  ply(
    "stand-top-bottom",
    "Nightstand top / bottom",
    toIn(p.standWidth),
    toIn(p.standDepth),
    toIn(p.case),
    "Along width",
    4,
  );
  ply(
    "stand-side",
    "Nightstand side",
    toIn(p.standDepth),
    sideH,
    toIn(p.case),
    "Front to back",
    4,
  );
  ply(
    "stand-back",
    "Nightstand back (hangs on the panel)",
    toIn(l.openingW),
    sideH,
    toIn(p.case),
    "Along width",
    2,
  );
  ply(
    "front",
    "Nightstand drawer front",
    toIn(l.openingW - 2 * p.gap),
    toIn(l.openingH - 2 * p.gap),
    toIn(p.case),
    "Along width",
    2,
  );
  solidPart(
    "side-rail",
    "Side rail",
    toIn(l.length),
    toIn(p.railHeight),
    toIn(p.rail),
    "Along length",
    2,
  );
  solidPart(
    "end-rail",
    "Foot / head rail",
    toIn(l.innerW),
    toIn(p.railHeight),
    toIn(p.rail),
    "Along length",
    2,
  );
  solidPart(
    "spine",
    "Centre spine",
    toIn(l.innerL),
    toIn(p.railHeight - p.deck),
    toIn(p.rail),
    "Along length",
  );
  solidPart(
    "cleat",
    "Deck cleat",
    toIn(l.innerL),
    toIn(BED_CLEAT.h),
    toIn(BED_CLEAT.w),
    "Along length",
    2,
  );
  for (const g of legPlan(p))
    solidPart(
      g.key,
      g.name,
      g.blank,
      toIn(p.leg),
      toIn(p.leg),
      "Along length",
      g.qty,
    );
  solidPart(
    "french-cleat",
    "French cleat blank",
    toIn(p.headboardWidth - 200),
    toIn(80),
    toIn(20),
    "Along length",
  );
}

/**
 * The bed's legs in shop terms (inches, degrees): corner and centre legs are
 * one part when nothing splays. Each blank is `leg` square; the end cuts are
 * parallel and `splay` off square (the leg stands at that angle with both
 * ends flat), `axis` apart along the centre line; every face tapers from 0 at
 * the top cut to `faceTaper` at the floor cut.
 * @param {import("./furniture-studio.js").Parameters} p
 */
export function legPlan(p) {
  const legs = bedLegs(p);
  const top = toIn(p.leg);
  const foot = toIn(p.legFoot);
  const kinds = p.legSplay
    ? [
        ["leg", "Corner leg (splayed)", legs.filter((g) => g.side)],
        ["centre-leg", "Centre leg (straight)", legs.filter((g) => !g.side)],
      ]
    : [["leg", "Leg", legs]];
  return kinds.map(([key, name, group]) => {
    const g = group[0];
    const axis = toIn(g.axis);
    const faceTaper = (top - foot) / 2;
    return {
      key,
      name,
      qty: group.length,
      splay: g.splay,
      height: toIn(g.height),
      axis,
      /** Square-cut blank: the axis plus the overhang of the angled ends. */
      blank: axis + top * Math.tan((g.splay * Math.PI) / 180),
      top,
      foot,
      faceTaper,
      /** Taper jig angle per face, degrees. */
      taperAngle: (Math.atan(faceTaper / axis) * 180) / Math.PI,
      /** Foot centre outboard of the top centre. */
      run: toIn(g.run),
      labels: group.map((x) => x.label),
    };
  });
}

/**
 * Drawer boxes: one shared side part, then ends and bottoms per drawer, or
 * once for the identical set when `merge` is on (the bed's two nightstands).
 * @param {ReturnType<typeof drawerFit>} fit
 * @param {PackPart[]} parts
 * @param {() => string} letter
 * @param {boolean} merge
 */
function drawerBoxParts(fit, parts, letter, merge) {
  const S = BUILD_PACK_SPEC;
  if (!fit.slide || fit.boxHeight <= 0) return;
  const solid = `${frac16(S.boxSide)} in solid wood`;
  parts.push({
    letter: letter(),
    key: "box-side",
    name: "Drawer box side",
    qty: 2 * fit.drawers.length,
    length: fit.slide,
    width: fit.boxHeight,
    thickness: S.boxSide,
    material: solid,
    stock: "solid",
    stockKey: "solid",
    grain: "Along length",
    group: "drawer",
  });
  if (merge) {
    const n = fit.drawers.length;
    const b = fit.drawers[0];
    parts.push(
      {
        letter: letter(),
        key: "box-end",
        name: "Drawer box front / back",
        qty: 2 * n,
        length: b.innerWidth,
        width: fit.boxHeight,
        thickness: S.boxSide,
        material: solid,
        stock: "solid",
        stockKey: "solid",
        grain: "Along length",
        group: "drawer",
      },
      {
        letter: letter(),
        key: "box-bottom",
        name: "Drawer box bottom",
        qty: n,
        length: b.bottom.width,
        width: b.bottom.depth,
        thickness: S.bottomThickness,
        material: `${frac16(S.bottomThickness)} in luan`,
        stock: "luan",
        stockKey: "luan",
        grain: "Either",
        group: "drawer",
      },
    );
    return;
  }
  for (const b of fit.drawers)
    parts.push({
      letter: letter(),
      key: `box-end-${b.index + 1}`,
      name: `Drawer ${b.index + 1} box front / back`,
      qty: 2,
      length: b.innerWidth,
      width: fit.boxHeight,
      thickness: S.boxSide,
      material: solid,
      stock: "solid",
      stockKey: "solid",
      grain: "Along length",
      group: "drawer",
      drawer: b.index,
    });
  for (const b of fit.drawers)
    parts.push({
      letter: letter(),
      key: `box-bottom-${b.index + 1}`,
      name: `Drawer ${b.index + 1} box bottom`,
      qty: 1,
      length: b.bottom.width,
      width: b.bottom.depth,
      thickness: S.bottomThickness,
      material: `${frac16(S.bottomThickness)} in luan`,
      stock: "luan",
      stockKey: "luan",
      grain: "Either",
      group: "drawer",
      drawer: b.index,
    });
}

/* -------------------------------- nesting -------------------------------- */

/**
 * @typedef {{length:number; width:number; margin:number; kerf:number}} SheetSpec
 * @typedef {{letter:string; name:string; copy:number; x:number; y:number; length:number; width:number; strip:number}} Placement
 */

/**
 * Guillotine nest on stock sheets. X runs along the sheet length (face grain),
 * Y across the width. Parts never rotate (grain follows the part length).
 * Full-width crosscuts make strips as long as their longest part; each strip
 * is ripped into rows and the rows crosscut into parts. Longest parts go
 * first, so strips stay few.
 * @param {{letter:string; name:string; qty:number; length:number; width:number}[]} items
 * @param {SheetSpec} spec
 */
export function nestSheets(items, spec) {
  const { length: L, width: W, margin, kerf } = spec;
  const usableL = L - 2 * margin;
  const usableW = W - 2 * margin;
  const pieces = items
    .flatMap((it) =>
      Array.from({ length: it.qty }, (_, copy) => ({ ...it, copy })),
    )
    .sort((a, b) => b.length - a.length || b.width - a.width);
  const sheets = [];
  const oversize = [];
  const place = (sheet, strip, row, piece) => {
    const x = margin + strip.offset + row.used + (row.items.length ? kerf : 0);
    row.used = x - margin - strip.offset + piece.length;
    const placed = {
      letter: piece.letter,
      name: piece.name,
      copy: piece.copy,
      x,
      y: margin + row.offset,
      length: piece.length,
      width: piece.width,
      strip: strip.index,
    };
    row.items.push(placed);
    sheet.placements.push(placed);
  };
  for (const piece of pieces) {
    if (piece.length > usableL + EPS || piece.width > usableW + EPS) {
      oversize.push(piece);
      continue;
    }
    let done = false;
    for (const sheet of sheets) {
      for (const strip of sheet.strips) {
        if (piece.length > strip.length + EPS) continue;
        const row = strip.rows.find(
          (r) =>
            piece.width <= r.width + EPS &&
            r.used + (r.items.length ? kerf : 0) + piece.length <=
              strip.length + EPS,
        );
        if (row) {
          place(sheet, strip, row, piece);
          done = true;
          break;
        }
        const across = strip.usedWidth + (strip.rows.length ? kerf : 0);
        if (across + piece.width <= usableW + EPS) {
          const newRow = {
            offset: across,
            width: piece.width,
            used: 0,
            items: [],
          };
          strip.rows.push(newRow);
          strip.usedWidth = across + piece.width;
          place(sheet, strip, newRow, piece);
          done = true;
          break;
        }
      }
      if (done) break;
      const along = sheet.usedLength + (sheet.strips.length ? kerf : 0);
      if (along + piece.length <= usableL + EPS) {
        addStrip(sheet, along, piece);
        done = true;
        break;
      }
    }
    if (!done) {
      const sheet = { index: sheets.length, strips: [], placements: [] };
      sheets.push(sheet);
      addStrip(sheet, 0, piece);
    }
  }
  function addStrip(sheet, offset, piece) {
    const strip = {
      index: sheet.strips.length,
      offset,
      length: piece.length,
      usedWidth: piece.width,
      rows: [],
    };
    const row = { offset: 0, width: piece.width, used: 0, items: [] };
    strip.rows.push(row);
    sheet.strips.push(strip);
    sheet.usedLength = offset + piece.length;
    place(sheet, strip, row, piece);
  }
  return {
    spec,
    oversize,
    sheets: sheets.map((s) => ({
      index: s.index,
      /** Filled in by buildPack: e.g. "3/4 ply #1". */
      label: "",
      material: "",
      thickness: 0,
      stockKey: "",
      placements: s.placements,
      strips: s.strips.map((st) => ({
        index: st.index,
        /** Crosscut position measured from the trimmed end of the previous strip. */
        length: st.length,
        x: margin + st.offset,
        rows: st.rows.map((r) => ({
          y: margin + r.offset,
          width: r.width,
          letters: r.items.map((it) => it.letter),
        })),
        usedWidth: st.usedWidth,
      })),
      offcuts: offcutsOf(s, spec),
      cuts: cutOrder(s, spec),
    })),
  };
}

/** Offcuts worth keeping (≥ 2 in both ways), including the edge margin. */
function offcutsOf(sheet, { length: L, width: W, margin, kerf }) {
  const out = [];
  const end = margin + sheet.usedLength + kerf;
  if (L - end >= 2)
    out.push({
      x: end,
      y: 0,
      length: L - end,
      width: W,
      where: "End of sheet",
    });
  for (const st of sheet.strips) {
    const across = margin + st.usedWidth + kerf;
    if (W - across >= 2 && st.length >= 2)
      out.push({
        x: margin + st.offset,
        y: across,
        length: st.length,
        width: W - across,
        where: `Strip ${st.index + 1}`,
      });
  }
  return out;
}

/** Plain-language cut order for one nested sheet. */
function cutOrder(sheet, { margin, kerf }) {
  const steps = [
    `Trim ${frac16(margin)} in off one end and one long edge to square the sheet.`,
  ];
  sheet.strips.forEach((st, i) => {
    steps.push(
      `Crosscut ${i + 1} (full width): ${frac16(st.length)} in from the trimmed end${i ? ` of strip ${i}` : ""} → strip ${i + 1}.`,
    );
  });
  sheet.strips.forEach((st, i) => {
    const rows = st.rows
      .map(
        (r) =>
          `${frac16(r.width)} (${r.items.map((it) => it.letter).join(" + ")})`,
      )
      .join(", ");
    steps.push(
      `Strip ${i + 1}: rip ${rows}; then crosscut each row to part length.`,
    );
  });
  steps.push(
    `Kerf allowance ${frac16(kerf)} in between parts. Check each part against the cut list before the next cut.`,
  );
  return steps;
}

/* ------------------------------- build pack ------------------------------ */

/**
 * The whole build pack for an apron or bed concept: drawer fit, lettered parts,
 * nested sheets per sheet stock and the solid-stock list. Throws when the
 * concept can't have one (see `buildPackUnavailable`).
 * @param {import("./furniture-studio.js").Concept} d
 */
export function buildPack(d) {
  const unavailable = buildPackUnavailable(d);
  if (unavailable.length) throw new Error(unavailable.join(" "));
  const S = BUILD_PACK_SPEC;
  const fit = drawerFit(d);
  const parts = packParts(d);
  const groups = [];
  for (const stockKey of [...new Set(parts.map((x) => x.stockKey))]) {
    const members = parts.filter((x) => x.stockKey === stockKey);
    const stock = members[0].stock;
    if (stock === "solid") continue;
    const spec =
      stock === "luan"
        ? S.luanSheet
        : stock === "tray"
          ? S.traySheet
          : S.plySheet;
    const nest = nestSheets(members, spec);
    const label =
      stock === "luan"
        ? `${frac16(members[0].thickness)} luan`
        : stock === "tray"
          ? `${frac16(members[0].thickness)} tray ply`
          : plyStock(members[0].thickness).label;
    nest.sheets.forEach((sheet) => {
      sheet.label = `${label} #${sheet.index + 1}`;
      sheet.material = members[0].material;
      sheet.thickness = members[0].thickness;
      sheet.stockKey = stockKey;
      for (const pl of sheet.placements) {
        const part = parts.find((x) => x.letter === pl.letter);
        part.sheets = [...new Set([...(part.sheets || []), sheet.label])];
      }
    });
    groups.push({ stockKey, label, material: members[0].material, ...nest });
  }
  for (const part of parts)
    if (part.stock === "solid") part.sheets = ["Solid stock"];
  const solidLinear = parts
    .filter((x) => x.stock === "solid")
    .reduce((sum, x) => sum + x.qty * x.length, 0);
  // Net solid run per section (thickness × width), e.g. all 1/2 × 4 box stock.
  const solidStock = [];
  for (const x of parts.filter((q) => q.stock === "solid")) {
    let s = solidStock.find(
      (q) =>
        Math.abs(q.thickness - x.thickness) < EPS &&
        Math.abs(q.width - x.width) < EPS,
    );
    if (!s) {
      s = { thickness: x.thickness, width: x.width, linear: 0, letters: [] };
      solidStock.push(s);
    }
    s.linear += x.qty * x.length;
    s.letters.push(x.letter);
  }
  const notes = [];
  for (const g of groups)
    if (g.oversize.length)
      notes.push(
        `${g.oversize.map((x) => x.letter).join(", ")} won't fit a ${g.spec.width} × ${g.spec.length} in sheet; source separately.`,
      );
  const otherPly = groups
    .filter((g) => g.stockKey.startsWith("ply-") && g.stockKey !== "ply-3/4")
    .map((g) => g.label);
  if (otherPly.length)
    notes.push(
      `Shop standard is 3/4 in ply; this concept also uses ${otherPly.join(", ")}.`,
    );
  const trays = fit.drawers
    .map((b) => ({ b, tr: trayFit(d, fit, b) }))
    .filter((x) => x.tr);
  if (trays.length) {
    const { tr } = trays[0];
    const letters = (n) =>
      parts
        .filter((x) => x.group === "tray" && x.drawer === n)
        .map((x) => x.letter)
        .join("");
    notes.push(
      `Divider trays: lift-out, ${tr.rows} × ${tr.cols} compartments, ${frac16(tr.t)} in ply faced to match (${d.wood.toLowerCase()}), ${frac16(tr.height)} in tall overall on a ${frac16(tr.t)} in bottom, ${frac16(2 * toIn(APRON_TRAY.play))} in narrower and shorter than the box inside. Glue the front / back and sides onto the bottom, sides between the front and back. Dividers are half-lapped: slots as wide as the ply measures (nominal 1/4 in ply is usually thinner, so test-fit) and ${frac16(tr.wall / 2)} in deep, up from the bottom edge in the cross dividers and down from the top edge in the long dividers; divider ends butt against the walls (glue them, or leave the grid loose to lift out).`,
      ...trays.map(
        ({ b, tr: t }) =>
          `Drawer ${b.index + 1} tray (${letters(b.index)}): ${frac16(t.width)} × ${frac16(t.depth)} in; compartments ${frac16(t.cellWidth)} × ${frac16(t.cellDepth)} in; long dividers on ${frac16(t.cellWidth + t.t)} in centres, cross dividers on ${frac16(t.cellDepth + t.t)} in centres.`,
      ),
    );
  }
  if (formOf(d) === "bed") {
    const head = parts.find((x) => x.key === "headboard");
    const cleat = parts.find((x) => x.key === "french-cleat");
    if (head && head.qty > 1)
      notes.push(
        `${head.letter}: the headboard is ${head.qty} sections butt-joined across the width with biscuits or splines; the French cleat spans the joint.`,
      );
    if (cleat)
      notes.push(
        `${cleat.letter}: rip the French cleat blank at 45° into a panel half and a wall half; screw the wall half into studs.`,
      );
    for (const g of legPlan(d.parameters)) {
      const x = parts.find((q) => q.key === g.key);
      if (!x) continue;
      const taper = g.faceTaper
        ? `taper every face ${frac16(g.faceTaper)} over ${frac16(g.axis)} (${g.taperAngle.toFixed(1)}° jig) to ${frac16(g.foot)} square at the floor`
        : "no taper";
      notes.push(
        g.splay
          ? `${x.letter}: ${taper}; cut both ends parallel, ${g.splay}° off square; the foot lands ${frac16(g.run)} outboard. See the leg page.`
          : `${x.letter}: ${taper}; ends square.`,
      );
    }
  }
  const size =
    formOf(d) === "bed"
      ? overallSize(d)
      : {
          width: d.parameters.width,
          depth: d.parameters.depth,
          height: d.parameters.height,
        };
  return {
    name: d.name,
    form: formOf(d),
    overall: {
      width: toIn(size.width),
      depth: toIn(size.depth),
      height: toIn(size.height),
    },
    fit,
    parts,
    sheetGroups: groups,
    sheets: groups.flatMap((g) => g.sheets),
    solidLinearInches: solidLinear,
    solidStock,
    legs: formOf(d) === "bed" ? legPlan(d.parameters) : [],
    notes,
  };
}

/* -------------------------------- cut list ------------------------------- */

/**
 * Cut list rows: letter, name, qty, inches exact + fractional, mm, thickness,
 * material, grain, sheet.
 * @param {ReturnType<typeof buildPack>} pack
 */
export function cutListRows(pack) {
  return pack.parts.map((x) => ({
    letter: x.letter,
    name: x.name,
    qty: x.qty,
    lengthIn: in3(x.length),
    lengthFrac: frac16(x.length),
    widthIn: in3(x.width),
    widthFrac: frac16(x.width),
    thicknessIn: in3(x.thickness),
    thicknessFrac: frac16(x.thickness),
    lengthMm: Number((x.length * MM_PER_IN).toFixed(1)),
    widthMm: Number((x.width * MM_PER_IN).toFixed(1)),
    thicknessMm: Number((x.thickness * MM_PER_IN).toFixed(1)),
    material: x.material,
    grain: x.grain,
    sheet: (x.sheets || []).join(" / "),
  }));
}

const csvCell = (v) => `"${String(v).replaceAll('"', '""')}"`;

/** Cut list CSV. @param {import("./furniture-studio.js").Concept} d */
export function toCutListCsv(d) {
  const rows = cutListRows(buildPack(d));
  return [
    [
      "Letter",
      "Part",
      "Qty",
      "Length in",
      "Length (1/16)",
      "Width in",
      "Width (1/16)",
      "Thickness in",
      "Length mm",
      "Width mm",
      "Thickness mm",
      "Material",
      "Grain",
      "Sheet",
    ],
    ...rows.map((r) => [
      r.letter,
      r.name,
      r.qty,
      r.lengthIn,
      r.lengthFrac,
      r.widthIn,
      r.widthFrac,
      r.thicknessFrac,
      r.lengthMm,
      r.widthMm,
      r.thicknessMm,
      r.material,
      r.grain,
      r.sheet,
    ]),
  ]
    .map((r) => r.map(csvCell).join(","))
    .join("\n");
}

/* ---------------------------------- DXF ---------------------------------- */

export const DXF_LAYERS = Object.freeze({
  sheet: "SHEET_DO_NOT_CUT",
  cut: "CUT_PROFILE_OUTSIDE",
  labels: "LABELS_DO_NOT_CUT",
});

const num = (n) => String(Number(n.toFixed(4)));

function dxfPolyline(layer, pts) {
  let out = `0\nPOLYLINE\n8\n${layer}\n66\n1\n10\n0\n20\n0\n30\n0\n70\n1\n`;
  for (const [x, y] of pts)
    out += `0\nVERTEX\n8\n${layer}\n10\n${num(x)}\n20\n${num(y)}\n30\n0\n`;
  return `${out}0\nSEQEND\n8\n${layer}\n`;
}

const rectPts = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

function dxfText(layer, x, y, height, text) {
  return `0\nTEXT\n8\n${layer}\n10\n${num(x)}\n20\n${num(y)}\n30\n0\n40\n${num(height)}\n1\n${text.replace(/[\r\n]/g, " ")}\n`;
}

/**
 * One nested sheet as an R12 ASCII DXF in inches: the sheet outline (do not
 * cut), each part as a closed polyline at NET size (the CAM applies the
 * outside offset) and the part letters. X runs along the sheet length.
 * @param {ReturnType<typeof buildPack>["sheets"][number]} sheet
 * @param {SheetSpec} spec
 * @param {string} [title]
 */
export function toSheetDxf(sheet, spec, title = "") {
  const layers = [
    [DXF_LAYERS.sheet, 8],
    [DXF_LAYERS.cut, 1],
    [DXF_LAYERS.labels, 3],
  ];
  let out = "999\nModernCre8ve Furniture Studio build pack\n";
  out += `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSUNITS\n70\n1\n9\n$MEASUREMENT\n70\n0\n9\n$EXTMIN\n10\n0\n20\n0\n30\n0\n9\n$EXTMAX\n10\n${num(spec.length)}\n20\n${num(spec.width)}\n30\n0\n0\nENDSEC\n`;
  out += `0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLTYPE\n70\n1\n0\nLTYPE\n2\nCONTINUOUS\n70\n0\n3\nSolid line\n72\n65\n73\n0\n40\n0\n0\nENDTAB\n0\nTABLE\n2\nLAYER\n70\n${layers.length}\n`;
  for (const [name, color] of layers)
    out += `0\nLAYER\n2\n${name}\n70\n0\n62\n${color}\n6\nCONTINUOUS\n`;
  out += "0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n";
  out += dxfPolyline(DXF_LAYERS.sheet, rectPts(0, 0, spec.length, spec.width));
  for (const pl of sheet.placements)
    out += dxfPolyline(
      DXF_LAYERS.cut,
      rectPts(pl.x, pl.y, pl.length, pl.width),
    );
  for (const pl of sheet.placements) {
    const h = Math.max(0.25, Math.min(1.5, pl.width * 0.3));
    out += dxfText(
      DXF_LAYERS.labels,
      pl.x + 0.3,
      pl.y + pl.width / 2 - h / 2,
      h,
      `${pl.letter} ${frac16(pl.length)} x ${frac16(pl.width)}`,
    );
  }
  if (title)
    out += dxfText(DXF_LAYERS.labels, 0, spec.width + 0.5, 0.75, title);
  return `${out}0\nENDSEC\n0\nEOF\n`;
}

/**
 * Minimal R12 reader for the files above: closed polylines and text by
 * layer, plus header variables. Used by tests and to sanity-check exports.
 * @param {string} text
 */
export function parseDxf(text) {
  const lines = text.split(/\r?\n/);
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2)
    pairs.push([Number(lines[i].trim()), lines[i + 1].trim()]);
  const header = {};
  const polylines = [];
  const texts = [];
  let section = "";
  let current = null;
  let entity = null;
  for (let i = 0; i < pairs.length; i++) {
    const [code, value] = pairs[i];
    if (code === 0 && value === "SECTION") {
      section = pairs[i + 1]?.[1] || "";
      continue;
    }
    if (section === "HEADER" && code === 9) {
      header[value] = pairs[i + 1]?.[1];
      continue;
    }
    if (section !== "ENTITIES") continue;
    if (code === 0) {
      if (value === "POLYLINE") {
        current = { layer: "", closed: false, points: [] };
        entity = current;
      } else if (value === "VERTEX" && current) {
        entity = { vertex: true, x: 0, y: 0 };
        current.points.push(entity);
      } else if (value === "SEQEND") {
        if (current) polylines.push(current);
        current = null;
        entity = null;
      } else if (value === "TEXT") {
        entity = { layer: "", x: 0, y: 0, height: 0, text: "" };
        texts.push(entity);
      } else entity = null;
      continue;
    }
    if (!entity) continue;
    if (code === 8 && !entity.vertex) entity.layer = value;
    if (code === 10) entity.x = Number(value);
    if (code === 20) entity.y = Number(value);
    if (code === 40) entity.height = Number(value);
    if (code === 1) entity.text = value;
    if (code === 70 && entity === current)
      entity.closed = (Number(value) & 1) === 1;
  }
  return {
    header,
    polylines: polylines.map((pl) => {
      const xs = pl.points.map((v) => v.x);
      const ys = pl.points.map((v) => v.y);
      return {
        layer: pl.layer,
        closed: pl.closed,
        points: pl.points.map((v) => [v.x, v.y]),
        bounds: {
          x: Math.min(...xs),
          y: Math.min(...ys),
          length: Math.max(...xs) - Math.min(...xs),
          width: Math.max(...ys) - Math.min(...ys),
        },
      };
    }),
    texts,
  };
}

/**
 * DXF files for every nested sheet of a concept.
 * @param {import("./furniture-studio.js").Concept} d
 * @returns {{name:string; label:string; text:string}[]}
 */
export function cncDxfFiles(d) {
  const pack = buildPack(d);
  return pack.sheetGroups.flatMap((g) =>
    g.sheets.map((sheet) => ({
      name: `${g.stockKey.replace(/[^a-z0-9]+/gi, "-")}-sheet-${sheet.index + 1}.dxf`,
      label: sheet.label,
      text: toSheetDxf(
        sheet,
        g.spec,
        `${d.name} - ${sheet.label} - ${g.spec.width} x ${g.spec.length} in - NET part outlines`,
      ),
    })),
  );
}

/* -------------------------------- assembly ------------------------------- */

/**
 * @typedef {{name:string; letter:string; material:"ply"|"solid"|"luan"|"slide"; x:number; y:number; z:number; w:number; d:number; h:number; frustum?: import("./furniture-studio.js").Frustum}} AsmBox
 */

/**
 * The build as named boxes in mm (x left → right, y front → back, z up):
 * carcass, drawer boxes and placeholder slides ("…_purchased").
 * @param {import("./furniture-studio.js").Concept} d
 * @returns {AsmBox[]}
 */
export function buildAssembly(d) {
  const pack = buildPack(d);
  const byKey = Object.fromEntries(pack.parts.map((x) => [x.key, x.letter]));
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  /** @type {AsmBox[]} */
  const out = [];
  /** @type {AsmAdd} */
  const add = (key, name, material, x, y, z, w, dd, h, frustum) =>
    out.push({
      name: `${byKey[key] ? `${byKey[key]}_` : ""}${slug(name)}`,
      letter: byKey[key] || "",
      material,
      x,
      y,
      z,
      w,
      d: dd,
      h,
      ...(frustum ? { frustum } : {}),
    });
  if (formOf(d) === "bed") bedAssembly(d.parameters, pack.fit, add, out);
  else apronAssembly(d.parameters, pack.fit, add, out);
  return out;
}

/**
 * @typedef {(key:string, name:string, material:AsmBox["material"], x:number, y:number, z:number, w:number, d:number, h:number, frustum?: AsmBox["frustum"]) => void} AsmAdd
 */

/**
 * One drawer box (sides, ends, luan bottom) and its two placeholder slides,
 * sized from the fit (mm out). `o` is the opening's left edge and width in mm,
 * `z0` the opening's floor and `boxY` the box's front face.
 * @param {ReturnType<typeof drawerFit>} fit
 * @param {ReturnType<typeof drawerFit>["drawers"][number]} b
 * @param {{x:number; w:number}} o
 * @param {{z0:number; openingH:number; boxY:number; endKey:string; bottomKey:string}} at
 * @param {AsmAdd} add
 * @param {AsmBox[]} out
 */
function drawerBoxAssembly(fit, b, o, at, add, out) {
  const S = BUILD_PACK_SPEC;
  const mm = (inches) => inches * MM_PER_IN;
  const side = mm(S.boxSide);
  const boxH = mm(fit.boxHeight);
  const depth = mm(fit.slide);
  const lift = mm(fit.lift);
  const bz = at.z0 + lift;
  const n = b.index + 1;
  const gap = mm(fit.clearance);
  const bx = o.x + gap;
  const bw = mm(b.boxWidth);
  const boxY = at.boxY;
  add(
    "box-side",
    `drawer ${n} box side left`,
    "solid",
    bx,
    boxY,
    bz,
    side,
    depth,
    boxH,
  );
  add(
    "box-side",
    `drawer ${n} box side right`,
    "solid",
    bx + bw - side,
    boxY,
    bz,
    side,
    depth,
    boxH,
  );
  add(
    at.endKey,
    `drawer ${n} box front`,
    "solid",
    bx + side,
    boxY,
    bz,
    bw - 2 * side,
    side,
    boxH,
  );
  add(
    at.endKey,
    `drawer ${n} box back`,
    "solid",
    bx + side,
    boxY + depth - side,
    bz,
    bw - 2 * side,
    side,
    boxH,
  );
  const inset = side - mm(S.grooveDepth) + mm(S.bottomClearance) / 2;
  add(
    at.bottomKey,
    `drawer ${n} box bottom`,
    "luan",
    bx + inset,
    boxY + inset,
    bz + mm(fit.grooveUp),
    mm(b.bottom.width),
    mm(b.bottom.depth),
    mm(S.bottomThickness),
  );
  // Placeholder runners: beside the box (side-mount) or under its sides, on
  // the opening's floor (undermount).
  const under = fit.kind === "undermount";
  const slideW = under ? gap + side : gap;
  const slideH = under ? lift : Math.min(45, boxH * 0.6);
  const sz = under ? at.z0 : bz + boxH / 2 - slideH / 2;
  for (const [sideName, sx] of [
    ["left", o.x],
    ["right", o.x + o.w - slideW],
  ])
    out.push({
      name: `drawer_${n}_slide_${sideName}_${fit.slide}in_purchased`,
      letter: "",
      material: "slide",
      x: sx,
      y: boxY,
      z: sz,
      w: slideW,
      d: under && fit.runner ? fit.runner.runner : depth,
      h: slideH,
    });
}

/**
 * Apron carcass and drawers (mm).
 * @param {import("./furniture-studio.js").Parameters} p
 * @param {ReturnType<typeof drawerFit>} fit
 * @param {AsmAdd} add
 * @param {AsmBox[]} out
 */
function apronAssembly(p, fit, add, out) {
  const l = apronLayout(p);
  const front = p.frontOverhang;
  add("top", "top", "ply", 0, 0, p.height - p.top, p.width, p.depth, p.top);
  add(
    "deck",
    "drawer deck",
    "ply",
    l.x0,
    front,
    l.deckZ,
    l.span,
    p.depth - front,
    p.rail,
  );
  add(
    "side-left",
    "left side",
    "ply",
    p.overhang,
    front,
    0,
    p.side,
    p.depth - front,
    p.height - p.top,
  );
  add(
    "side-right",
    "right side",
    "ply",
    p.width - p.overhang - p.side,
    front,
    0,
    p.side,
    p.depth - front,
    p.height - p.top,
  );
  const z0 = l.deckZ + p.rail;
  add(
    "rail",
    "rear apron rail",
    "ply",
    l.x0,
    p.depth - p.rail,
    z0,
    l.span,
    p.rail,
    l.openingH,
  );
  l.openings.forEach((o, i) =>
    add(
      `front-${i + 1}`,
      `drawer ${i + 1} front`,
      "ply",
      o.x + p.gap,
      front,
      z0 + p.gap,
      o.w - 2 * p.gap,
      p.rail,
      l.openingH - 2 * p.gap,
    ),
  );
  for (let i = 0; i < l.openings.length - 1; i++) {
    const o = l.openings[i];
    add(
      `divider-${i + 1}`,
      `drawer divider ${i + 1}`,
      "ply",
      o.x + o.w,
      front,
      z0,
      p.rail,
      p.depth - front - p.rail,
      l.openingH,
    );
  }
  for (const b of fit.drawers) {
    const o = l.openings[b.index];
    const n = b.index + 1;
    drawerBoxAssembly(
      fit,
      b,
      o,
      {
        z0,
        openingH: l.openingH,
        boxY: front + p.rail,
        endKey: `box-end-${n}`,
        bottomKey: `box-bottom-${n}`,
      },
      add,
      out,
    );
    const tr = trayFit({ parameters: p }, fit, b);
    if (tr) trayAssembly(fit, b, o, z0, front + p.rail, tr, add);
  }
}

/**
 * One divider tray in its drawer box (mm out).
 * @param {ReturnType<typeof drawerFit>} fit
 * @param {ReturnType<typeof drawerFit>["drawers"][number]} b
 * @param {{x:number; w:number}} o
 * @param {number} z0 the opening's floor
 * @param {number} boxY the box's front face
 * @param {NonNullable<ReturnType<typeof trayFit>>} tr
 * @param {AsmAdd} add
 */
function trayAssembly(fit, b, o, z0, boxY, tr, add) {
  const S = BUILD_PACK_SPEC;
  const mm = (inches) => inches * MM_PER_IN;
  const n = b.index + 1;
  const t = mm(tr.t);
  const w = mm(tr.width);
  const d = mm(tr.depth);
  const wall = mm(tr.wall);
  const x = o.x + mm(fit.clearance + S.boxSide) + APRON_TRAY.play;
  const y = boxY + mm(S.boxSide) + APRON_TRAY.play;
  const z = z0 + mm(fit.lift + fit.grooveUp + S.bottomThickness);
  const k = (part) => `tray-${part}-${n}`;
  add(k("bottom"), `drawer ${n} tray bottom`, "ply", x, y, z, w, d, t);
  add(k("end"), `drawer ${n} tray front`, "ply", x, y, z + t, w, t, wall);
  add(
    k("end"),
    `drawer ${n} tray back`,
    "ply",
    x,
    y + d - t,
    z + t,
    w,
    t,
    wall,
  );
  for (const [side, sx] of [
    ["left", x],
    ["right", x + w - t],
  ])
    add(
      k("side"),
      `drawer ${n} tray side ${side}`,
      "ply",
      sx,
      y + t,
      z + t,
      t,
      d - 2 * t,
      wall,
    );
  const cellW = mm(tr.cellWidth);
  const cellD = mm(tr.cellDepth);
  for (let r = 1; r < tr.rows; r++)
    add(
      k("cross"),
      `drawer ${n} tray cross divider ${r}`,
      "ply",
      x + t,
      y + t + r * (cellD + t) - t,
      z + t,
      w - 2 * t,
      t,
      wall,
    );
  for (let c = 1; c < tr.cols; c++)
    add(
      k("long"),
      `drawer ${n} tray long divider ${c}`,
      "ply",
      x + t + c * (cellW + t) - t,
      y + t,
      z + t,
      t,
      d - 2 * t,
      wall,
    );
}

/**
 * Bed frame, headboard and nightstands (mm), mirroring the model's parts;
 * drawer boxes come from the fit. Legs are splayed, tapered frustums.
 * @param {import("./furniture-studio.js").Parameters} p
 * @param {ReturnType<typeof drawerFit>} fit
 * @param {AsmAdd} add
 * @param {AsmBox[]} out
 */
function bedAssembly(p, fit, add, out) {
  const l = bedLayout(p);
  const W = l.width;
  const L = l.length;
  const deckZ = p.deckHeight - p.deck;
  add(
    "side-rail",
    "left side rail",
    "solid",
    0,
    0,
    l.railZ,
    p.rail,
    L,
    p.railHeight,
  );
  add(
    "side-rail",
    "right side rail",
    "solid",
    W - p.rail,
    0,
    l.railZ,
    p.rail,
    L,
    p.railHeight,
  );
  add(
    "end-rail",
    "foot rail",
    "solid",
    p.rail,
    0,
    l.railZ,
    l.innerW,
    p.rail,
    p.railHeight,
  );
  add(
    "end-rail",
    "head rail",
    "solid",
    p.rail,
    L - p.rail,
    l.railZ,
    l.innerW,
    p.rail,
    p.railHeight,
  );
  add(
    "spine",
    "centre spine",
    "solid",
    (W - p.rail) / 2,
    p.rail,
    l.railZ,
    p.rail,
    l.innerL,
    p.railHeight - p.deck,
  );
  add(
    "cleat",
    "left deck cleat",
    "solid",
    p.rail,
    p.rail,
    deckZ - BED_CLEAT.h,
    BED_CLEAT.w,
    l.innerL,
    BED_CLEAT.h,
  );
  add(
    "cleat",
    "right deck cleat",
    "solid",
    W - p.rail - BED_CLEAT.w,
    p.rail,
    deckZ - BED_CLEAT.h,
    BED_CLEAT.w,
    l.innerL,
    BED_CLEAT.h,
  );
  add(
    "deck",
    "left deck panel",
    "ply",
    p.rail,
    p.rail,
    deckZ,
    l.deckHalf,
    l.innerL,
    p.deck,
  );
  add(
    "deck",
    "right deck panel",
    "ply",
    (W + p.rail) / 2,
    p.rail,
    deckZ,
    l.deckHalf,
    l.innerL,
    p.deck,
  );
  const legKey = (g) => (g.side || !p.legSplay ? "leg" : "centre-leg");
  for (const g of bedLegs(p)) {
    const frustum = { foot: g.foot, top: g.top };
    const b = frustumBox(frustum, 0, g.height);
    const shaped = g.splay || p.legFoot !== p.leg;
    add(
      legKey(g),
      g.label,
      "solid",
      b.x,
      b.y,
      b.z,
      b.w,
      b.d,
      b.h,
      shaped ? frustum : undefined,
    );
  }
  const headLength = p.headboardWidth;
  const sections = Math.ceil(toIn(headLength) / plyRunLength() - EPS);
  const panelH = p.headboardHeight - p.headboardBottom;
  for (let i = 0; i < sections; i++)
    add(
      "headboard",
      sections > 1 ? `headboard panel ${i + 1}` : "headboard panel",
      "ply",
      l.headX + (i * headLength) / sections,
      L,
      p.headboardBottom,
      headLength / sections,
      p.panel,
      panelH,
    );
  add(
    "french-cleat",
    "french cleat",
    "solid",
    l.headX + 100,
    L + p.panel,
    p.headboardHeight - 200,
    p.headboardWidth - 200,
    20,
    80,
  );

  const sideH = p.standHeight - 2 * p.case;
  l.standsX.forEach((sx, i) => {
    const side = i === 0 ? "left" : "right";
    const y0 = l.standY;
    const z0 = l.standZ;
    add(
      "stand-top-bottom",
      `${side} nightstand bottom`,
      "ply",
      sx,
      y0,
      z0,
      p.standWidth,
      p.standDepth,
      p.case,
    );
    add(
      "stand-top-bottom",
      `${side} nightstand top`,
      "ply",
      sx,
      y0,
      p.standTop - p.case,
      p.standWidth,
      p.standDepth,
      p.case,
    );
    add(
      "stand-side",
      `${side} nightstand side left`,
      "ply",
      sx,
      y0,
      z0 + p.case,
      p.case,
      p.standDepth,
      sideH,
    );
    add(
      "stand-side",
      `${side} nightstand side right`,
      "ply",
      sx + p.standWidth - p.case,
      y0,
      z0 + p.case,
      p.case,
      p.standDepth,
      sideH,
    );
    add(
      "stand-back",
      `${side} nightstand back`,
      "ply",
      sx + p.case,
      L - p.case,
      z0 + p.case,
      l.openingW,
      p.case,
      sideH,
    );
    add(
      "front",
      `nightstand drawer ${i + 1} front`,
      "ply",
      sx + p.case + p.gap,
      y0,
      z0 + p.case + p.gap,
      l.openingW - 2 * p.gap,
      p.case,
      l.openingH - 2 * p.gap,
    );
    drawerBoxAssembly(
      fit,
      fit.drawers[i],
      { x: sx + p.case, w: l.openingW },
      {
        z0: z0 + p.case,
        openingH: l.openingH,
        boxY: y0 + p.case,
        endKey: "box-end",
        bottomKey: "box-bottom",
      },
      add,
      out,
    );
  });
  return out;
}

/** Overall bounding box of named boxes (mm). @param {AsmBox[]} boxes */
export function assemblyBounds(boxes) {
  const min = [0, 1, 2].map((i) =>
    Math.min(...boxes.map((b) => [b.x, b.y, b.z][i])),
  );
  const max = [0, 1, 2].map((i) =>
    Math.max(...boxes.map((b) => [b.x + b.w, b.y + b.d, b.z + b.h][i])),
  );
  return { min, max, size: max.map((v, i) => v - min[i]) };
}

/** JSON for scripts/furniture-studio-export-step.py. @param {import("./furniture-studio.js").Concept} d */
export function toAssemblyJson(d) {
  const r3 = (n) => Number(n.toFixed(3));
  const boxes = buildAssembly(d).map((b) => ({
    ...b,
    ...Object.fromEntries(
      ["x", "y", "z", "w", "d", "h"].map((k) => [k, r3(b[k])]),
    ),
    ...(b.frustum
      ? {
          frustum: {
            foot: b.frustum.foot.map(r3),
            top: b.frustum.top.map(r3),
          },
        }
      : {}),
  }));
  return JSON.stringify(
    {
      name: d.name,
      units: "mm",
      axes: "X left to right, Y front to back, Z up",
      boxes,
    },
    null,
    2,
  );
}

/* ---------------------------------- GLB ---------------------------------- */

const GLB_MATERIALS = {
  ply: [0.84, 0.71, 0.55, 1],
  solid: [0.71, 0.61, 0.47, 1],
  luan: [0.63, 0.45, 0.33, 1],
  slide: [0.55, 0.57, 0.6, 1],
};

/**
 * Minimal binary glTF 2.0: one unit cube, one mesh per material, one node per
 * box (scaled and translated), metres, Y up, front facing +Z. A box with a
 * frustum (a splayed, tapered leg) gets its own mesh in place, unscaled.
 * @param {AsmBox[]} boxes
 * @param {string} [name]
 * @returns {Uint8Array}
 */
export function toGlb(boxes, name = "assembly") {
  // 6 faces × 4 vertices of the unit cube [0,1]³ with flat normals.
  const faces = [
    [
      [1, 0, 0],
      [1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1],
    ],
    [
      [-1, 0, 0],
      [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 0],
    ],
    [
      [0, 1, 0],
      [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0],
    ],
    [
      [0, -1, 0],
      [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1],
    ],
    [
      [0, 0, 1],
      [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
    ],
    [
      [0, 0, -1],
      [1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0],
    ],
  ];
  const positions = new Float32Array(72);
  const normals = new Float32Array(72);
  const indices = new Uint16Array(36);
  faces.forEach(([n, v], f) => {
    positions.set(v, f * 12);
    for (let k = 0; k < 4; k++) normals.set(n, f * 12 + k * 3);
    const b = f * 4;
    indices.set([b, b + 1, b + 2, b, b + 2, b + 3], f * 6);
  });
  const materials = Object.keys(GLB_MATERIALS);
  const used = materials.filter((m) => boxes.some((b) => b.material === m));
  // Frustum meshes reuse the cube's face layout and indices: unit corner
  // (a, b, c) is model corner u = a, v = 1 − c (front is min y), t = b.
  const frusta = boxes.filter((b) => b.frustum);
  const extra = frusta.map((b) => {
    const v = partVertices(b);
    const pos = new Float32Array(72);
    const nrm = new Float32Array(72);
    faces.forEach(([, unit], f) => {
      const pts = [0, 1, 2, 3].map((k) => {
        const [a, t, c] = unit.slice(k * 3, k * 3 + 3);
        const u = a;
        const w = 1 - c;
        const i = t * 4 + (w ? (u ? 2 : 3) : u ? 1 : 0);
        const [x, y, z] = v[i];
        return [x / 1000, z / 1000, -y / 1000];
      });
      const e1 = pts[1].map((q, i) => q - pts[0][i]);
      const e2 = pts[2].map((q, i) => q - pts[0][i]);
      const n = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      const len = Math.hypot(...n) || 1;
      pts.forEach((pt, k) => {
        pos.set(pt, f * 12 + k * 3);
        nrm.set(
          n.map((q) => q / len),
          f * 12 + k * 3,
        );
      });
    });
    const min = [0, 1, 2].map((k) =>
      Math.min(...[...Array(24)].map((_, i) => pos[i * 3 + k])),
    );
    const max = [0, 1, 2].map((k) =>
      Math.max(...[...Array(24)].map((_, i) => pos[i * 3 + k])),
    );
    return { pos, nrm, min, max };
  });
  const binLength = 648 + extra.length * 576;
  const gltf = {
    asset: { version: "2.0", generator: "ModernCre8ve Furniture Studio" },
    scene: 0,
    scenes: [{ name, nodes: boxes.map((_, i) => i) }],
    nodes: boxes.map((b) => ({
      name: b.name,
      ...(b.frustum
        ? { mesh: used.length + frusta.indexOf(b) }
        : {
            mesh: used.indexOf(b.material),
            translation: [b.x / 1000, b.z / 1000, -(b.y + b.d) / 1000],
            scale: [b.w / 1000, b.h / 1000, b.d / 1000],
          }),
      extras: {
        letter: b.letter,
        material: b.material,
        sizeMm: [b.w, b.d, b.h],
      },
    })),
    meshes: [
      ...used.map((m, i) => ({
        name: m,
        primitives: [
          { attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: i },
        ],
      })),
      ...frusta.map((b, j) => ({
        name: b.name,
        primitives: [
          {
            attributes: { POSITION: 3 + 2 * j, NORMAL: 4 + 2 * j },
            indices: 2,
            material: used.indexOf(b.material),
          },
        ],
      })),
    ],
    materials: used.map((m) => ({
      name: m,
      pbrMetallicRoughness: {
        baseColorFactor: GLB_MATERIALS[m],
        metallicFactor: m === "slide" ? 0.8 : 0,
        roughnessFactor: m === "slide" ? 0.4 : 0.8,
      },
    })),
    buffers: [{ byteLength: binLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 288, target: 34962 },
      { buffer: 0, byteOffset: 288, byteLength: 288, target: 34962 },
      { buffer: 0, byteOffset: 576, byteLength: 72, target: 34963 },
      ...extra.flatMap((_, j) => [
        {
          buffer: 0,
          byteOffset: 648 + j * 576,
          byteLength: 288,
          target: 34962,
        },
        {
          buffer: 0,
          byteOffset: 648 + j * 576 + 288,
          byteLength: 288,
          target: 34962,
        },
      ]),
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 24,
        type: "VEC3",
        min: [0, 0, 0],
        max: [1, 1, 1],
      },
      { bufferView: 1, componentType: 5126, count: 24, type: "VEC3" },
      { bufferView: 2, componentType: 5123, count: 36, type: "SCALAR" },
      ...extra.flatMap((e, j) => [
        {
          bufferView: 3 + 2 * j,
          componentType: 5126,
          count: 24,
          type: "VEC3",
          min: e.min,
          max: e.max,
        },
        {
          bufferView: 4 + 2 * j,
          componentType: 5126,
          count: 24,
          type: "VEC3",
        },
      ]),
    ],
  };
  const bin = new Uint8Array(binLength);
  bin.set(new Uint8Array(positions.buffer), 0);
  bin.set(new Uint8Array(normals.buffer), 288);
  bin.set(new Uint8Array(indices.buffer), 576);
  extra.forEach((e, j) => {
    bin.set(new Uint8Array(e.pos.buffer), 648 + j * 576);
    bin.set(new Uint8Array(e.nrm.buffer), 648 + j * 576 + 288);
  });
  let json = new TextEncoder().encode(JSON.stringify(gltf));
  const pad = (4 - (json.length % 4)) % 4;
  if (pad) {
    const padded = new Uint8Array(json.length + pad).fill(0x20);
    padded.set(json);
    json = padded;
  }
  const total = 12 + 8 + json.length + 8 + bin.length;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); // "glTF"
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, json.length, true);
  view.setUint32(16, 0x4e4f534a, true); // "JSON"
  out.set(json, 20);
  const binAt = 20 + json.length;
  view.setUint32(binAt, bin.length, true);
  view.setUint32(binAt + 4, 0x004e4942, true); // "BIN\0"
  out.set(bin, binAt + 8);
  return out;
}

/** Reads the JSON chunk of a GLB (tests and sanity checks). @param {Uint8Array} glb */
export function readGlbJson(glb) {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error("Not a GLB.");
  const length = view.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + length)));
}
