import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  assemblyBounds,
  buildAssembly,
  buildPack,
  buildPackUnavailable,
  cncDxfFiles,
  cutListRows,
  DXF_LAYERS,
  drawerFit,
  frac16,
  nestSheets,
  parseDxf,
  parseLength,
  readGlbJson,
  toAssemblyJson,
  toCutListCsv,
  toGlb,
  trayFit,
} from "../app/utils/furniture-build-pack.js";
import {
  buildPackPages,
  layoutLeaders,
  toBuildPackHtml,
  viewsLayout,
} from "../app/utils/furniture-build-pack-sheets.js";
import {
  APRON_SEED,
  applyConceptPatch,
  BED_SEED,
  SEED_CONCEPT,
} from "../app/utils/furniture-studio.js";

/**
 * Synthetic reference concept (no customer data): 42 × 17 in, 3/4 in ply top,
 * sides and rails, 760 mm high, 120 mm apron, 2 drawers, lead share 60.
 */
const REF = applyConceptPatch(APRON_SEED, {
  name: "Reference 42 in vanity",
  parameters: {
    width: 1066.8,
    depth: 431.8,
    height: 760,
    top: 19.05,
    side: 19.05,
    rail: 19.05,
    overhang: 15,
    apron: 120,
    drawers: 2,
    leadShare: 60,
    gap: 3,
    slideAllowance: 25.4,
  },
});

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const row = (rows, letter) => rows.find((r) => r.letter === letter);
const size = (r) => `${r.lengthFrac} × ${r.widthFrac}`;

test("parseLength reads shop lengths as mm", () => {
  for (const [text, mm] of [
    ["60", 1524],
    ["2.1875", 55.5625],
    ["2 3/16", 55.5625],
    ["2-3/16", 55.5625],
    ["2 3/16 in", 55.5625],
    ['60"', 1524],
    ["3/4", 19.05],
    [".5", 12.7],
    ["1524 mm", 1524],
    ["55mm", 55],
  ])
    assert.equal(parseLength(text), mm, text);
  for (const text of ["", "abc", "2 5/4", "1/0", "-3", "2 3/16 ft"])
    assert.equal(parseLength(text), null, text);
});

test("frac16 rounds to the nearest 1/16 and reduces", () => {
  assert.equal(frac16(15.428), "15 7/16");
  assert.equal(frac16(3), "3");
  assert.equal(frac16(0.5), "1/2");
  assert.equal(frac16(0.909), "15/16");
  assert.equal(frac16(29.171), "29 3/16");
  assert.equal(frac16(13.99), "14");
  assert.equal(frac16(0.75), "3/4");
});

test("reference drawer boxes and slide fit", () => {
  assert.deepEqual(buildPackUnavailable(REF), []);
  const fit = drawerFit(REF);
  assert.deepEqual(
    fit.drawers.map((b) => [frac16(b.openingWidth), frac16(b.boxWidth)]),
    [
      ["15 7/16", "14 7/16"],
      ["23 1/8", "22 1/8"],
    ],
  );
  for (const b of fit.drawers) {
    assert.ok(near(b.openingWidth - b.boxWidth, 1), "box = opening − 1");
    assert.equal(b.boxDepth, 14);
    assert.equal(b.boxHeight, 3);
  }
  assert.equal(fit.slide, 14);
  assert.equal(frac16(fit.spareDepth), "15/16");
  assert.ok(near(fit.insideDepth, (431.8 - 15 - 2 * 19.05) / 25.4));
  assert.equal(fit.issues.length, 0);
});

test("reference cut list: carcass A–H then drawer parts J–N", () => {
  const rows = cutListRows(buildPack(REF));
  assert.deepEqual(
    rows.map((r) => r.letter).join(""),
    "ABCDEFGHJKLMN",
    "I is skipped",
  );
  const expected = {
    A: ["42 × 17", 1],
    B: ["39 5/16 × 16 7/16", 1],
    C: ["29 3/16 × 16 7/16", 1],
    D: ["29 3/16 × 16 7/16", 1],
    E: ["39 5/16 × 4", 1],
    F: ["15 3/16 × 3 3/4", 1],
    G: ["22 7/8 × 3 3/4", 1],
    H: ["15 11/16 × 4", 1],
    J: ["14 × 3", 4],
    K: ["13 7/16 × 3", 2],
    L: ["21 1/8 × 3", 2],
    M: ["13 7/8 × 13 7/16", 1],
    N: ["21 9/16 × 13 7/16", 1],
  };
  for (const [letter, [dims, qty]] of Object.entries(expected)) {
    const r = row(rows, letter);
    assert.equal(size(r), dims, letter);
    assert.equal(r.qty, qty, `${letter} qty`);
  }
  for (const letter of "ABCDEFGH") {
    assert.equal(row(rows, letter).material, "3/4 in plywood");
    assert.equal(row(rows, letter).sheet, "3/4 ply #1");
  }
  for (const letter of "JKL") {
    assert.equal(row(rows, letter).material, "1/2 in solid wood");
    assert.equal(row(rows, letter).sheet, "Solid stock");
  }
  for (const letter of "MN") {
    assert.equal(row(rows, letter).material, "1/4 in luan");
    assert.equal(row(rows, letter).sheet, "1/4 luan #1");
  }
  const a = row(rows, "A");
  assert.equal(a.lengthIn, 42);
  assert.equal(a.lengthMm, 1066.8);
  assert.equal(a.thicknessFrac, "3/4");
  assert.equal(row(rows, "C").grain, "Vertical");
  assert.equal(row(rows, "M").lengthIn, 13.865);
});

const overlaps = (a, b) =>
  a.x < b.x + b.length - 1e-9 &&
  b.x < a.x + a.length - 1e-9 &&
  a.y < b.y + b.width - 1e-9 &&
  b.y < a.y + a.width - 1e-9;

function assertNestSound(sheet, spec) {
  for (const pl of sheet.placements) {
    assert.ok(pl.x >= spec.margin - 1e-9 && pl.y >= spec.margin - 1e-9);
    assert.ok(pl.x + pl.length <= spec.length - spec.margin + 1e-9, pl.letter);
    assert.ok(pl.y + pl.width <= spec.width - spec.margin + 1e-9, pl.letter);
  }
  const ps = sheet.placements;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      // Grow one part by the kerf: neighbours must still not touch.
      const grown = {
        x: ps[i].x - spec.kerf + 1e-6,
        y: ps[i].y - spec.kerf + 1e-6,
        length: ps[i].length + 2 * spec.kerf - 2e-6,
        width: ps[i].width + 2 * spec.kerf - 2e-6,
      };
      assert.ok(
        !overlaps(grown, ps[j]),
        `${ps[i].letter} and ${ps[j].letter} closer than the kerf`,
      );
    }
}

test("reference ply nest: A–H on one sheet, crosscuts at 42 and 29 3/16", () => {
  const pack = buildPack(REF);
  const ply = pack.sheetGroups.find((g) => g.stockKey === "ply-3/4");
  assert.equal(ply.sheets.length, 1);
  const sheet = ply.sheets[0];
  assert.deepEqual(sheet.placements.map((p) => p.letter).sort(), [
    ..."ABCDEFGH",
  ]);
  assert.deepEqual(
    sheet.strips.map((s) => frac16(s.length)),
    ["42", "29 3/16"],
  );
  assertNestSound(sheet, ply.spec);
  assert.deepEqual(ply.spec, {
    length: 96,
    width: 48,
    margin: 0.5,
    kerf: 0.375,
  });
  // With the 1/2 in margin and 3/8 in kerf the offcuts are:
  assert.deepEqual(
    sheet.offcuts.map((o) => `${frac16(o.length)} × ${frac16(o.width)}`),
    ["23 9/16 × 48", "29 3/16 × 13 15/16"],
  );
  assert.match(sheet.cuts[1], /Crosscut 1 \(full width\): 42 in/);
  assert.match(sheet.cuts[2], /Crosscut 2 \(full width\): 29 3\/16 in/);

  // The hand-run pack (no margin, 1/8 in bit, sizes rounded to 1/16 first)
  // reported offcuts of 24 9/16 × 48 and 29 3/16 × 14 7/8: same settings
  // here land within 1/16.
  const hand = nestSheets(
    pack.parts.filter((p) => p.stock === "ply"),
    { length: 96, width: 48, margin: 0, kerf: 0.125 },
  ).sheets[0];
  const [end, strip2] = [
    hand.offcuts.find((o) => o.where === "End of sheet"),
    hand.offcuts.find((o) => o.where === "Strip 2"),
  ];
  assert.equal(frac16(end.length), "24 9/16");
  assert.equal(end.width, 48);
  assert.equal(frac16(strip2.length), "29 3/16");
  assert.ok(Math.abs(strip2.width - (14 + 7 / 8)) <= 1 / 16, strip2.width);
});

test("luan bottoms nest on their own 24 × 48 piece", () => {
  const pack = buildPack(REF);
  const luan = pack.sheetGroups.find((g) => g.stockKey === "luan");
  assert.equal(luan.spec.length, 48);
  assert.equal(luan.spec.width, 24);
  assert.equal(luan.sheets.length, 1);
  assert.deepEqual(luan.sheets[0].placements.map((p) => p.letter).sort(), [
    "M",
    "N",
  ]);
  assertNestSound(luan.sheets[0], luan.spec);
  assert.deepEqual(
    pack.sheets.map((s) => s.label),
    ["3/4 ply #1", "1/4 luan #1"],
  );
});

test("nester opens more sheets when parts don't fit one", () => {
  const items = [
    { letter: "A", name: "Big", qty: 3, length: 60, width: 30 },
    { letter: "B", name: "Small", qty: 4, length: 20, width: 10 },
  ];
  const spec = { length: 96, width: 48, margin: 0.5, kerf: 0.375 };
  const nest = nestSheets(items, spec);
  assert.equal(nest.sheets.length, 3);
  for (const s of nest.sheets) assertNestSound(s, spec);
  assert.equal(
    nest.sheets.reduce((n, s) => n + s.placements.length, 0),
    7,
  );
  const oversize = nestSheets(
    [{ letter: "X", name: "Huge", qty: 1, length: 100, width: 10 }],
    spec,
  );
  assert.equal(oversize.oversize.length, 1);
  assert.equal(oversize.sheets.length, 0);
});

test("cut list CSV has a row per letter with inches and mm", () => {
  const csv = toCutListCsv(REF).split("\n");
  assert.equal(csv.length, 14);
  assert.match(csv[0], /^"Letter","Part","Qty","Length in","Length \(1\/16\)"/);
  assert.equal(
    csv[1],
    '"A","Top","1","42","42","17","17","3/4","1066.8","431.8","19.1","3/4 in plywood","Along width","3/4 ply #1"',
  );
});

test("CNC DXF round-trips: R12, inches, net rectangles per layer", () => {
  const pack = buildPack(REF);
  const files = cncDxfFiles(REF);
  assert.deepEqual(
    files.map((f) => f.name),
    ["ply-3-4-sheet-1.dxf", "luan-sheet-1.dxf"],
  );
  for (const [i, file] of files.entries()) {
    const sheet = pack.sheets[i];
    const spec = pack.sheetGroups[i].spec;
    const dxf = parseDxf(file.text);
    assert.equal(dxf.header.$ACADVER, "AC1009");
    assert.equal(dxf.header.$INSUNITS, "1");
    const outline = dxf.polylines.filter((p) => p.layer === DXF_LAYERS.sheet);
    assert.equal(outline.length, 1);
    assert.deepEqual(outline[0].bounds, {
      x: 0,
      y: 0,
      length: spec.length,
      width: spec.width,
    });
    const cuts = dxf.polylines.filter((p) => p.layer === DXF_LAYERS.cut);
    assert.equal(cuts.length, sheet.placements.length);
    for (const pl of sheet.placements) {
      const match = cuts.find(
        (c) =>
          near(c.bounds.x, pl.x, 1e-3) &&
          near(c.bounds.y, pl.y, 1e-3) &&
          near(c.bounds.length, pl.length, 1e-3) &&
          near(c.bounds.width, pl.width, 1e-3),
      );
      assert.ok(match, `net rectangle for ${pl.letter}`);
      assert.ok(match.closed);
      assert.equal(match.points.length, 4);
    }
    const labels = dxf.texts.filter((t) => t.layer === DXF_LAYERS.labels);
    for (const pl of sheet.placements)
      assert.ok(labels.some((t) => t.text.startsWith(`${pl.letter} `)));
  }
  const ply = parseDxf(files[0].text).polylines.filter(
    (p) => p.layer === DXF_LAYERS.cut,
  );
  // Top A: 42 along X (the 96 in sheet length, face grain) × 17.
  assert.ok(
    ply.some((c) => near(c.bounds.length, 42) && near(c.bounds.width, 17)),
  );
  assert.match(files[0].text, /\n0\nEOF\n$/);
});

test("assembly: 18 wood parts + 4 purchased slides inside 42 × 17 × 760", () => {
  const boxes = buildAssembly(REF);
  assert.equal(boxes.length, 22);
  const slides = boxes.filter((b) => b.name.endsWith("_purchased"));
  assert.equal(slides.length, 4);
  assert.equal(boxes.length - slides.length, 18);
  const b = assemblyBounds(boxes);
  assert.ok(
    near(b.size[0], 1066.8) && near(b.size[1], 431.8) && near(b.size[2], 760),
  );
  assert.equal(new Set(boxes.map((x) => x.name)).size, 22, "unique names");
  // Carcass and slides never intersect; box parts only meet in the bottom grooves.
  const solid = (x) => x.material !== "luan";
  const hit = (p, q) =>
    p.x < q.x + q.w - 1e-6 &&
    q.x < p.x + p.w - 1e-6 &&
    p.y < q.y + q.d - 1e-6 &&
    q.y < p.y + p.d - 1e-6 &&
    p.z < q.z + q.h - 1e-6 &&
    q.z < p.z + p.h - 1e-6;
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++)
      if (solid(boxes[i]) && solid(boxes[j]))
        assert.ok(
          !hit(boxes[i], boxes[j]),
          `${boxes[i].name} × ${boxes[j].name}`,
        );
  const json = JSON.parse(toAssemblyJson(REF));
  assert.equal(json.units, "mm");
  assert.equal(json.boxes.length, 22);
  assert.deepEqual(Object.keys(json.boxes[0]), [
    "name",
    "letter",
    "material",
    "x",
    "y",
    "z",
    "w",
    "d",
    "h",
  ]);
});

test("GLB is valid glTF 2.0 with one named node per box", () => {
  const boxes = buildAssembly(REF);
  const glb = toGlb(boxes, REF.name);
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  assert.equal(view.getUint32(0, true), 0x46546c67);
  assert.equal(view.getUint32(4, true), 2);
  assert.equal(view.getUint32(8, true), glb.byteLength);
  assert.equal(glb.byteLength % 4, 0);
  const gltf = readGlbJson(glb);
  assert.equal(gltf.asset.version, "2.0");
  assert.equal(gltf.nodes.length, 22);
  assert.equal(
    gltf.nodes.filter((n) => n.name.endsWith("_purchased")).length,
    4,
  );
  // Bounds in metres, Y up: width × height × depth.
  const lo = [0, 1, 2].map((k) =>
    Math.min(...gltf.nodes.map((n) => n.translation[k])),
  );
  const hi = [0, 1, 2].map((k) =>
    Math.max(...gltf.nodes.map((n) => n.translation[k] + n.scale[k])),
  );
  assert.ok(near(hi[0] - lo[0], 1.0668, 1e-9));
  assert.ok(near(hi[1] - lo[1], 0.76, 1e-9));
  assert.ok(near(hi[2] - lo[2], 0.4318, 1e-9));
  const binLength = view.getUint32(20 + view.getUint32(12, true), true);
  assert.equal(binLength, gltf.buffers[0].byteLength);
});

const segmentsCross = ([a, b], [c, d]) => {
  const o = (p, q, r) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};

test("printable pages: one per sheet, shared view scale, leaders don't cross", () => {
  const pages = buildPackPages(REF);
  assert.deepEqual(
    pages.map((p) => p.title.split(" ")[0]),
    ["Concept", "Sheet", "Sheet", "Views", "Drawer", "Drawer"],
  );
  for (const p of pages) {
    assert.match(
      p.svg,
      /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 1050 800"/,
    );
    assert.doesNotMatch(p.svg, /NaN|undefined|Infinity/);
    assert.doesNotMatch(p.svg, /(href|src)="https?:/, "no external assets");
  }
  const html = toBuildPackHtml(REF, { revision: 3 });
  assert.match(html, /@page \{ size: letter landscape/);
  assert.equal(html.match(/<section class="bp-page">/g).length, pages.length);
  assert.match(pages[0].svg, /15 11\/16/);

  const views = viewsLayout(REF, buildAssembly(REF));
  assert.equal(new Set(views.map((v) => v.scale)).size, 1, "one shared scale");
  for (const v of views) {
    assert.ok(v.leaders.length >= 2, v.kind);
    const segs = v.leaders.map((l) => [
      [l.points[0], l.points[1]],
      [l.points[1], l.points[2]],
    ]);
    for (let i = 0; i < segs.length; i++)
      for (let j = i + 1; j < segs.length; j++)
        for (const s of segs[i])
          for (const t of segs[j])
            assert.ok(
              !segmentsCross(s, t),
              `${v.kind}: leaders ${v.leaders[i].letter} and ${v.leaders[j].letter} cross`,
            );
  }
  const letters = views
    .find((v) => v.kind === "front")
    .leaders.map((l) => l.letter);
  for (const l of "ABCDFGH")
    assert.ok(letters.includes(l), `front labels ${l}`);
});

test("leader layout stays ordered for crowded anchors", () => {
  const anchors = Array.from({ length: 12 }, (_, i) => ({
    letter: String.fromCharCode(65 + i),
    x: 100 + ((i * 37) % 200),
    y: 100 + ((i * 53) % 90),
  }));
  const leaders = layoutLeaders(anchors, { x0: 90, x1: 310, y0: 90, y1: 200 });
  for (let i = 0; i < leaders.length; i++)
    for (let j = i + 1; j < leaders.length; j++)
      for (const s of [0, 1])
        for (const t of [0, 1])
          assert.ok(
            !segmentsCross(
              [leaders[i].points[s], leaders[i].points[s + 1]],
              [leaders[j].points[t], leaders[j].points[t + 1]],
            ),
          );
});

test("other apron shapes: 1 and 3 drawers, the seed's non-ply thicknesses", () => {
  const three = applyConceptPatch(REF, {
    parameters: { width: 1400, drawers: 3, leadShare: 40 },
  });
  const rows = cutListRows(buildPack(three));
  assert.equal(
    rows.map((r) => r.letter).join(""),
    "ABCDEFGHJKLMNPQRS",
    "3 fronts, 2 dividers, sides, 3 ends, 3 bottoms; I and O skipped",
  );
  assert.equal(row(rows, "L").qty, 6, "sides: 2 per box");
  assert.equal(buildAssembly(three).length, 8 + 2 + 15 + 6);

  const one = applyConceptPatch(REF, { parameters: { drawers: 1 } });
  assert.equal(
    cutListRows(buildPack(one))
      .map((r) => r.letter)
      .join(""),
    "ABCDEFGHJ",
  );

  const seed = buildPack(APRON_SEED);
  assert.match(seed.notes.join(" "), /Shop standard is 3\/4 in ply/);
  assert.ok(seed.sheets.length >= 2, "one ply group per thickness");
  assert.equal(buildPackPages(APRON_SEED).length >= 6, true);
});

test("ply stock groups by exact thickness, not the rounded fraction", () => {
  // 20 mm and 21 mm both round to 13/16 in; they are different sheets.
  assert.equal(frac16(20 / 25.4), frac16(21 / 25.4));
  const metric = applyConceptPatch(REF, {
    parameters: { top: 20, side: 20, rail: 21 },
  });
  const pack = buildPack(metric);
  const ply = pack.sheetGroups.filter((g) => g.stockKey.startsWith("ply-"));
  assert.deepEqual(ply.map((g) => g.stockKey).sort(), ["ply-20mm", "ply-21mm"]);
  for (const g of ply) {
    const t = g.stockKey === "ply-20mm" ? 20 : 21;
    for (const sheet of g.sheets)
      for (const pl of sheet.placements) {
        const part = pack.parts.find((x) => x.letter === pl.letter);
        assert.ok(near(part.thickness * 25.4, t), `${pl.letter} on ${t} mm`);
      }
  }
  const labels = pack.sheets.map((s) => s.label);
  assert.equal(new Set(labels).size, labels.length, "sheet labels unique");
  assert.ok(
    labels.includes("~13/16 in ply (20 mm) #1") &&
      labels.includes("~13/16 in ply (21 mm) #1"),
  );
  const names = cncDxfFiles(metric).map((f) => f.name);
  assert.equal(new Set(names).size, names.length, "DXF names unique");
  assert.ok(names.includes("ply-20mm-sheet-1.dxf"));
  assert.match(
    pack.notes.join(" "),
    /also uses ~13\/16 in ply \(20 mm\), ~13\/16 in ply \(21 mm\)/,
  );

  // Exact sixteenths keep their inch names.
  const ref = buildPack(REF);
  assert.deepEqual(
    ref.sheetGroups.map((g) => g.stockKey),
    ["ply-3/4", "luan"],
  );
  assert.ok(!ref.notes.some((n) => /Shop standard/.test(n)));
});

test("cabinet form and colliding geometry have no build pack", () => {
  assert.match(
    buildPackUnavailable(SEED_CONCEPT).join(" "),
    /not available for this form/,
  );
  assert.throws(() => buildPack(SEED_CONCEPT), /apron and platform bed forms/);
  const cramped = applyConceptPatch(REF, {
    parameters: { width: 800, drawers: 3, leadShare: 80 },
  });
  assert.match(buildPackUnavailable(cramped).join(" "), /Fix the concept/);
  // Out of the editable ranges, but drawerFit still explains itself.
  const shallow = { ...REF, parameters: { ...REF.parameters, depth: 300 } };
  assert.equal(drawerFit(shallow).slide, null);
  assert.match(
    drawerFit(shallow).issues.join(" "),
    /shorter than the shortest standard slide \(10 in\)/,
  );
});

/* ------------------------------ MCP server ------------------------------ */

const serverPath = fileURLToPath(
  new URL("../scripts/furniture-studio-mcp.mjs", import.meta.url),
);

function startServer(dir, env = {}) {
  const child = spawn(process.execPath, [serverPath], {
    env: { ...process.env, FURNITURE_STUDIO_DIR: dir, ...env },
    stdio: ["pipe", "pipe", "inherit"],
  });
  let buffer = "";
  const waiting = new Map();
  child.stdout.on("data", (chunk) => {
    buffer += chunk;
    let i = buffer.indexOf("\n");
    while (i !== -1) {
      const msg = JSON.parse(buffer.slice(0, i));
      buffer = buffer.slice(i + 1);
      waiting.get(msg.id)?.(msg);
      waiting.delete(msg.id);
      i = buffer.indexOf("\n");
    }
  });
  let nextId = 1;
  const call = (name, args = {}) =>
    new Promise((resolve) => {
      const id = nextId++;
      waiting.set(id, (msg) => resolve(msg.result));
      child.stdin.write(
        `${JSON.stringify({
          jsonrpc: "2.0",
          id,
          method: "tools/call",
          params: { name, arguments: args },
        })}\n`,
      );
    });
  return { child, call };
}

async function saveReference(s) {
  const saved = await s.call("save_concept", {
    form: "apron",
    name: REF.name,
    parameters: REF.parameters,
  });
  assert.ok(!saved.isError, saved.content[0].text);
  return saved.structuredContent.id;
}

test("bed seed pack: nightstand drawers, ply sheets, solid stock", () => {
  assert.deepEqual(buildPackUnavailable(BED_SEED), []);
  const pack = buildPack(BED_SEED);
  assert.equal(pack.form, "bed");
  const fit = pack.fit;
  assert.equal(fit.slide, 12);
  assert.deepEqual(
    fit.drawers.map((d) => d.label),
    ["Left nightstand drawer", "Right nightstand drawer"],
  );
  for (const d of fit.drawers) {
    assert.equal(d.boxHeight, 4);
    assert.equal(d.boxDepth, 12);
    assert.ok(near(d.boxWidth, d.openingWidth - 1));
  }
  assert.equal(fit.frame.rear, "back");
  assert.deepEqual(
    pack.parts.map((x) => `${x.letter}:${x.key}×${x.qty}`),
    [
      "A:headboard×2",
      "B:deck×2",
      "C:stand-top-bottom×4",
      "D:stand-side×4",
      "E:stand-back×2",
      "F:front×2",
      "G:side-rail×2",
      "H:end-rail×2",
      "J:spine×1",
      "K:cleat×2",
      "L:leg×4",
      "M:centre-leg×2",
      "N:french-cleat×1",
      "P:box-side×4",
      "Q:box-end×4",
      "R:box-bottom×2",
    ],
  );
  // Every name fits the summary table's Part column.
  for (const x of pack.parts) assert.ok(x.name.length <= 36, x.name);
  // The 2.9 m headboard splits into two sections that each fit a 96 in sheet.
  const head = pack.parts.find((x) => x.key === "headboard");
  assert.ok(near(head.length * 2, 2900 / 25.4));
  assert.ok(head.length <= 95);
  assert.deepEqual(
    pack.sheets.map((x) => x.label),
    ["3/4 ply #1", "3/4 ply #2", "3/4 ply #3", "3/4 ply #4", "1/4 luan #1"],
  );
  assert.deepEqual(
    pack.solidStock.map((x) => x.letters.join("")),
    ["GH", "J", "K", "LM", "N", "PQ"],
  );
  assert.match(pack.notes.join(" "), /A: the headboard is 2 sections/);
  assert.match(pack.notes.join(" "), /N: rip the French cleat/);
  assert.match(
    pack.notes.join(" "),
    /L: taper every face 3\/8 .* 8° off square/,
  );
  // Legs: 8° splay, 55 → 35 mm, 120 mm floor to rail.
  const [corner, centre] = pack.legs;
  const rad = (8 * Math.PI) / 180;
  assert.ok(near(corner.axis, 120 / 25.4 / Math.cos(rad)));
  assert.ok(near(corner.blank, corner.axis + (55 / 25.4) * Math.tan(rad)));
  assert.ok(near(corner.faceTaper, 10 / 25.4));
  assert.ok(near(centre.blank, 120 / 25.4));
  assert.equal(centre.splay, 0);
  assert.ok(near(pack.parts.find((x) => x.key === "leg").length, corner.blank));
  assert.ok(near(pack.overall.width, 2900 / 25.4));

  // Assembly: no wood parts collide outside the drawer-box grooves.
  const boxes = buildAssembly(BED_SEED);
  assert.equal(boxes.length, 44);
  assert.equal(new Set(boxes.map((x) => x.name)).size, boxes.length);
  assert.equal(boxes.filter((b) => b.name.endsWith("_purchased")).length, 4);
  const solid = (x) => x.material !== "luan";
  const hit = (p, q) =>
    p.x < q.x + q.w - 1e-6 &&
    q.x < p.x + p.w - 1e-6 &&
    p.y < q.y + q.d - 1e-6 &&
    q.y < p.y + p.d - 1e-6 &&
    p.z < q.z + q.h - 1e-6 &&
    q.z < p.z + p.h - 1e-6;
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++)
      if (solid(boxes[i]) && solid(boxes[j]))
        assert.ok(
          !hit(boxes[i], boxes[j]),
          `${boxes[i].name} × ${boxes[j].name}`,
        );
  const legs = boxes.filter((b) => b.frustum);
  assert.equal(legs.length, 6);
  assert.ok(
    legs.some((b) => b.x < 0),
    "a splayed foot outside the frame",
  );
  const glb = toGlb(boxes, BED_SEED.name);
  const gltf = readGlbJson(glb);
  assert.equal(gltf.nodes.length, 44);
  // Each leg gets its own in-place mesh whose bounds match its box.
  for (const b of legs) {
    const node = gltf.nodes.find((n) => n.name === b.name);
    assert.equal(node.scale, undefined);
    const acc =
      gltf.accessors[gltf.meshes[node.mesh].primitives[0].attributes.POSITION];
    assert.ok(
      near(acc.min[0], b.x / 1000, 1e-6) &&
        near(acc.max[0], (b.x + b.w) / 1000, 1e-6),
    );
    assert.ok(near(acc.min[1], 0) && near(acc.max[1], b.h / 1000, 1e-6));
    assert.ok(near(acc.min[2], -(b.y + b.d) / 1000, 1e-6));
  }
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const binLength = view.getUint32(20 + view.getUint32(12, true), true);
  assert.equal(binLength, gltf.buffers[0].byteLength);
  assert.equal(gltf.buffers[0].byteLength, 648 + 6 * 576);
  const json = JSON.parse(toAssemblyJson(BED_SEED));
  assert.equal(json.boxes.filter((b) => b.frustum).length, 6);

  // DXF: one file per sheet, every placement a closed net rectangle.
  const files = cncDxfFiles(BED_SEED);
  assert.equal(files.length, pack.sheets.length);
  for (const [i, file] of files.entries()) {
    const cuts = parseDxf(file.text).polylines.filter(
      (p) => p.layer === DXF_LAYERS.cut,
    );
    assert.equal(cuts.length, pack.sheets[i].placements.length);
  }

  // Pages: summary, 5 sheets, views, boxes, slide fit; clean and uncrossed.
  const pages = buildPackPages(BED_SEED);
  assert.equal(pages.length, 10);
  assert.ok(pages.some((p) => p.title === "Legs — taper and splay"));
  for (const p of pages) assert.doesNotMatch(p.svg, /NaN|undefined|Infinity/);
  assert.match(pages[9].svg, /Left nightstand drawer/);
  // Imperial first, metric alongside in the summary; no "All dimensions mm".
  assert.match(
    pages[0].svg,
    /114 3\/16 × 83 1\/8 × 43 5\/16 in \(2900 × 2111 × 1100 mm\)/,
  );
  assert.match(pages[0].svg, /deck 11 13\/16 in \(300 mm\)/);
  assert.doesNotMatch(pages.map((p) => p.svg).join(""), /All dimensions mm/);
  assert.match(pages[6].svg, /1 in on paper = [\d /]+ in \(about 1:/);
  // Straight, untapered legs: one leg part, no leg page detail beyond square.
  const plain = applyConceptPatch(BED_SEED, {
    parameters: { legSplay: 0, legFoot: BED_SEED.parameters.leg },
  });
  const plainPack = buildPack(plain);
  assert.deepEqual(
    plainPack.parts.filter((x) => /leg/.test(x.key)).map((x) => [x.key, x.qty]),
    [["leg", 6]],
  );
  assert.equal(buildAssembly(plain).filter((b) => b.frustum).length, 0);
  const views = viewsLayout(BED_SEED, boxes);
  assert.equal(new Set(views.map((v) => v.scale)).size, 1);
  for (const v of views) {
    const segs = v.leaders.map((l) => [
      [l.points[0], l.points[1]],
      [l.points[1], l.points[2]],
    ]);
    for (let i = 0; i < segs.length; i++)
      for (let j = i + 1; j < segs.length; j++)
        for (const a of segs[i])
          for (const b of segs[j])
            assert.ok(!segmentsCross(a, b), `${v.kind} leaders cross`);
  }
});

test("MCP build pack tools write the pack under exports/<id>/r<N>/build-pack", async () => {
  const dir = mkdtempSync(join(tmpdir(), "furniture-build-pack-"));
  // A python that can't exist, so the STEP path is the "install" message.
  const s = startServer(dir, {
    FURNITURE_STUDIO_PYTHON: join(dir, "no-python"),
  });
  try {
    const seed = await s.call("get_build_pack");
    assert.ok(!seed.isError, seed.content[0].text);
    assert.equal(seed.structuredContent.source, "apron seed");

    const id = await saveReference(s);
    const pack = (await s.call("get_build_pack", { id })).structuredContent;
    const base = join(dir, "exports", id, "r1", "build-pack");
    assert.equal(pack.slide.lengthIn, 14);
    assert.equal(pack.slide.spareDepth, "15/16");
    assert.deepEqual(pack.sheets[0].crosscutsIn, ["42", "29 3/16"]);
    assert.equal(pack.cutList.length, 13);
    assert.equal(pack.drawers[1].boxIn, "22 1/8 W × 14 D × 3 H");
    for (const f of pack.files) {
      assert.ok(f.path.startsWith(base), f.path);
      assert.ok(existsSync(f.path));
    }
    assert.match(
      readFileSync(pack.files.find((f) => f.kind === "cut-sheet").path, "utf8"),
      /^<!DOCTYPE html>/,
    );

    const dxf = (await s.call("export_cnc_dxf", { id })).structuredContent;
    assert.equal(dxf.files.length, 2);
    const parsed = parseDxf(readFileSync(dxf.files[0].path, "utf8"));
    assert.equal(
      parsed.polylines.filter((p) => p.layer === "CUT_PROFILE_OUTSIDE").length,
      8,
    );

    const model = await s.call("export_3d", { id });
    assert.ok(!model.isError, model.content[0].text);
    const out = model.structuredContent;
    assert.equal(out.solids, 22);
    assert.equal(out.purchased, 4);
    assert.deepEqual(
      out.files.map((f) => f.format),
      ["json", "glb"],
    );
    assert.equal(out.cad.available, false);
    assert.match(out.cad.message, /pip install cadquery/);
    assert.equal(readGlbJson(readFileSync(out.files[1].path)).nodes.length, 22);

    const cabinet = await s.call("save_concept", { name: "Cabinet" });
    const refused = await s.call("export_cnc_dxf", {
      id: cabinet.structuredContent.id,
    });
    assert.equal(refused.isError, true);
    assert.match(refused.content[0].text, /not available for this form/);
  } finally {
    s.child.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

// STEP / STL only where a Python with CadQuery is around (not in CI by default):
// FURNITURE_STUDIO_PYTHON=/path/to/venv/bin/python npm run test:furniture
const python = process.env.FURNITURE_STUDIO_PYTHON || "python3";
const hasCadQuery =
  spawnSync(python, ["-c", "import cadquery"], { stdio: "ignore" }).status ===
  0;

test(
  "MCP export_3d writes STEP AP214 + STL through CadQuery",
  { skip: hasCadQuery ? false : `${python} has no CadQuery` },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "furniture-build-pack-step-"));
    const s = startServer(dir, { FURNITURE_STUDIO_PYTHON: python });
    try {
      const id = await saveReference(s);
      const model = await s.call("export_3d", { id });
      assert.ok(!model.isError, model.content[0].text);
      const { cad, files } = model.structuredContent;
      assert.equal(cad.available, true);
      assert.equal(cad.result.solids, 22);
      assert.deepEqual(cad.result.boundingBoxMm, [1066.8, 431.8, 760]);
      const step = readFileSync(
        files.find((f) => f.format === "step").path,
        "utf8",
      );
      assert.match(step, /^ISO-10303-21;/);
      assert.match(step, /AUTOMOTIVE_DESIGN/, "AP214");
      assert.ok(existsSync(files.find((f) => f.format === "stl").path));
    } finally {
      s.child.kill();
      rmSync(dir, { recursive: true, force: true });
    }
  },
);

test("undermount fit: boxes follow Blum's planning data", () => {
  // 42 × 20 5/8 in, 3/4 in rails, flush front: 485.8 mm inside.
  const d = applyConceptPatch(REF, {
    parameters: { depth: 523.875, frontOverhang: 0, undermount: 1 },
  });
  const fit = drawerFit(d);
  assert.equal(fit.kind, "undermount");
  assert.equal(fit.slide, 18);
  assert.equal(fit.runner.minDepth, 480);
  assert.ok(Math.abs(fit.insideDepth * 25.4 - 485.775) < 1e-6);
  assert.ok(Math.abs(fit.spareDepth * 25.4 - 5.775) < 1e-6);
  // Inside drawer width = opening − 42 mm, with 1/2 in sides.
  for (const b of fit.drawers) {
    assert.ok(Math.abs((b.openingWidth - b.innerWidth) * 25.4 - 42) < 1e-6);
    assert.ok(Math.abs(b.boxWidth - b.innerWidth - 1) < 1e-9);
    assert.equal(b.boxDepth, 18);
  }
  // Opening 100.95 mm − 21 mm = 79.95 mm → 3 in box, 14 mm up, 13 mm recess.
  assert.equal(fit.boxHeight, 3);
  assert.ok(Math.abs(fit.lift * 25.4 - 14) < 1e-9);
  assert.ok(Math.abs(fit.grooveUp * 25.4 - 13) < 1e-9);
  assert.deepEqual(buildPackUnavailable(d), []);

  const html = toBuildPackHtml(d);
  assert.match(html, /18 in undermount \(Blum TANDEM plus BLUMOTION 563H\)/);
  assert.match(html, /Inside drawer width = opening − 42 mm/);
  assert.doesNotMatch(html, /side-mount/i);

  // Slides sit under the box sides, on the deck.
  const asm = buildAssembly(d);
  const slides = asm.filter((b) => b.material === "slide");
  assert.equal(slides.length, 4);
  const side = asm.find((b) => b.name.includes("drawer_1_box_side_left"));
  for (const s of slides) assert.ok(Math.abs(s.z + s.h - side.z) < 1e-6);

  // Side-mount stays as it was.
  assert.equal(drawerFit(REF).kind, "side-mount");
  assert.equal(drawerFit(REF).clearance, 0.5);
});

test("divider trays: one per drawer, sized from the shop box, on 1/4 ply panels", () => {
  // The slab-side vanity r3 (42 × 20 5/8 in, all 3/4 in ply, Blum) with a
  // 2 × 3 tray.
  const r3 = applyConceptPatch(REF, {
    parameters: { depth: 523.875, frontOverhang: 0, undermount: 1 },
  });
  const d = applyConceptPatch(r3, { parameters: { trayRows: 2, trayCols: 3 } });
  const fit = drawerFit(d);
  const pack = buildPack(d);
  const trays = pack.parts.filter((x) => x.group === "tray");
  // 5 kinds per drawer: bottom, front / back, sides, cross, long dividers.
  assert.equal(trays.length, 10);
  for (const b of fit.drawers) {
    const tr = trayFit(d, fit, b);
    // 1/16 in clear all round inside the box; 2 in tall on a 1/4 in bottom.
    assert.ok(near(tr.width, b.innerWidth - 0.125));
    assert.ok(near(tr.depth, fit.slide - 1 - 0.125));
    assert.ok(near(tr.height, 2));
    assert.ok(near(tr.wall, 1.75));
    // Box clear height above its bottom: 3 − 13 mm recess − 1/4 bottom.
    assert.ok(tr.height <= fit.boxHeight - fit.grooveUp - 0.25 + 1e-9);
    // Compartments + walls + dividers add back up to the tray.
    assert.ok(near(3 * tr.cellWidth + 4 * tr.t, tr.width));
    assert.ok(near(2 * tr.cellDepth + 3 * tr.t, tr.depth));
    const mine = trays.filter((x) => x.drawer === b.index);
    const qty = Object.fromEntries(
      mine.map((x) => [x.key.replace(/-\d+$/, ""), x.qty]),
    );
    assert.deepEqual(qty, {
      "tray-bottom": 1,
      "tray-end": 2,
      "tray-side": 2,
      "tray-cross": 1,
      "tray-long": 2,
    });
  }
  // Own stock: 1/4 ply on 24 × 48 panels, not the luan or the 3/4 ply nest.
  for (const x of trays) {
    assert.equal(x.stockKey, "tray-ply-1/4");
    assert.ok(x.sheets.every((s) => s.startsWith("1/4 tray ply")));
  }
  const g = pack.sheetGroups.find((q) => q.stockKey === "tray-ply-1/4");
  assert.equal(g.spec.width, 24);
  assert.equal(g.spec.length, 48);
  assert.equal(g.oversize.length, 0);
  assert.match(pack.notes.join(" "), /half-lapped/);
  assert.match(pack.notes.join(" "), /Drawer 2 tray/);
  assert.ok(cncDxfFiles(d).some((f) => f.name.startsWith("tray-ply-1-4")));

  // Each tray sits on its box bottom, inside the box.
  const asm = buildAssembly(d);
  for (const n of [1, 2]) {
    const box = asm.filter((b) => b.name.includes(`drawer_${n}_box`));
    const bottom = box.find((b) => b.name.includes("box_bottom"));
    const tray = asm.filter((b) => b.name.includes(`drawer_${n}_tray`));
    assert.equal(tray.length, 1 + 2 + 2 + 1 + 2);
    const lo = (k, s) => Math.min(...box.map((b) => b[k] + (s ? b[s] : 0)));
    const hi = (k, s) => Math.max(...box.map((b) => b[k] + b[s]));
    for (const t of tray) {
      assert.ok(t.x >= lo("x") && t.x + t.w <= hi("x", "w") + 1e-6, t.name);
      assert.ok(t.y >= lo("y") && t.y + t.d <= hi("y", "d") + 1e-6, t.name);
      assert.ok(t.z + 1e-6 >= bottom.z + bottom.h, t.name);
      assert.ok(t.z + t.h <= hi("z", "h") + 1e-6, t.name);
    }
  }
  assert.match(toBuildPackHtml(d), /Divider trays/);

  // No tray: the pack is unchanged.
  const plain = buildPack(r3);
  assert.equal(plain.parts.filter((x) => x.group === "tray").length, 0);
  assert.equal(plain.parts.length, pack.parts.length - 10);
  assert.doesNotMatch(toBuildPackHtml(r3), /Divider trays/);
});
