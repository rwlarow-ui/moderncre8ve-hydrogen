/**
 * Furniture Studio build pack: shop numbers for the apron (slab-side) form.
 *
 * Pure functions on top of the parametric model in ./furniture-studio.js,
 * shared by `/ops/design` and `scripts/furniture-studio-mcp.mjs`:
 *   - drawer boxes sized from each opening, with a side-mount slide fit
 *   - a lettered cut list (inches: exact to 0.001 and nearest 1/16, plus mm)
 *   - a guillotine nest of the sheet goods (3/4 ply on 48 × 96, 1/4 luan on 24 × 48)
 *   - CNC DXF (R12, inches) of each nested sheet
 *   - a named-box assembly (mm) and a minimal binary glTF (GLB) of it
 *
 * Shop decisions (Rob, 2026-12): carcass panels and drawer fronts are cut from
 * the ply sheet, drawer boxes are 1/2 in solid wood with 1/4 in luan bottoms,
 * shop numbers are in inches. The model itself stays in mm.
 */

import { apronLayout, formOf, isBlocked } from "./furniture-studio.js";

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
});

/** Part letters: I and O are skipped (they read as 1 and 0 on a shop floor). */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const EPS = 1e-9;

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

/** "15.428 (15 7/16)" */
export const fmtIn = (inches) => `${in3(inches)} (${frac16(inches)})`;

/* ----------------------------- availability ----------------------------- */

/**
 * Why no build pack can be made for this concept (empty = available).
 * @param {import("./furniture-studio.js").Concept} d
 */
export function buildPackUnavailable(d) {
  if (formOf(d) !== "apron")
    return [
      "Build packs are available for the slab-side apron form only; not available for this form.",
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
  const S = BUILD_PACK_SPEC;
  const p = d.parameters;
  const l = apronLayout(p);
  const sideDepth = toIn(p.depth - p.overhang);
  const front = toIn(p.rail);
  const rearRail = toIn(p.rail);
  const insideDepth = sideDepth - front - rearRail;
  const slide =
    [...S.slideLengths].reverse().find((len) => len <= insideDepth + EPS) ??
    null;
  const openingHeight = toIn(l.openingH);
  const boxHeight =
    Math.floor((openingHeight - S.boxHeightAllowance) / S.boxHeightStep + EPS) *
    S.boxHeightStep;
  const issues = [];
  if (!slide)
    issues.push(
      `Inside depth ${fmtIn(insideDepth)} in is shorter than the shortest standard slide (${S.slideLengths[0]} in). Increase depth or reduce the front overhang.`,
    );
  if (boxHeight < 2)
    issues.push(
      `Drawer box would be ${frac16(boxHeight)} in tall (under 2 in). Increase the apron height.`,
    );
  const drawers = l.openings.map((o, i) => {
    const openingWidth = toIn(o.w);
    const boxWidth = openingWidth - 2 * S.slideClearance;
    const innerWidth = boxWidth - 2 * S.boxSide;
    const depth = slide ?? 0;
    if (innerWidth < 4)
      issues.push(
        `Drawer ${i + 1} box would be ${frac16(innerWidth)} in wide inside (under 4 in).`,
      );
    return {
      index: i,
      lead: i === l.openings.length - 1 && l.openings.length > 1,
      openingX: toIn(o.x),
      openingWidth,
      openingHeight,
      boxWidth,
      boxDepth: depth,
      boxHeight,
      innerWidth,
      clearanceEachSide: S.slideClearance,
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
    spareDepth: slide ? insideDepth - slide : 0,
    openingHeight,
    boxHeight,
    drawers,
    issues,
  };
}

/* ------------------------------ lettered parts --------------------------- */

/**
 * @typedef {{letter:string; key:string; name:string; qty:number; length:number; width:number; thickness:number; material:string; stock:"ply"|"solid"|"luan"; stockKey:string; grain:string; group:"carcass"|"drawer"; drawer?:number; sheets?:string[]}} PackPart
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
    label: `${mm} mm ply`,
    material: `${mm} mm plywood (~${frac16(t)} in)`,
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
  const l = apronLayout(p);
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
  const depthBehindFront = toIn(p.depth - p.overhang);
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
      toIn(p.depth - p.overhang - p.rail),
      toIn(l.openingH),
      toIn(p.rail),
      "Front to back",
    );

  if (!fit.slide || fit.boxHeight <= 0) return parts;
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
  return parts;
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
 * The whole build pack for an apron concept: drawer fit, lettered parts,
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
    const spec = stock === "luan" ? S.luanSheet : S.plySheet;
    const nest = nestSheets(members, spec);
    const label =
      stock === "luan"
        ? `${frac16(members[0].thickness)} luan`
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
  return {
    name: d.name,
    overall: {
      width: toIn(d.parameters.width),
      depth: toIn(d.parameters.depth),
      height: toIn(d.parameters.height),
    },
    fit,
    parts,
    sheetGroups: groups,
    sheets: groups.flatMap((g) => g.sheets),
    solidLinearInches: solidLinear,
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
 * @typedef {{name:string; letter:string; material:"ply"|"solid"|"luan"|"slide"; x:number; y:number; z:number; w:number; d:number; h:number}} AsmBox
 */

/**
 * The build as named boxes in mm (x left → right, y front → back, z up):
 * carcass, drawer boxes and placeholder slides ("…_purchased").
 * @param {import("./furniture-studio.js").Concept} d
 * @returns {AsmBox[]}
 */
export function buildAssembly(d) {
  const pack = buildPack(d);
  const p = d.parameters;
  const l = apronLayout(p);
  const S = BUILD_PACK_SPEC;
  const mm = (inches) => inches * MM_PER_IN;
  const byKey = Object.fromEntries(pack.parts.map((x) => [x.key, x.letter]));
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  /** @type {AsmBox[]} */
  const out = [];
  const add = (key, name, material, x, y, z, w, dd, h) =>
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
    });
  const front = p.overhang;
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
  const fit = pack.fit;
  const side = mm(S.boxSide);
  const boxH = mm(fit.boxHeight);
  const depth = mm(fit.slide);
  const lift = Math.min(mm(S.boxLift), (l.openingH - boxH) / 2);
  const boxY = front + p.rail;
  const bz = z0 + lift;
  for (const b of fit.drawers) {
    const o = l.openings[b.index];
    const n = b.index + 1;
    const bx = o.x + mm(S.slideClearance);
    const bw = mm(b.boxWidth);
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
      `box-end-${n}`,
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
      `box-end-${n}`,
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
      `box-bottom-${n}`,
      `drawer ${n} box bottom`,
      "luan",
      bx + inset,
      boxY + inset,
      bz + mm(S.grooveUp),
      mm(b.bottom.width),
      mm(b.bottom.depth),
      mm(S.bottomThickness),
    );
    const slideH = Math.min(45, boxH * 0.6);
    const sz = bz + boxH / 2 - slideH / 2;
    for (const [sideName, sx] of [
      ["left", o.x],
      ["right", o.x + o.w - mm(S.slideClearance)],
    ])
      out.push({
        name: `drawer_${n}_slide_${sideName}_${fit.slide}in_purchased`,
        letter: "",
        material: "slide",
        x: sx,
        y: boxY,
        z: sz,
        w: mm(S.slideClearance),
        d: depth,
        h: slideH,
      });
  }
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
  const boxes = buildAssembly(d).map((b) => ({
    ...b,
    ...Object.fromEntries(
      ["x", "y", "z", "w", "d", "h"].map((k) => [k, Number(b[k].toFixed(3))]),
    ),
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
 * box (scaled and translated), metres, Y up, front facing +Z.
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
  const gltf = {
    asset: { version: "2.0", generator: "ModernCre8ve Furniture Studio" },
    scene: 0,
    scenes: [{ name, nodes: boxes.map((_, i) => i) }],
    nodes: boxes.map((b) => ({
      name: b.name,
      mesh: used.indexOf(b.material),
      translation: [b.x / 1000, b.z / 1000, -(b.y + b.d) / 1000],
      scale: [b.w / 1000, b.h / 1000, b.d / 1000],
      extras: {
        letter: b.letter,
        material: b.material,
        sizeMm: [b.w, b.d, b.h],
      },
    })),
    meshes: used.map((m, i) => ({
      name: m,
      primitives: [
        { attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: i },
      ],
    })),
    materials: used.map((m) => ({
      name: m,
      pbrMetallicRoughness: {
        baseColorFactor: GLB_MATERIALS[m],
        metallicFactor: m === "slide" ? 0.8 : 0,
        roughnessFactor: m === "slide" ? 0.4 : 0.8,
      },
    })),
    buffers: [{ byteLength: 648 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 288, target: 34962 },
      { buffer: 0, byteOffset: 288, byteLength: 288, target: 34962 },
      { buffer: 0, byteOffset: 576, byteLength: 72, target: 34963 },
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
    ],
  };
  const bin = new Uint8Array(648);
  bin.set(new Uint8Array(positions.buffer), 0);
  bin.set(new Uint8Array(normals.buffer), 288);
  bin.set(new Uint8Array(indices.buffer), 576);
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
