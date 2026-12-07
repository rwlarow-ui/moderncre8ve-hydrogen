/**
 * Printable build pack: Letter-landscape SVG pages drawn from the model, and
 * a standalone HTML document wrapping them (print CSS, one page per sheet).
 * No external assets, so the same HTML works from `/ops/design` and as a file
 * written by the furniture-studio MCP server.
 *
 * Pages: concept summary + cut list, one top-down layout per nested sheet,
 * iso / front / section views at one shared scale with lettered leaders,
 * the bed's leg taper and splay, drawer-box strips, and the drawer + slide
 * fit section.
 */

import {
  assemblyBounds,
  BUILD_PACK_NOTICE,
  BUILD_PACK_SPEC,
  buildAssembly,
  buildPack,
  cutListRows,
  frac16,
  in3,
  MM_PER_IN,
  toIn,
  trayFit,
} from "./furniture-build-pack.js";
import {
  bedLayout,
  bedLegs,
  formOf,
  partVertices,
  UNDERMOUNT,
} from "./furniture-studio.js";

/** Page box in SVG units: 100 units per inch on a 10.5 × 8 in printable area. */
export const PAGE = Object.freeze({ width: 1050, height: 800 });

const INK = "#2b2620";
const MUTED = "#7a6e60";
const PLY = "#e9d6b6";
const SOLID = "#d8c09a";
const LUAN = "#c9a27f";
const SLIDE = "#a9adb3";
const FILL = { ply: PLY, solid: SOLID, luan: LUAN, tray: PLY, slide: SLIDE };

const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const f = (n) => Number(n.toFixed(2));

function text(
  x,
  y,
  s,
  {
    size = 12,
    weight = 400,
    anchor = "start",
    fill = INK,
    family = "sans",
  } = {},
) {
  const font =
    family === "mono"
      ? "ui-monospace, Menlo, Consolas, monospace"
      : "Helvetica, Arial, sans-serif";
  return `<text x="${f(x)}" y="${f(y)}" font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${esc(s)}</text>`;
}

const rect = (
  x,
  y,
  w,
  h,
  { fill = "none", stroke = INK, width = 1, dash = "" } = {},
) =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

const line = (x1, y1, x2, y2, { stroke = INK, width = 1, dash = "" } = {}) =>
  `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

/** Horizontal dimension line with end ticks and a centred label. */
function hDim(x1, x2, y, label, { size = 10 } = {}) {
  return [
    line(x1, y, x2, y, { stroke: MUTED, width: 0.8 }),
    line(x1, y - 4, x1, y + 4, { stroke: MUTED, width: 0.8 }),
    line(x2, y - 4, x2, y + 4, { stroke: MUTED, width: 0.8 }),
    text((x1 + x2) / 2, y - 3, label, { size, anchor: "middle", fill: INK }),
  ].join("");
}

/** Vertical dimension line, label rotated. */
function vDim(x, y1, y2, label, { size = 10 } = {}) {
  const cy = (y1 + y2) / 2;
  return [
    line(x, y1, x, y2, { stroke: MUTED, width: 0.8 }),
    line(x - 4, y1, x + 4, y1, { stroke: MUTED, width: 0.8 }),
    line(x - 4, y2, x + 4, y2, { stroke: MUTED, width: 0.8 }),
    `<text x="${f(x - 4)}" y="${f(cy)}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" text-anchor="middle" fill="${INK}" transform="rotate(-90 ${f(x - 4)} ${f(cy)})">${esc(label)}</text>`,
  ].join("");
}

function page(title, n, total, conceptName, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.width} ${PAGE.height}" width="10.5in" height="8in" role="img" aria-label="${esc(title)}">
<rect x="0" y="0" width="${PAGE.width}" height="${PAGE.height}" fill="#fff"/>
${rect(6, 6, PAGE.width - 12, PAGE.height - 12, { width: 1.2 })}
${text(24, 40, conceptName, { size: 20, weight: 700 })}
${text(24, 60, title, { size: 13, fill: MUTED })}
${text(PAGE.width - 24, 40, "MODERNCRE8VE · FURNITURE STUDIO BUILD PACK", { size: 11, anchor: "end", fill: MUTED })}
${text(PAGE.width - 24, 60, `Page ${n} of ${total}`, { size: 12, anchor: "end" })}
${line(18, 72, PAGE.width - 18, 72, { stroke: MUTED, width: 0.6 })}
${body}
${line(18, PAGE.height - 34, PAGE.width - 18, PAGE.height - 34, { stroke: MUTED, width: 0.6 })}
${text(24, PAGE.height - 16, "Inches unless noted: exact to 0.001 in, fractions to the nearest 1/16. Check slide spec, sheet thickness and every part against the cut list before cutting.", { size: 10, fill: MUTED })}
</svg>`;
}

/** Greedy word wrap to lines of at most `width` characters. */
function wrap(s, width) {
  const lines = [""];
  for (const word of s.split(/\s+/)) {
    const cur = lines.at(-1);
    if (cur && cur.length + word.length + 1 > width) lines.push(word);
    else lines[lines.length - 1] = cur ? `${cur} ${word}` : word;
  }
  return lines;
}

/* ------------------------------ page 1: summary ---------------------------- */

/*
 * Units (owner, 2026-12): every shop number is in inches; the summary quotes
 * the metric value next to it. Drawings and the cut sheet pages are inches.
 */

/** "15 7/16 in (392 mm)" from inches. */
const inMm = (inches) =>
  `${frac16(inches)} in (${Math.round(inches * MM_PER_IN)} mm)`;
/** "15 7/16 × 23 in (392 × 584 mm)" from inches. */
const inMmX = (...values) =>
  `${values.map(frac16).join(" × ")} in (${values.map((v) => Math.round(v * MM_PER_IN)).join(" × ")} mm)`;
/** Linear run: "286 in (7.3 m)". */
const runInM = (inches) =>
  `${Math.ceil(inches)} in (${((inches * MM_PER_IN) / 1000).toFixed(1)} m)`;

/** @param {ReturnType<typeof import("./furniture-build-pack.js").drawerFit>} fit */
const under = (fit) => fit.kind === "undermount";

/** "2 pairs × 18 in side-mount, 1/2 in clearance each side" */
const slideSummary = (fit, pairs) =>
  under(fit)
    ? `${fit.drawers.length} ${pairs} × ${fit.slide} in undermount (${UNDERMOUNT.name}), box ${frac16(fit.clearance)} in clear each side`
    : `${fit.drawers.length} ${pairs} × ${fit.slide} in side-mount, ${frac16(BUILD_PACK_SPEC.slideClearance)} in clearance each side`;

/** Inside depth, what it takes and what is left over. */
const insideDepthSummary = (fit) => {
  const inside = `${in3(fit.insideDepth)} in (${frac16(fit.insideDepth)}, ${Math.round(fit.insideDepth * MM_PER_IN)} mm)`;
  return under(fit) && fit.runner
    ? `${inside} → ${fit.slide} in (${fit.runner.drawer} mm) drawer, needs ${fit.runner.minDepth} mm inside, ${inMm(fit.spareDepth)} spare`
    : `${inside} → ${fit.slide} in (${Math.round(fit.slide * MM_PER_IN)} mm) slide, ${inMm(fit.spareDepth)} spare`;
};

/** Summary facts for a bed: frame, sheet goods, solid stock, drawers. */
function bedFacts(d, pack) {
  const p = d.parameters;
  const l = bedLayout(p);
  const o = pack.overall;
  const fit = pack.fit;
  const S = BUILD_PACK_SPEC;
  return [
    [
      "Overall",
      `${inMmX(o.width, o.depth, o.height)} W × L × H, headboard to foot`,
    ],
    [
      "Frame",
      `${inMmX(toIn(l.width), toIn(l.length))} for a ${inMmX(toIn(p.mattressWidth), toIn(p.mattressLength))} mattress`,
    ],
    [
      "Heights",
      `deck ${inMm(toIn(p.deckHeight))} · mattress top ~${inMm(toIn(l.mattressTop))} · nightstand top ${inMm(toIn(p.standTop))}`,
    ],
    ["Wood / finish", `${d.wood} · ${d.finish}`],
    [
      "Sheet goods",
      `${pack.sheetGroups
        .filter((g) => g.stockKey.startsWith("ply"))
        .map((g) => g.material)
        .join(", ")}: headboard, deck panels, nightstand cases and fronts`,
    ],
    [
      "Solid stock",
      pack.solidStock
        .filter((x) => !x.letters.every((q) => boxLetters(pack).has(q)))
        .map(
          (x) =>
            `${x.letters.join("")} ${frac16(x.thickness)} × ${frac16(x.width)}: ${runInM(x.linear)}`,
        )
        .join(" · "),
    ],
    [
      "Drawer boxes",
      `${frac16(S.boxSide)} in solid sides / ends, ${frac16(S.bottomThickness)} in luan bottoms; ${runInM(pack.solidStock.filter((x) => x.letters.every((q) => boxLetters(pack).has(q))).reduce((a, x) => a + x.linear, 0))} of ${frac16(S.boxSide)} × ${frac16(fit.boxHeight)} net`,
    ],
    ["Slides", slideSummary(fit, "pairs")],
    ["Inside depth", insideDepthSummary(fit)],
    ["Sheets", pack.sheets.map((s) => s.label).join(", ")],
    [
      "Legs",
      p.legSplay
        ? `4 corner legs splayed ${p.legSplay}° outward, 2 straight centre legs; all taper ${inMm(toIn(p.leg))} → ${inMm(toIn(p.legFoot))} square`
        : `6 straight legs${p.legFoot < p.leg ? `, taper ${inMm(toIn(p.leg))} → ${inMm(toIn(p.legFoot))} square` : `, ${inMm(toIn(p.leg))} square, no taper`}`,
    ],
    [
      "Add waste",
      "Net sizes only: add length, width and joinery allowances to solid stock; leg lengths are square-cut blanks before taper and end cuts.",
    ],
  ];
}

/**
 * Summary row for the divider trays, when the concept has them.
 * @param {import("./furniture-studio.js").Concept} d
 * @param {ReturnType<typeof buildPack>} pack
 */
function trayFacts(d, pack) {
  const trays = pack.fit.drawers
    .map((b) => trayFit(d, pack.fit, b))
    .filter(Boolean);
  if (!trays.length) return [];
  const t = trays[0];
  return [
    [
      "Divider trays",
      `Lift-out, ${t.rows} × ${t.cols} compartments, ${frac16(t.height)} in tall, ${frac16(t.t)} in ply, half-lapped grid; one per drawer (${trays.map((x) => `${frac16(x.width)} × ${frac16(x.depth)} in`).join(", ")})`,
    ],
  ];
}

/** Letters of the drawer-box parts. */
const boxLetters = (pack) =>
  new Set(pack.parts.filter((x) => x.group === "drawer").map((x) => x.letter));

function summaryPage(d, pack) {
  const p = d.parameters;
  const o = pack.overall;
  const fit = pack.fit;
  const dims = (inches, mm) => `${frac16(inches)} in (${mm} mm)`;
  const facts =
    pack.form === "bed"
      ? bedFacts(d, pack)
      : [
          ["Overall", `${inMmX(o.width, o.depth, o.height)} W × D × H`],
          ["Wood / finish", `${d.wood} · ${d.finish}`],
          [
            "Carcass",
            `${pack.sheetGroups
              .filter((g) => g.stockKey.startsWith("ply"))
              .map((g) => g.material)
              .join(", ")}, fronts from the same sheet`,
          ],
          [
            "Drawer boxes",
            `${frac16(BUILD_PACK_SPEC.boxSide)} in solid wood sides / ends, ${frac16(BUILD_PACK_SPEC.bottomThickness)} in luan bottoms in a ${frac16(BUILD_PACK_SPEC.grooveDepth)} deep groove ${frac16(fit.grooveUp)} up`,
          ],
          [
            "Slides",
            slideSummary(fit, fit.drawers.length > 1 ? "pairs" : "pair"),
          ],
          ["Inside depth", insideDepthSummary(fit)],
          ...trayFacts(d, pack),
          [
            "Knee clearance",
            dims(
              (p.height - p.top - p.apron) / MM_PER_IN,
              Math.round(p.height - p.top - p.apron),
            ),
          ],
          ["Sheets", pack.sheets.map((s) => s.label).join(", ")],
          [
            "Solid stock",
            `${frac16(BUILD_PACK_SPEC.boxSide)} × ${frac16(fit.boxHeight)} in, ${runInM(pack.solidLinearInches)} net run (add waste)`,
          ],
        ];
  let y = 100;
  let body = "";
  for (const [k, v] of facts) {
    body += text(24, y, k, { size: 11, fill: MUTED });
    for (const ln of v.length > 120 ? wrap(v, 120) : [v]) {
      body += text(130, y, ln, { size: 11 });
      y += 17;
    }
  }
  const notes = [...pack.notes, BUILD_PACK_NOTICE].flatMap((n) =>
    n.length > 170 ? wrap(n, 170) : [n],
  );
  for (const n of notes) {
    body += text(24, y + 4, n, { size: 10, fill: MUTED });
    y += 15;
  }
  y += 14;
  const cols = [
    ["", 24, "start"],
    ["Part", 50, "start"],
    ["Qty", 262, "end"],
    ["Length", 352, "end"],
    ["", 358, "start"],
    ["Width", 486, "end"],
    ["", 492, "start"],
    ["Thk", 600, "end"],
    ["mm (L × W × T)", 612, "start"],
    ["Material", 780, "start"],
    ["Sheet", 912, "start"],
  ];
  body += rect(18, y - 14, PAGE.width - 36, 20, {
    fill: "#f3ede4",
    stroke: "none",
  });
  for (const [label, x, anchor] of cols)
    body += text(x, y, label, { size: 10, weight: 700, anchor });
  y += 6;
  const rows = cutListRows(pack);
  const rowH = Math.min(22, (PAGE.height - 50 - y) / Math.max(rows.length, 1));
  for (const r of rows) {
    y += rowH;
    body += line(18, y + 6, PAGE.width - 18, y + 6, {
      stroke: "#e4dccf",
      width: 0.6,
    });
    body += text(30, y, r.letter, { size: 13, weight: 700, anchor: "middle" });
    body += text(50, y, r.name, { size: 11 });
    body += text(262, y, `×${r.qty}`, { size: 11, anchor: "end" });
    body += text(352, y, r.lengthFrac, {
      size: 12,
      weight: 700,
      anchor: "end",
    });
    body += text(358, y, `${r.lengthIn.toFixed(3)}`, {
      size: 9,
      fill: MUTED,
      family: "mono",
    });
    body += text(486, y, r.widthFrac, { size: 12, weight: 700, anchor: "end" });
    body += text(492, y, `${r.widthIn.toFixed(3)}`, {
      size: 9,
      fill: MUTED,
      family: "mono",
    });
    body += text(600, y, r.thicknessFrac, { size: 11, anchor: "end" });
    body += text(612, y, `${r.lengthMm} × ${r.widthMm} × ${r.thicknessMm}`, {
      size: 10,
      family: "mono",
    });
    body += text(780, y, r.material, { size: 10 });
    body += text(912, y, r.sheet, { size: 10 });
  }
  return body;
}

/* --------------------------- sheet layout pages ---------------------------- */

function sheetPage(sheet, spec, parts) {
  const scale = Math.min(1000 / spec.length, 470 / spec.width);
  const ox = (PAGE.width - spec.length * scale) / 2;
  const oy = 96;
  const H = spec.width * scale;
  // DXF orientation: origin bottom-left, X along the sheet length.
  const X = (x) => ox + x * scale;
  const Y = (y) => oy + H - y * scale;
  let body = rect(ox, oy, spec.length * scale, H, {
    fill: "#faf7f2",
    width: 1.4,
  });
  body += `<pattern id="hatch-${sheet.index}-${spec.length}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#cfc6b8" stroke-width="2"/></pattern>`;
  for (const oc of sheet.offcuts) {
    body += rect(
      X(oc.x),
      Y(oc.y + oc.width),
      oc.length * scale,
      oc.width * scale,
      {
        fill: `url(#hatch-${sheet.index}-${spec.length})`,
        stroke: "#cfc6b8",
        width: 0.6,
      },
    );
    body += text(
      X(oc.x + oc.length / 2),
      Y(oc.y + oc.width / 2) + 4,
      `offcut ${frac16(oc.length)} × ${frac16(oc.width)}`,
      { size: 10, anchor: "middle", fill: MUTED },
    );
  }
  for (const pl of sheet.placements) {
    const part = parts.find((x) => x.letter === pl.letter);
    const w = pl.length * scale;
    const h = pl.width * scale;
    body += rect(X(pl.x), Y(pl.y + pl.width), w, h, {
      fill: FILL[part?.stock] || PLY,
      width: 1.2,
    });
    const cx = X(pl.x + pl.length / 2);
    const cy = Y(pl.y + pl.width / 2);
    const dims = `${frac16(pl.length)} × ${frac16(pl.width)}`;
    if (h >= 60) {
      const big = Math.min(30, h * 0.4, w * 0.4);
      body += text(cx, cy, pl.letter, {
        size: big,
        weight: 700,
        anchor: "middle",
      });
      body += text(cx, cy + 16, dims, { size: 10, anchor: "middle" });
    } else {
      // Thin strip: letter and size on one line, inside the part.
      const size = Math.max(8, Math.min(16, h * 0.75));
      body += text(X(pl.x) + 6, cy + size * 0.35, pl.letter, {
        size,
        weight: 700,
      });
      if (w > 90)
        body += text(X(pl.x) + 10 + size, cy + 3.5, dims, {
          size: Math.min(10, size),
        });
    }
  }
  // Crosscut lines with their order numbers.
  sheet.strips.forEach((st, i) => {
    const cutX = X(st.x + st.length + spec.kerf / 2);
    body += line(cutX, oy - 10, cutX, oy + H + 10, {
      stroke: "#b5402a",
      width: 1.2,
      dash: "6 4",
    });
    body += `<circle cx="${f(cutX)}" cy="${f(oy - 14)}" r="9" fill="#b5402a"/>`;
    body += text(cutX, oy - 10, String(i + 1), {
      size: 11,
      weight: 700,
      anchor: "middle",
      fill: "#fff",
    });
    body += hDim(
      X(st.x),
      X(st.x + st.length),
      oy + H + 22,
      `strip ${i + 1}: ${frac16(st.length)}`,
    );
  });
  body += text(
    ox,
    oy + H + 50,
    `${spec.width} × ${spec.length} in · ${frac16(spec.margin)} in edge margin · ${frac16(spec.kerf)} in kerf / bit spacing · face grain →  along ${spec.length}`,
    { size: 11, fill: MUTED },
  );
  let y = oy + H + 74;
  body += text(ox, y, "Cut order", { size: 13, weight: 700 });
  for (const [i, step] of sheet.cuts.entries()) {
    y += 17;
    body += text(ox, y, `${i + 1}. ${step}`, { size: 11 });
  }
  return body;
}

/* ------------------------------ legs page --------------------------------- */

const polygon = (
  pts,
  { fill = SOLID, stroke = INK, width = 1, dash = "" } = {},
) =>
  `<polygon points="${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;

/**
 * Bed legs: the foot-end left leg seen from the foot (its splay plane) with
 * the rail it hangs from, the blank laid flat with its parallel end cuts and
 * face taper, and the shop numbers for each leg part.
 * @param {import("./furniture-studio.js").Concept} d
 * @param {ReturnType<typeof buildPack>} pack
 */
function legsPage(d, pack) {
  const p = d.parameters;
  const l = bedLayout(p);
  const g = bedLegs(p).find((x) => x.label === "Foot left leg");
  const plan = pack.legs;
  const corner = plan[0];
  const letterOf = (key) => pack.parts.find((x) => x.key === key)?.letter ?? "";
  let body = "";

  // --- Elevation from the foot (inches, page y down).
  const H = toIn(g.height);
  const rail = toIn(p.rail);
  const railShow = Math.min(toIn(p.railHeight), 1.25);
  const v = partVertices({
    ...g,
    x: 0,
    y: 0,
    z: 0,
    w: 0,
    d: 0,
    h: g.height,
    frustum: { foot: g.foot, top: g.top },
  });
  const face = [0, 1, 5, 4].map((i) => [toIn(v[i][0]), toIn(v[i][2])]);
  const xs = [...face.map((q) => q[0]), 0, rail + 1];
  const minX = Math.min(...xs) - 0.4;
  const maxX = Math.max(...xs) + 0.4;
  const s = Math.min(70, 330 / (H + railShow), 360 / (maxX - minX));
  const ox = 90;
  const floorY = 470;
  const P = ([x, z]) => [ox + (x - minX) * s, floorY - z * s];
  body += text(
    ox - 40,
    110,
    "SPLAY — foot-end left leg, looking from the foot",
    { size: 11, weight: 700, fill: MUTED },
  );
  // floor and rail stub
  body += line(P([minX - 0.3, 0])[0], floorY, P([maxX, 0])[0], floorY, {
    stroke: MUTED,
    width: 1.2,
  });
  const [rx0, ry0] = P([0, H + railShow]);
  const [rx1, ry1] = P([rail, H]);
  body += rect(rx0, ry0, rx1 - rx0, ry1 - ry0, { fill: SOLID });
  body += text(rx1 + 6, (ry0 + ry1) / 2 + 4, "side rail", {
    size: 10,
    fill: MUTED,
  });
  body += line(rx0, ry1, rx0, floorY, {
    stroke: MUTED,
    width: 0.8,
    dash: "4 3",
  });
  body += text(rx0 + 4, floorY - 6, "frame face", { size: 9, fill: MUTED });
  body += polygon(face.map(P));
  // axis and the vertical through the top centre
  const top = P([toIn(g.top[0]), H]);
  const foot = P([toIn(g.foot[0]), 0]);
  body += line(top[0], top[1], foot[0], foot[1], {
    stroke: MUTED,
    width: 0.8,
    dash: "6 3 1 3",
  });
  if (g.splay) {
    body += line(top[0], top[1], top[0], floorY, {
      stroke: MUTED,
      width: 0.6,
      dash: "2 3",
    });
    const rr = Math.min(60, (floorY - top[1]) * 0.6);
    const a = (g.splay * Math.PI) / 180;
    const ex = top[0] - rr * Math.sin(a);
    const ey = top[1] + rr * Math.cos(a);
    body += `<path d="M ${f(top[0])} ${f(top[1] + rr)} A ${f(rr)} ${f(rr)} 0 0 1 ${f(ex)} ${f(ey)}" fill="none" stroke="${INK}" stroke-width="0.8"/>`;
    body += text(top[0] + 6, top[1] + rr + 2, `${g.splay}° splay`, {
      size: 11,
      weight: 700,
    });
  }
  // dimensions
  const [fl, fr] = [P(face[0]), P(face[1])];
  const [tl, tr] = [P(face[3]), P(face[2])];
  body += hDim(tl[0], tr[0], ry0 - 12, `top ${frac16(toIn(g.top[2]))}`);
  body += hDim(fl[0], fr[0], floorY + 22, `foot ${frac16(toIn(g.foot[2]))}`);
  body += vDim(
    P([maxX, 0])[0] + 20,
    tr[1],
    floorY,
    `${frac16(H)} floor to rail`,
  );
  const kick = -(toIn(g.foot[0]) - toIn(g.foot[2]) / 2);
  if (kick > 1 / 32)
    body += hDim(fl[0], rx0, floorY + 44, `${frac16(kick)} past the frame`);
  body += text(
    ox - 40,
    floorY + 72,
    "Horizontal widths: section across the axis ÷ cos(splay). Centre legs stand straight.",
    { size: 9.5, fill: MUTED },
  );

  // --- Blank laid flat, top end left (inches).
  const Lb = corner.blank;
  const T = corner.top;
  const s2 = Math.min(70, 400 / Lb, 200 / T);
  const bx = 560;
  const by = 210;
  const B = (x, y) => [bx + x * s2, by + y * s2];
  const t = Math.tan((corner.splay * Math.PI) / 180);
  const ft = corner.faceTaper;
  body += text(
    bx,
    110,
    `BLANK — ${letterOf(corner.key)} ${corner.name.toLowerCase()}, one face up, top end left`,
    { size: 11, weight: 700, fill: MUTED },
  );
  const [b0x, b0y] = B(0, 0);
  body += rect(b0x, b0y, Lb * s2, T * s2, {
    fill: "#fbf7f0",
    stroke: MUTED,
    dash: "4 3",
  });
  // finished face: top cut, tapered edges, foot cut
  body += polygon([
    B(0, 0),
    B(corner.axis + ft * t, ft),
    B(corner.axis + (T - ft) * t, T - ft),
    B(T * t, T),
  ]);
  body += line(...B(0, 0), ...B(T * t, T), { width: 1.4 });
  body += line(...B(corner.axis, 0), ...B(corner.axis + T * t, T), {
    stroke: MUTED,
    width: 0.8,
    dash: "3 2",
  });
  body += line(
    ...B((T * t) / 2, T / 2),
    ...B(corner.axis + (T * t) / 2, T / 2),
    { stroke: MUTED, width: 0.6, dash: "6 3 1 3" },
  );
  body += hDim(b0x, b0x + Lb * s2, b0y - 14, `blank ${frac16(Lb)}`);
  body += hDim(
    ...[B((T * t) / 2, 0)[0], B(corner.axis + (T * t) / 2, 0)[0]],
    b0y + T * s2 + 22,
    `${frac16(corner.axis)} along the centre line`,
  );
  body += vDim(b0x - 14, b0y, b0y + T * s2, `${frac16(T)}`);
  if (ft > 0)
    body += text(
      B(corner.axis, 0)[0] - 4,
      b0y + T * s2 + 44,
      `face taper ${frac16(ft)} each side → ${frac16(corner.foot)} at the foot`,
      { size: 10, anchor: "end" },
    );
  if (corner.splay)
    body += text(
      b0x,
      b0y + T * s2 + 66,
      `End cuts parallel, ${corner.splay}° off square, leaning the same way at both ends.`,
      { size: 10 },
    );

  // --- Table.
  let y = 560;
  const head = [
    "Part",
    "Qty",
    "Blank T × W × L",
    "Top → foot",
    "Each face",
    "Jig",
    "End cuts",
    "Foot run",
  ];
  const xsT = [24, 220, 270, 430, 545, 655, 720, 860];
  head.forEach((h, i) => {
    body += text(xsT[i], y, h, { size: 10, weight: 700 });
  });
  for (const x of plan) {
    y += 20;
    const cells = [
      `${letterOf(x.key)} ${x.name}`,
      `×${x.qty}`,
      `${frac16(x.top)} × ${frac16(x.top)} × ${frac16(x.blank)}`,
      `${frac16(x.top)} → ${frac16(x.foot)}`,
      x.faceTaper ? frac16(x.faceTaper) : "—",
      x.faceTaper ? `${x.taperAngle.toFixed(1)}°` : "—",
      x.splay ? `${x.splay}° off square, parallel` : "square",
      x.run > 1 / 32 ? `${frac16(x.run)} outboard` : "—",
    ];
    cells.forEach((c, i) => {
      body += text(xsT[i], y, c, { size: 11 });
    });
  }
  y += 30;
  for (const n of [
    `1. Mill each blank ${frac16(corner.top)} square and cut it to the blank length (square ends).`,
    `2. Mark the centre line, then the top and floor cut lines${corner.splay ? `, parallel and ${corner.splay}° off square,` : ""} ${frac16(corner.axis)} apart along it.`,
    ft > 0
      ? `3. Taper all four faces from nothing at the top line to ${frac16(ft)} at the floor line (taper jig ${corner.taperAngle.toFixed(1)}°), leaving ${frac16(corner.foot)} square at the foot.`
      : "3. No taper.",
    `4. Cut both ends on the lines. ${corner.splay ? "Left and right corner legs are the same part turned 180°; the top sits flat under the rail and the foot leans outboard." : ""}`,
    "Leg-to-rail fixing (hanger bolt into a corner block, or a leg plate) is not modelled; size it before cutting.",
  ]) {
    body += text(24, y, n, { size: 10.5 });
    y += 18;
  }
  return body;
}

/* ------------------------------ views page -------------------------------- */

const PROJECT = {
  front: ([x, , z]) => [x, -z],
  section: ([, y, z]) => [y, -z],
  iso: ([x, y, z]) => [x + y * 0.55, -z - y * 0.35],
};

const FACES = {
  front: [[0, 1, 5, 4]],
  section: [[0, 3, 7, 4]],
  iso: [
    [4, 5, 6, 7],
    [1, 2, 6, 5],
    [0, 1, 5, 4],
  ],
};

/** A box's 8 corners, or a splayed / tapered leg's (same order). */
const boxCorners = (b) => partVertices(b);

/**
 * Boxes drawn in a view, back to front, and the letters labelled there with
 * the model point each leader points at.
 */
function viewModel(kind, boxes, p, form) {
  if (form === "bed") return bedViewModel(kind, boxes);
  let shown = boxes;
  let order;
  if (kind === "front") order = (a, b) => b.y - a.y;
  else if (kind === "section") {
    // Cut through the middle of drawer 1, looking from the left: everything
    // wholly left of the plane is removed; parts across it show as cut faces
    // and are drawn last (nearest).
    const cut = boxes.find((b) => b.name.endsWith("drawer_1_front"));
    const plane = cut ? cut.x + cut.w / 2 : p.overhang + p.side + 1;
    shown = boxes.filter((b) => b.x + b.w > plane);
    order = (a, b) => Number(a.x < plane) - Number(b.x < plane) || b.x - a.x;
  } else order = (a, b) => b.y - a.y || a.x - b.x || a.z - b.z;
  shown = [...shown].sort(order);
  const anchors = [];
  const seen = new Set();
  const pick = (b) => {
    if (!b.letter || seen.has(b.letter)) return;
    seen.add(b.letter);
    // Spread anchors that would share a height (fronts, dividers and the
    // box parts) so their horizontal leader runs don't sit on top of each other.
    const zf = b.name.includes("divider")
      ? 0.2
      : b.name.includes("box_side")
        ? 0.85
        : 0.5;
    const yf = b.name.includes("box_side")
      ? 0.3
      : b.name.includes("box_bottom")
        ? 0.7
        : 0.5;
    const at =
      kind === "section"
        ? [b.x, b.y + b.d * yf, b.z + b.h * zf]
        : b.name.includes("top")
          ? [b.x + b.w * 0.3, b.y, b.z + b.h * 0.5]
          : [b.x + b.w * 0.5, b.y, b.z + b.h * zf];
    anchors.push({ letter: b.letter, at });
  };
  const has = (s) => (b) => b.name.includes(s);
  if (kind === "front")
    for (const b of shown.filter(
      (x) => x.material === "ply" && !x.name.includes("rear_apron_rail"),
    ))
      pick(b);
  else if (kind === "iso")
    for (const b of shown.filter(
      (x) =>
        x.material === "ply" &&
        !x.name.includes("rear_apron_rail") &&
        !x.name.includes("deck"),
    ))
      pick(b);
  else {
    // Section: top, deck, rear rail, right side (below the deck), a front,
    // and the nearest drawer box's side, end and bottom.
    for (const b of shown.filter(
      (x) => has("top")(x) || has("deck")(x) || has("rear_apron_rail")(x),
    ))
      pick(b);
    const right = shown.find(has("right_side"));
    if (right) {
      seen.add(right.letter);
      anchors.push({
        letter: right.letter,
        at: [
          right.x,
          right.y + right.d * 0.6,
          (p.height - p.top - p.apron) * 0.45,
        ],
      });
    }
    for (const b of shown.filter((x) => x.name.endsWith("drawer_1_front")))
      pick(b);
    // Box back (not front) so its leader goes right, clear of the front's.
    for (const b of shown.filter(
      (x) => x.name.includes("drawer_1_box") && !x.name.endsWith("box_front"),
    ))
      pick(b);
  }
  return { shown, anchors };
}

/**
 * Bed views: FRONT looks from the foot, SECTION cuts through the left
 * nightstand's drawer looking from the left, ISO as for the apron. Leaders
 * go to parts that are visible in that view.
 */
function bedViewModel(kind, boxes) {
  let shown = boxes;
  let order;
  if (kind === "front") order = (a, b) => b.y - a.y;
  else if (kind === "section") {
    const cut = boxes.find((b) => b.name.endsWith("drawer_1_front"));
    const plane = cut.x + cut.w / 2;
    shown = boxes.filter((b) => b.x + b.w > plane);
    order = (a, b) => Number(a.x < plane) - Number(b.x < plane) || b.x - a.x;
  } else order = (a, b) => b.y - a.y || a.x - b.x || a.z - b.z;
  shown = [...shown].sort(order);
  const anchors = [];
  const seen = new Set();
  // [name suffix, x / y / z fraction of the box]
  const picks = {
    front: [
      ["headboard_panel_1", 0.25, 0, 0.8],
      ["headboard_panel", 0.25, 0, 0.8],
      ["left_nightstand_top", 0.5, 0, 0.5],
      ["left_nightstand_side_left", 0.5, 0, 0.5],
      ["nightstand_drawer_1_front", 0.5, 0, 0.5],
      ["foot_rail", 0.3, 0, 0.5],
      ["foot_left_leg", 0.5, 0, 0.5],
    ],
    section: [
      ["french_cleat", 0, 0.5, 0.5],
      ["headboard_panel_1", 0, 0.5, 0.9],
      ["headboard_panel", 0, 0.5, 0.9],
      ["left_nightstand_top", 0, 0.3, 0.5],
      ["left_nightstand_back", 0, 0.5, 0.3],
      ["nightstand_drawer_1_front", 0, 0.5, 0.5],
      ["drawer_1_box_side_right", 0, 0.3, 0.85],
      ["drawer_1_box_bottom", 0, 0.7, 0.5],
      ["left_side_rail", 0, 0.5, 0.5],
      ["foot_left_leg", 0, 0.5, 0.5],
    ],
    iso: [
      ["headboard_panel_1", 0.3, 0, 0.8],
      ["headboard_panel", 0.3, 0, 0.8],
      ["left_nightstand_top", 0.5, 0, 0.5],
      ["nightstand_drawer_1_front", 0.5, 0, 0.5],
      ["left_deck_panel", 0.5, 0.05, 1],
      ["foot_rail", 0.5, 0, 0.5],
      ["foot_left_leg", 0.5, 0, 0.5],
    ],
  }[kind];
  for (const [suffix, fx, fy, fz] of picks) {
    const b = shown.find((x) => x.name.endsWith(suffix));
    if (!b || !b.letter || seen.has(b.letter)) continue;
    seen.add(b.letter);
    anchors.push({
      letter: b.letter,
      at: [b.x + b.w * fx, b.y + b.d * fy, b.z + b.h * fz],
    });
  }
  return { shown, anchors };
}

/**
 * Non-crossing leaders. Anchors left of the view's centre are labelled on the
 * left, the rest on the right. Each leader runs horizontally from its anchor
 * to a gutter just outside the view, then straight to its label; anchors and
 * labels are both strictly ordered top to bottom on each side, so no two
 * leaders can cross.
 * @param {{letter:string; x:number; y:number}[]} anchors page coordinates
 * @param {{x0:number; x1:number; y0:number; y1:number}} box view bounds
 */
export function layoutLeaders(
  anchors,
  box,
  { gutter = 10, reach = 34, spacing = 18 } = {},
) {
  const used = new Set();
  const pts = anchors.map((a) => {
    let y = a.y;
    while (used.has(Math.round(y * 4))) y += 0.75;
    used.add(Math.round(y * 4));
    return { ...a, y };
  });
  const mid = (box.x0 + box.x1) / 2;
  const out = [];
  for (const side of ["left", "right"]) {
    const group = pts
      .filter((a) => (side === "left" ? a.x < mid : a.x >= mid))
      .sort((a, b) => a.y - b.y);
    if (!group.length) continue;
    const ly = [];
    for (const a of group)
      ly.push(Math.max(a.y, ly.length ? ly.at(-1) + spacing : box.y0));
    // Pull up when the stack runs past the bottom, keeping the spacing.
    const over = ly.at(-1) - box.y1;
    if (over > 0) for (let i = 0; i < ly.length; i++) ly[i] -= over;
    for (let i = 1; i < ly.length; i++)
      ly[i] = Math.max(ly[i], ly[i - 1] + spacing);
    const gx = side === "left" ? box.x0 - gutter : box.x1 + gutter;
    const lx = side === "left" ? box.x0 - reach : box.x1 + reach;
    group.forEach((a, i) =>
      out.push({
        letter: a.letter,
        side,
        points: [
          [a.x, a.y],
          [gx, a.y],
          [lx, ly[i]],
        ],
        label: [lx + (side === "left" ? -4 : 4), ly[i]],
      }),
    );
  }
  return out;
}

/** The three views, laid out at one shared scale, with their leaders. */
export function viewsLayout(d, boxes) {
  const p = d.parameters;
  const form = formOf(d);
  const kinds = ["front", "section", "iso"];
  const models = Object.fromEntries(
    kinds.map((k) => [k, viewModel(k, boxes, p, form)]),
  );
  const bounds = Object.fromEntries(
    kinds.map((k) => {
      const pts = models[k].shown.flatMap((b) => boxCorners(b).map(PROJECT[k]));
      const xs = pts.map((q) => q[0]);
      const ys = pts.map((q) => q[1]);
      return [
        k,
        {
          minX: Math.min(...xs),
          maxX: Math.max(...xs),
          minY: Math.min(...ys),
          maxY: Math.max(...ys),
        },
      ];
    }),
  );
  // Cells: front and section on the top row, iso below. 80 units each side for labels.
  const cells = {
    front: { x: 110, y: 120, w: 470, h: 250 },
    section: { x: 720, y: 120, w: 220, h: 250 },
    iso: { x: 230, y: 445, w: 560, h: 255 },
  };
  const scale = Math.min(
    ...kinds.map((k) => {
      const b = bounds[k];
      return Math.min(
        cells[k].w / (b.maxX - b.minX),
        cells[k].h / (b.maxY - b.minY),
      );
    }),
  );
  return kinds.map((k) => {
    const b = bounds[k];
    const c = cells[k];
    const w = (b.maxX - b.minX) * scale;
    const h = (b.maxY - b.minY) * scale;
    const ox = c.x + (c.w - w) / 2;
    const oy = c.y + (c.h - h) / 2;
    const toPage = (pt) => {
      const [u, v] = PROJECT[k](pt);
      return [ox + (u - b.minX) * scale, oy + (v - b.minY) * scale];
    };
    const viewBox = { x0: ox, x1: ox + w, y0: oy, y1: oy + h };
    const leaders = layoutLeaders(
      models[k].anchors.map((a) => {
        const [x, y] = toPage(a.at);
        return { letter: a.letter, x, y };
      }),
      viewBox,
    );
    return { kind: k, shown: models[k].shown, toPage, viewBox, leaders, scale };
  });
}

function viewsPage(d, boxes) {
  const views = viewsLayout(d, boxes);
  const bed = formOf(d) === "bed";
  const titles = {
    front: bed ? "FRONT, FROM THE FOOT" : "FRONT",
    section: bed
      ? "SECTION THROUGH THE LEFT NIGHTSTAND, FROM LEFT"
      : "SECTION THROUGH DRAWER 1, FROM LEFT",
    iso: "ISOMETRIC",
  };
  let body = "";
  for (const v of views) {
    for (const b of v.shown) {
      const c = boxCorners(b).map(v.toPage);
      for (const [i, face] of FACES[v.kind].entries())
        body += `<polygon points="${face.map((j) => `${f(c[j][0])},${f(c[j][1])}`).join(" ")}" fill="${FILL[b.material]}" stroke="#5e4c3a" stroke-width="0.8"${v.kind === "iso" && i === 1 ? ' opacity="0.85"' : ""}/>`;
    }
    for (const l of v.leaders) {
      body += `<polyline points="${l.points.map((q) => `${f(q[0])},${f(q[1])}`).join(" ")}" fill="none" stroke="#b5402a" stroke-width="0.9"/>`;
      body += `<circle cx="${f(l.points[0][0])}" cy="${f(l.points[0][1])}" r="2.2" fill="#b5402a"/>`;
      body += text(l.label[0], l.label[1] + 5, l.letter, {
        size: 14,
        weight: 700,
        anchor: l.side === "left" ? "end" : "start",
      });
    }
    body += text(
      (v.viewBox.x0 + v.viewBox.x1) / 2,
      v.viewBox.y1 + 26,
      titles[v.kind],
      { size: 11, weight: 700, anchor: "middle", fill: MUTED },
    );
  }
  // Overall dimensions from the assembly itself (for the apron that is
  // exactly width × depth × height).
  const { min, max, size } = assemblyBounds(boxes);
  const front = views[0];
  const [fx0] = front.toPage([min[0], 0, min[2]]);
  const [fx1, fy1] = front.toPage([max[0], 0, min[2]]);
  body += hDim(fx0, fx1, fy1 + 42, `${frac16(size[0] / MM_PER_IN)} in`);
  const [, ty] = front.toPage([min[0], 0, max[2]]);
  body += vDim(fx0 - 58, ty, fy1, `${frac16(size[2] / MM_PER_IN)} in`);
  const sec = views[1];
  const [sx0, sy0] = sec.toPage([0, min[1], min[2]]);
  const [sx1] = sec.toPage([0, max[1], min[2]]);
  body += hDim(sx0, sx1, sy0 + 42, `${frac16(size[1] / MM_PER_IN)} in`);
  body += text(
    24,
    92,
    `All three views at one scale: 1 in on paper = ${frac16(100 / front.scale / MM_PER_IN)} in (about 1:${Math.round(100 / front.scale / MM_PER_IN)} printed at 100%). Letters match the cut list.`,
    { size: 10, fill: MUTED },
  );
  return body;
}

/* --------------------------- drawer box strips ----------------------------- */

function boxStripsPage(pack) {
  const S = BUILD_PACK_SPEC;
  const fit = pack.fit;
  const letter = (key) => pack.parts.find((x) => x.key === key)?.letter || "";
  // Per-drawer parts, or one shared part for identical drawers (the bed).
  const per = (key, n) => letter(`${key}-${n}`) || letter(key);
  const rows = fit.drawers.map((b) => {
    const n = b.index + 1;
    return [
      {
        letter: letter("box-side"),
        title: "side ×2",
        L: fit.slide,
        W: fit.boxHeight,
        groove: true,
      },
      {
        letter: per("box-end", n),
        title: "front / back ×2",
        L: b.innerWidth,
        W: fit.boxHeight,
        groove: true,
      },
      {
        letter: per("box-bottom", n),
        title: "bottom ×1 (luan)",
        L: b.bottom.width,
        W: b.bottom.depth,
        groove: false,
        luan: true,
      },
    ];
  });
  const gap = 0.9; // inches between parts in a strip
  const rowWidth = (r) => r.reduce((s, x) => s + x.L, 0) + gap * (r.length - 1);
  const rowHeight = (r) => Math.max(...r.map((x) => x.W));
  const availW = PAGE.width - 120;
  const availH = PAGE.height - 96 - 70 - rows.length * 58;
  const scale = Math.min(
    availW / Math.max(...rows.map(rowWidth)),
    availH / rows.reduce((s, r) => s + rowHeight(r), 0),
    30,
  );
  let y = 100;
  let body = "";
  for (const [i, r] of rows.entries()) {
    const b = fit.drawers[i];
    body += text(
      24,
      y + 12,
      `${b.label}: box ${frac16(b.boxWidth)} W × ${b.boxDepth} D × ${frac16(b.boxHeight)} H  (opening ${frac16(b.openingWidth)} × ${frac16(b.openingHeight)})`,
      { size: 12, weight: 700 },
    );
    y += 30;
    let x = 60;
    for (const part of r) {
      const w = part.L * scale;
      const h = part.W * scale;
      body += rect(x, y, w, h, { fill: part.luan ? LUAN : SOLID, width: 1 });
      if (part.groove) {
        const gy = y + h - fit.grooveUp * scale;
        const gy2 = gy - S.bottomThickness * scale;
        body += line(x, gy, x + w, gy, {
          stroke: MUTED,
          width: 0.7,
          dash: "4 3",
        });
        body += line(x, gy2, x + w, gy2, {
          stroke: MUTED,
          width: 0.7,
          dash: "4 3",
        });
      }
      body += text(x + 6, y + Math.min(h - 4, 18), part.letter, {
        size: Math.min(18, Math.max(11, h * 0.5)),
        weight: 700,
      });
      body += hDim(
        x,
        x + w,
        y + h + 14,
        `${part.letter} ${part.title}: ${frac16(part.L)} × ${frac16(part.W)}`,
        { size: 9.5 },
      );
      x += w + gap * scale;
    }
    y += rowHeight(r) * scale + 28;
  }
  body += text(
    24,
    PAGE.height - 48,
    `Dashed lines: ${frac16(S.grooveDepth)} in deep groove for the ${frac16(S.bottomThickness)} in luan bottom, ${frac16(fit.grooveUp)} in up from the bottom edge. Bottoms are ${frac16(S.bottomClearance)} in under the groove-to-groove size. Box width = opening − ${under(fit) ? frac16(2 * fit.clearance) : 2 * S.slideClearance} in.`,
    { size: 10, fill: MUTED },
  );
  return body;
}

/* ------------------------------ slide fit page ----------------------------- */

function slideFitPage(pack) {
  const fit = pack.fit;
  const fr = fit.frame;
  const S = BUILD_PACK_SPEC;
  const b = fit.drawers.at(-1);
  // Shared scale for the across-the-drawer and front-to-back sections.
  const leftW = b.openingWidth + 2 * fr.side;
  const rightW = fit.sideDepth;
  const scale = Math.min(
    520 / leftW,
    380 / rightW,
    300 / (fit.openingHeight + 2),
  );
  let body = "";
  // --- Section A: across the lead drawer opening (looking from the front).
  const ox = 60;
  const deckY = 330;
  const X = (inches) => ox + (inches - (b.openingX - fr.side)) * scale;
  const Y = (inches) => deckY - inches * scale;
  const railT = fr.side;
  const floorT = fr.bottom;
  const oH = fit.openingHeight;
  const topT = fr.top;
  // Deck, top, and the divider/side either side of the opening.
  body += rect(
    X(b.openingX - railT),
    Y(0),
    (b.openingWidth + 2 * railT) * scale,
    floorT * scale,
    { fill: PLY },
  );
  body += rect(
    X(b.openingX - railT),
    Y(oH + topT),
    (b.openingWidth + 2 * railT) * scale,
    topT * scale,
    { fill: PLY },
  );
  body += rect(X(b.openingX - railT), Y(oH), railT * scale, oH * scale, {
    fill: PLY,
  });
  body += rect(
    X(b.openingX + b.openingWidth),
    Y(oH),
    railT * scale,
    oH * scale,
    { fill: PLY },
  );
  const lift = fit.lift;
  const gapW = fit.clearance;
  const bx = b.openingX + gapW;
  // Box sides, bottom, slides.
  body += rect(
    X(bx),
    Y(lift + fit.boxHeight),
    S.boxSide * scale,
    fit.boxHeight * scale,
    { fill: SOLID },
  );
  body += rect(
    X(bx + b.boxWidth - S.boxSide),
    Y(lift + fit.boxHeight),
    S.boxSide * scale,
    fit.boxHeight * scale,
    { fill: SOLID },
  );
  body += rect(
    X(bx + S.boxSide - S.grooveDepth),
    Y(lift + fit.grooveUp + S.bottomThickness),
    (b.innerWidth + 2 * S.grooveDepth) * scale,
    S.bottomThickness * scale,
    { fill: LUAN },
  );
  // Runners: beside the box (side-mount) or under its sides, on the opening's
  // floor (undermount).
  const slideH = under(fit) ? lift : Math.min(1.75, fit.boxHeight * 0.6);
  const sy = under(fit) ? lift : lift + fit.boxHeight / 2 + slideH / 2;
  const slideW = under(fit) ? gapW + S.boxSide : gapW;
  body += rect(X(b.openingX), Y(sy), slideW * scale, slideH * scale, {
    fill: SLIDE,
  });
  body += rect(
    X(b.openingX + b.openingWidth - slideW),
    Y(sy),
    slideW * scale,
    slideH * scale,
    { fill: SLIDE },
  );
  // Where the side-clearance dimensions sit: above the runner, or above the
  // box for an undermount.
  const gapDimY = under(fit) ? lift + fit.boxHeight : sy;
  body += hDim(
    X(b.openingX),
    X(b.openingX + b.openingWidth),
    Y(oH + topT) - 18,
    `opening ${frac16(b.openingWidth)}`,
  );
  body += hDim(
    X(bx),
    X(bx + b.boxWidth),
    Y(0) + floorT * scale + 22,
    `box ${frac16(b.boxWidth)}`,
  );
  body += hDim(X(b.openingX), X(bx), Y(gapDimY) - 12, frac16(gapW), {
    size: 9,
  });
  body += hDim(
    X(bx + b.boxWidth),
    X(b.openingX + b.openingWidth),
    Y(gapDimY) - 12,
    frac16(gapW),
    { size: 9 },
  );
  body += vDim(
    X(b.openingX - railT) - 16,
    Y(oH),
    Y(0),
    `opening ${frac16(oH)}`,
  );
  body += vDim(
    X(b.openingX + b.openingWidth + railT) + 22,
    Y(lift + fit.boxHeight),
    Y(lift),
    `box ${frac16(fit.boxHeight)}`,
  );
  body += text(
    ox,
    Y(0) + floorT * scale + 56,
    `SECTION A — across ${b.label.charAt(0).toLowerCase()}${b.label.slice(1)}, looking from the front`,
    { size: 11, weight: 700, fill: MUTED },
  );

  // --- Section B: front to back through the drawer (looking from the left).
  const bxo = 640;
  const BX = (inches) => bxo + inches * scale;
  const frontT = fit.front;
  body += rect(BX(0), Y(0), fit.sideDepth * scale, floorT * scale, {
    fill: PLY,
  });
  body += rect(
    BX(-fr.topOverhang),
    Y(oH + topT),
    (fit.sideDepth + fr.topOverhang) * scale,
    topT * scale,
    { fill: PLY },
  );
  body += rect(
    BX(0),
    Y(oH - fr.gap),
    frontT * scale,
    (oH - 2 * fr.gap) * scale,
    { fill: PLY },
  );
  body += rect(
    BX(fit.sideDepth - fit.rearRail),
    Y(oH),
    fit.rearRail * scale,
    oH * scale,
    { fill: PLY },
  );
  body += rect(
    BX(frontT),
    Y(lift + fit.boxHeight),
    fit.slide * scale,
    fit.boxHeight * scale,
    { fill: SOLID },
  );
  const runnerL =
    under(fit) && fit.runner ? fit.runner.runner / MM_PER_IN : fit.slide;
  body += rect(BX(frontT), Y(sy), runnerL * scale, slideH * scale, {
    fill: SLIDE,
    stroke: "#5f6368",
  });
  body += hDim(
    BX(0),
    BX(fit.sideDepth),
    Y(oH + topT) - 18,
    `side depth ${frac16(fit.sideDepth)}`,
  );
  body += hDim(
    BX(frontT),
    BX(frontT + fit.slide),
    Y(0) + floorT * scale + 22,
    under(fit)
      ? `${fit.slide} in drawer box`
      : `${fit.slide} in slide = box depth`,
  );
  body += hDim(
    BX(frontT + fit.slide),
    BX(fit.sideDepth - fit.rearRail),
    Y(gapDimY) - 12,
    under(fit)
      ? `${frac16(fit.insideDepth - fit.slide)} behind`
      : `spare ${frac16(fit.spareDepth)}`,
    { size: 9 },
  );
  body += hDim(
    BX(0),
    BX(frontT),
    Y(0) + floorT * scale + 44,
    `front ${frac16(frontT)}`,
    { size: 9 },
  );
  body += hDim(
    BX(fit.sideDepth - fit.rearRail),
    BX(fit.sideDepth),
    Y(0) + floorT * scale + 44,
    `${fr.rear} ${frac16(fit.rearRail)}`,
    { size: 9 },
  );
  body += text(
    bxo,
    Y(0) + floorT * scale + 74,
    "SECTION B — front to back, looking from the left",
    { size: 11, weight: 700, fill: MUTED },
  );

  // --- Table of every drawer.
  let y = 520;
  const head = [
    "Drawer",
    "Opening W × H",
    "Box W × D × H",
    "Clearance",
    "Slide",
    "Spare depth",
  ];
  const xs = [24, 190, 360, 550, 665, 780];
  head.forEach((h, i) => {
    body += text(xs[i], y, h, { size: 10, weight: 700 });
  });
  for (const dr of fit.drawers) {
    y += 20;
    const cells = [
      dr.label.replace(/^Drawer /, ""),
      `${frac16(dr.openingWidth)} × ${frac16(dr.openingHeight)}`,
      `${frac16(dr.boxWidth)} × ${dr.boxDepth} × ${frac16(dr.boxHeight)}`,
      `${frac16(dr.clearanceEachSide)} each side`,
      `${fit.slide} in ${fit.kind}`,
      frac16(fit.spareDepth),
    ];
    cells.forEach((c, i) => {
      body += text(xs[i], y, c, { size: 11 });
    });
  }
  y += 34;
  const U = UNDERMOUNT;
  const insideLine = `Inside depth = side depth ${frac16(fit.sideDepth)} − front ${frac16(frontT)} − rear ${fr.rear} ${frac16(fit.rearRail)} = ${in3(fit.insideDepth)} (${frac16(fit.insideDepth)})`;
  const notes =
    under(fit) && fit.runner
      ? [
          `${insideLine}.`,
          `Longest ${U.name} drawer that fits: ${fit.slide} in (${fit.runner.drawer} mm). It needs ${fit.runner.minDepth} mm (${frac16(fit.runner.minDepth / MM_PER_IN)}) inside, leaving ${inMm(fit.spareDepth)} spare.`,
          `Inside drawer width = opening − ${U.insideDeduction} mm (${frac16(U.insideDeduction / MM_PER_IN)}): with ${frac16(S.boxSide)} in sides the box is opening − ${frac16(2 * fit.clearance)} in. Measure the actual side stock; sides ${U.maxSide} mm (${frac16(U.maxSide / MM_PER_IN)}) at most.`,
          `Box height = opening − ${U.bottomClearance + U.topClearance} mm at most (${U.bottomClearance} mm under, ${U.topClearance} mm over), rounded down to ${frac16(S.boxHeightStep)} in; the box sits ${frac16(lift)} in above the ${fr.floor}, its bottom recessed ${frac16(fit.grooveUp)} in.`,
          `Drawer back: notch ${frac16(U.rearNotch.width / MM_PER_IN)} wide × ${frac16(U.rearNotch.height / MM_PER_IN)} high at each side and bore the hook holes; fit the locking devices under the front corners. Confirm every number against the maker's drawing before cutting boxes.`,
        ]
      : [
          `${insideLine}; longest standard slide that fits: ${fit.slide} in (${S.slideLengths.join(" / ")}).`,
          `Side-mount slides need ${frac16(S.slideClearance)} in each side: box width = opening − ${2 * S.slideClearance} in. Confirm against the slide maker's drawing before cutting boxes.`,
          `Box height = opening − ~${frac16(S.boxHeightAllowance)}, rounded down to ${frac16(S.boxHeightStep)} in; the box sits ${frac16(lift)} in above the ${fr.floor}.`,
        ];
  for (const n of notes) {
    body += text(24, y, n, { size: 10.5 });
    y += 18;
  }
  return body;
}

/* --------------------------------- export ---------------------------------- */

/**
 * Every page of the printable build pack as standalone SVG strings.
 * @param {import("./furniture-studio.js").Concept} d
 */
export function buildPackPages(d) {
  const pack = buildPack(d);
  const boxes = buildAssembly(d);
  /** @type {{title: string; build: () => string}[]} */
  const builders = [
    {
      title: "Concept summary and cut list",
      build: () => summaryPage(d, pack),
    },
    ...pack.sheetGroups.flatMap((g) =>
      g.sheets.map((sheet) => ({
        title: `Sheet layout — ${sheet.label} (${g.spec.width} × ${g.spec.length} in), top-down, origin bottom-left`,
        build: () => sheetPage(sheet, g.spec, pack.parts),
      })),
    ),
    {
      title: "Views — front, section and isometric at one scale",
      build: () => viewsPage(d, boxes),
    },
    ...(pack.legs.length
      ? [
          {
            title: "Legs — taper and splay",
            build: () => legsPage(d, pack),
          },
        ]
      : []),
    {
      title: "Drawer boxes — parts laid out per drawer",
      build: () => boxStripsPage(pack),
    },
    { title: "Drawer and slide fit", build: () => slideFitPage(pack) },
  ];
  return builders.map(({ title, build }, i) => ({
    title,
    svg: page(title, i + 1, builders.length, d.name, build()),
  }));
}

/**
 * Standalone printable HTML (Letter landscape, one page per sheet).
 * @param {import("./furniture-studio.js").Concept} d
 * @param {{revision?: number}} [meta]
 */
export function toBuildPackHtml(d, meta = {}) {
  const pages = buildPackPages(d);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(d.name)}${meta.revision ? ` r${meta.revision}` : ""} — build pack</title>
<style>
@page { size: letter landscape; margin: 0.25in; }
html, body { margin: 0; background: #ece7df; }
.bp-page { width: 10.5in; height: 8in; margin: 0.25in auto; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.15); break-after: page; page-break-after: always; overflow: hidden; }
.bp-page:last-child { break-after: auto; page-break-after: auto; }
.bp-page svg { display: block; width: 100%; height: 100%; }
@media print { html, body { background: #fff; } .bp-page { margin: 0; box-shadow: none; } }
</style>
</head>
<body>
${pages.map((pg) => `<section class="bp-page">${pg.svg}</section>`).join("\n")}
</body>
</html>
`;
}
