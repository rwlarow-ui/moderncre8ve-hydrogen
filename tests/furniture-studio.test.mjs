import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  APRON_SEED,
  applyConceptPatch,
  apronLayout,
  BED_SEED,
  bedLayout,
  bedLegs,
  CREDENZA_SEED,
  cloneSeed,
  conceptErrors,
  conceptParts,
  costEstimate,
  credenzaLayout,
  designIssues,
  FACETED_SEED,
  FORM_KEYS,
  FRAMEBED_SEED,
  faceNormal,
  facetedLayout,
  fieldsFor,
  formOf,
  framebedLayout,
  inchText,
  isAdvisory,
  isBedForm,
  isBlocked,
  MATTRESS_SIZES,
  materialSchedule,
  mattressSizeOf,
  overallSize,
  PANELBED_SEED,
  panelbedLayout,
  partMesh,
  partVertices,
  partVolume,
  renderPrompt,
  SEED_CONCEPT,
  SLATBED_SEED,
  seedFor,
  slatbedLayout,
  toCadQuery,
  toCsv,
  toDxf,
  toScad,
  undermountFit,
  unitOf,
  upgradeConcept,
  validConcept,
} from "../app/utils/furniture-studio.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const find = (parts, label) => parts.find((p) => p.label === label);

test("seed concept is valid with no design warnings", () => {
  assert.deepEqual(conceptErrors(SEED_CONCEPT), []);
  assert.deepEqual(designIssues(SEED_CONCEPT), []);
  assert.equal(isBlocked(SEED_CONCEPT), false);
});

test("dimensions consistently drive components, exports and estimate", () => {
  const a = conceptParts(SEED_CONCEPT);
  const changed = cloneSeed();
  changed.parameters.width += 100;
  const b = conceptParts(changed);
  assert.equal(find(b, "Bridge worktop").w - find(a, "Bridge worktop").w, 100);
  assert.equal(find(b, "Right side A").x - find(a, "Right side A").x, 100);
  assert.ok(
    a.every(
      (p) =>
        [p.x, p.y, p.z, p.w, p.d, p.h].every(Number.isFinite) &&
        Math.min(p.w, p.d, p.h) > 0,
    ),
  );
  assert.equal(a.length, 92);
  assert.equal(a.filter((p) => p.material === "leather").length, 6);
  assert.equal(toCsv(SEED_CONCEPT).split("\n").length, a.length + 1);
  assert.match(toScad(changed), /translate/);
  assert.match(toDxf(SEED_CONCEPT), /\$INSUNITS\n70\n4/);
  assert.match(
    toCadQuery(SEED_CONCEPT),
    /assembly.save\("moderncre8ve_concept.step"\)/,
  );
  const est = costEstimate(SEED_CONCEPT);
  assert.equal(est.materials, 1342.5);
  assert.equal(est.labor, 1625);
  assert.equal(est.total, 3608.13);
  assert.match(renderPrompt(SEED_CONCEPT), /68 in wide/);
  assert.match(renderPrompt(SEED_CONCEPT), /Exactly 4 left drawers/);
});

test("drawer counts change leather pulls and the cost", () => {
  const d = applyConceptPatch(SEED_CONCEPT, {
    parameters: { leftDrawers: 3, rightDrawers: 1 },
  });
  assert.equal(
    conceptParts(d).filter((p) => p.material === "leather").length,
    4,
  );
  assert.equal(
    costEstimate(d).materials,
    1342.5 - 2 * (SEED_CONCEPT.costs.leather + SEED_CONCEPT.costs.slide),
  );
});

test("narrow width warns about knee room but stays exportable", () => {
  const d = applyConceptPatch(SEED_CONCEPT, { parameters: { width: 1500 } });
  assert.match(designIssues(d).join(" "), /Knee/);
  assert.equal(isBlocked(d), false);
});

test("colliding geometry blocks exports", () => {
  const d = applyConceptPatch(SEED_CONCEPT, {
    parameters: { rightCase: 500, base: 250 },
  });
  assert.ok(validConcept(d));
  assert.match(designIssues(d).join(" "), /intersects the base/);
  assert.equal(isBlocked(d), true);
});

test("out-of-range and malformed input is rejected with reasons", () => {
  const d = cloneSeed();
  d.parameters.width = 5000;
  d.parameters.leftDrawers = 2.5;
  d.checks.bogus = true;
  const errors = conceptErrors(d);
  assert.ok(errors.some((e) => e.includes("(width) must be 1200–2400")));
  assert.ok(errors.some((e) => e.includes("whole number")));
  assert.ok(errors.some((e) => e.includes("Unknown check bogus")));
  assert.equal(validConcept(null), false);
  assert.equal(isBlocked({}), true);
});

test("design edits clear review checks; check-only patches keep them", () => {
  const checked = applyConceptPatch(SEED_CONCEPT, {
    checks: { envelope: true },
  });
  assert.equal(checked.checks.envelope, true);
  const more = applyConceptPatch(checked, { checks: { samples: true } });
  assert.deepEqual(more.checks, { envelope: true, samples: true });
  const edited = applyConceptPatch(more, { wood: "Walnut" });
  assert.deepEqual(edited.checks, {});
  assert.equal(SEED_CONCEPT.wood, "Light natural white oak");
});

test("unknown parameter or cost keys are rejected, not silently saved", () => {
  assert.throws(
    () => applyConceptPatch(SEED_CONCEPT, { parameters: { widht: 1800 } }),
    /Unknown parameter "widht"/,
  );
  assert.throws(
    () =>
      applyConceptPatch(
        SEED_CONCEPT,
        JSON.parse('{"costs":{"__proto__":{"oak":1}}}'),
      ),
    /Unknown cost "__proto__"/,
  );
  const d = cloneSeed();
  d.parameters.widht = 1800;
  assert.ok(conceptErrors(d).includes("Unknown parameter widht."));
});

test("material schedule reports board feet and per-material counts", () => {
  const s = materialSchedule(SEED_CONCEPT);
  assert.equal(s.byMaterial.leather.count, 6);
  assert.equal(s.byMaterial.cane.count, 6);
  assert.ok(s.oakBoardFeet > 10 && s.oakBoardFeet < 100);
});

/* ------------------------------ apron form ------------------------------ */

const overlap = (a, b) =>
  ["x", "y", "z"].every((k, i) => {
    const size = ["w", "d", "h"][i];
    return a[k] < b[k] + b[size] - 1e-9 && b[k] < a[k] + a[size] - 1e-9;
  });

test("apron seed is valid, fits its envelope and parts don't collide", () => {
  assert.deepEqual(conceptErrors(APRON_SEED), []);
  assert.deepEqual(designIssues(APRON_SEED), []);
  const parts = conceptParts(APRON_SEED);
  // top, 2 sides, deck, rear rail, 1 divider, 2 × (front + 2 sides + 2 ends + bottom)
  assert.equal(parts.length, 18);
  const p = APRON_SEED.parameters;
  for (const part of parts) {
    assert.ok(part.x >= 0 && part.x + part.w <= p.width + 1e-9, part.label);
    assert.ok(part.y >= 0 && part.y + part.d <= p.depth + 1e-9, part.label);
    assert.ok(part.z >= 0 && part.z + part.h <= p.height + 1e-9, part.label);
  }
  // Drawer boxes are studied as overlapping blanks; everything else must not
  // touch anything else, boxes included.
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const [a, b] = [parts[i], parts[j]];
      if (a.material === "drawer" && b.material === "drawer") continue;
      assert.ok(!overlap(a, b), `${a.label} overlaps ${b.label}`);
    }
  assert.equal(
    parts.filter((x) => x.material !== "oak" && x.material !== "drawer").length,
    0,
  );
});

test("apron form takes 3/4 in sheet stock for every panel", () => {
  const ply = applyConceptPatch(APRON_SEED, {
    parameters: { top: 19.05, side: 19.05, rail: 19.05 },
  });
  assert.deepEqual(conceptErrors(ply), []);
  assert.equal(isBlocked(ply), false);
  const deck = conceptParts(ply).find((x) => x.label === "Drawer deck");
  assert.ok(
    Math.abs(deck.w - (ply.parameters.width - 2 * (15 + 19.05))) < 1e-9,
  );
});

test("lead drawer share sizes the rightmost drawer", () => {
  const l = apronLayout(APRON_SEED.parameters);
  const zone = l.openings.reduce((sum, o) => sum + o.w, 0);
  assert.ok(Math.abs(l.openings[1].w / zone - 0.55) < 1e-9);
  const three = applyConceptPatch(APRON_SEED, {
    parameters: { width: 1400, drawers: 3, leadShare: 40 },
  });
  const o = apronLayout(three.parameters).openings;
  assert.equal(o.length, 3);
  assert.ok(Math.abs(o[0].w - o[1].w) < 1e-9);
  assert.ok(o[2].w > o[0].w);
  assert.equal(
    conceptParts(three).filter((x) => x.label.endsWith("front")).length,
    3,
  );
});

test("apron checks: low knee is advisory, cramped drawers block", () => {
  const low = applyConceptPatch(APRON_SEED, {
    parameters: { height: 700, apron: 220 },
  });
  assert.match(designIssues(low).join(" "), /Knee clearance/);
  assert.equal(isBlocked(low), false);
  const narrow = applyConceptPatch(APRON_SEED, {
    parameters: { width: 800, drawers: 3, leadShare: 80 },
  });
  assert.match(designIssues(narrow).join(" "), /too narrow/);
  assert.equal(isBlocked(narrow), true);
});

test("apron cost, prompt and form switching", () => {
  assert.equal(costEstimate(APRON_SEED).drawers, 2);
  const prompt = renderPrompt(APRON_SEED);
  assert.match(prompt, /Exactly 2 drawers side by side/);
  assert.match(prompt, /41 1\/2 in wide/);
  assert.doesNotMatch(prompt, /rattan|leather|sled/i);
  for (const [leadShare, wording] of [
    [40, /rightmost one narrowest/],
    [50, /all the same width/],
  ])
    assert.match(
      renderPrompt(
        applyConceptPatch(APRON_SEED, { parameters: { leadShare } }),
      ),
      wording,
    );

  const switched = applyConceptPatch(
    applyConceptPatch(SEED_CONCEPT, { checks: { envelope: true } }),
    { form: "apron", parameters: { width: 1100 } },
  );
  assert.equal(switched.form, "apron");
  assert.equal(switched.parameters.width, 1100);
  assert.equal(switched.parameters.drawers, APRON_SEED.parameters.drawers);
  assert.deepEqual(switched.checks, {});
  assert.deepEqual(conceptErrors(switched), []);
  assert.throws(
    () => applyConceptPatch(APRON_SEED, { parameters: { leftDrawers: 3 } }),
    /Unknown parameter "leftDrawers"/,
  );
  const back = applyConceptPatch(switched, { form: "cabinet" });
  assert.deepEqual(back.parameters, SEED_CONCEPT.parameters);

  // Cost allowances follow the form too; an explicit cost patch still wins.
  assert.deepEqual(switched.costs, APRON_SEED.costs);
  assert.equal(switched.costs.cane, 0);
  assert.equal(
    costEstimate(applyConceptPatch(SEED_CONCEPT, { form: "apron" })).total,
    costEstimate(APRON_SEED).total,
  );
  assert.deepEqual(back.costs, SEED_CONCEPT.costs);
  assert.equal(
    applyConceptPatch(SEED_CONCEPT, { form: "apron", costs: { hours: 20 } })
      .costs.hours,
    20,
  );

  const cabinetRanges = cloneSeed();
  cabinetRanges.form = "apron";
  assert.ok(
    conceptErrors(cabinetRanges).some((e) =>
      e.includes("Unknown parameter leftWidth"),
    ),
  );
  for (const form of ["__proto__", "constructor", "sled"]) {
    assert.ok(
      conceptErrors({ ...APRON_SEED, form }).some((e) =>
        e.startsWith("form must be"),
      ),
    );
    assert.throws(
      () => applyConceptPatch(APRON_SEED, { form }),
      /Unknown form/,
    );
  }
});

/* ------------------------------- bed form ------------------------------- */

test("bed seed is valid, sized from the mattress and parts don't collide", () => {
  assert.deepEqual(conceptErrors(BED_SEED), []);
  assert.deepEqual(designIssues(BED_SEED), []);
  assert.equal(isBlocked(BED_SEED), false);
  const p = BED_SEED.parameters;
  const l = bedLayout(p);
  assert.equal(l.width, p.mattressWidth + 2 * p.reveal);
  assert.equal(l.length, p.mattressLength + p.reveal);
  const parts = conceptParts(BED_SEED);
  // 4 rails, spine, 2 cleats, 2 deck panels, 6 legs, panel, French cleat,
  // 2 × (top, bottom, 2 sides, back, front, 2 box sides, 2 box ends, bottom)
  assert.equal(parts.length, 39);
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const [a, b] = [parts[i], parts[j]];
      if (a.material === "drawer" && b.material === "drawer") continue;
      assert.ok(!overlap(a, b), `${a.label} overlaps ${b.label}`);
    }
  // Deck flush with the rail tops; legs reach the underside of the rails.
  const deck = find(parts, "Left deck panel");
  assert.equal(deck.z + deck.h, p.deckHeight);
  assert.equal(find(parts, "Left side rail").z + p.railHeight, p.deckHeight);
  assert.equal(find(parts, "Foot left leg").h, l.railZ);
  // Nightstands hang on the panel face, outside the frame.
  const stand = find(parts, "Left nightstand top");
  assert.equal(stand.y + stand.d, l.length);
  assert.equal(stand.x + stand.w, -p.standGap);
  assert.equal(find(parts, "Headboard panel").y, l.length);
  assert.deepEqual(overallSize(BED_SEED), {
    width: p.headboardWidth,
    depth: Math.round(l.length + p.panel + 20),
    height: p.headboardHeight,
  });
  assert.equal(costEstimate(BED_SEED).drawers, 2);
  assert.equal(toCsv(BED_SEED).split("\n").length, parts.length + 1);
});

test("bed checks: heights are advisory, collisions block", () => {
  // The narrowest / shallowest nightstand in range still takes a drawer box.
  const tight = applyConceptPatch(BED_SEED, {
    parameters: {
      standWidth: 300,
      standDepth: 280,
      case: 25,
      slideAllowance: 60,
    },
  });
  assert.ok(bedLayout(tight.parameters).boxW >= 150);
  assert.ok(bedLayout(tight.parameters).boxD >= 200);

  const low = applyConceptPatch(BED_SEED, {
    parameters: { standTop: 420, headboardHeight: 900 },
  });
  assert.deepEqual(designIssues(low), [
    "Nightstand top is 160 mm below the mattress top (study target within 100 mm).",
  ]);
  assert.equal(isBlocked(low), false);
  const lowHead = applyConceptPatch(BED_SEED, {
    parameters: { headboardHeight: 900, standTop: 600, mattressThickness: 400 },
  });
  assert.match(designIssues(lowHead).join(" "), /Headboard rises 200 mm/);
  assert.equal(isBlocked(lowHead), false);

  for (const [parameters, wording] of [
    [{ headboardWidth: 2400 }, /overhang the headboard panel: .* 2684 mm/],
    [{ headboardBottom: 400 }, /hang below the headboard panel/],
    [{ deckHeight: 200, railHeight: 180 }, /within 50 mm of the floor/],
    [{ standHeight: 120, case: 25 }, /too shallow for a drawer/],
  ]) {
    const d = applyConceptPatch(BED_SEED, { parameters });
    assert.deepEqual(conceptErrors(d), [], JSON.stringify(parameters));
    assert.match(designIssues(d).join(" "), wording);
    assert.equal(isBlocked(d), true, JSON.stringify(parameters));
  }
});

test("bed legs: corner legs splay outward and taper, centre legs straight", () => {
  const p = BED_SEED.parameters;
  const l = bedLayout(p);
  const legs = bedLegs(p);
  assert.equal(legs.length, 6);
  const cos = Math.cos((p.legSplay * Math.PI) / 180);
  const tan = Math.tan((p.legSplay * Math.PI) / 180);
  for (const g of legs) {
    assert.ok(near(g.height, l.railZ));
    // Top: leg square across the axis; foot: legFoot square.
    assert.equal(g.top[3], p.leg);
    assert.equal(g.foot[3], p.legFoot);
    assert.equal(g.top[1], g.foot[1], "no splay toward head or foot");
    if (g.side === 0) {
      assert.equal(g.splay, 0);
      assert.equal(g.foot[0], g.top[0]);
      assert.equal(g.top[0], l.width / 2);
    } else {
      assert.equal(g.splay, p.legSplay);
      assert.ok(near(g.top[2], p.leg / cos));
      assert.ok(near(g.foot[0] - g.top[0], g.side * l.railZ * tan));
      assert.ok(near(g.axis, l.railZ / cos));
    }
  }
  // Top outer edges flush with the side rails' outer faces.
  const left = legs.find((g) => g.label === "Foot left leg");
  const right = legs.find((g) => g.label === "Foot right leg");
  assert.ok(near(left.top[0] - left.top[2] / 2, 0));
  assert.ok(near(right.top[0] + right.top[2] / 2, l.width));

  const part = find(conceptParts(BED_SEED), "Foot left leg");
  assert.ok(part.frustum);
  const v = partVertices(part);
  assert.equal(v.length, 8);
  assert.ok(near(Math.min(...v.map((x) => x[0])), part.x));
  assert.ok(near(Math.max(...v.map((x) => x[0])), part.x + part.w));
  assert.ok(v.slice(0, 4).every((x) => x[2] === 0));
  assert.ok(v.slice(4).every((x) => near(x[2], l.railZ)));
  // Frustum volume sits between the foot and top prisms.
  const vol = partVolume(part);
  assert.ok(vol < part.h * part.frustum.top[2] * part.frustum.top[3]);
  assert.ok(vol > part.h * part.frustum.foot[2] * part.frustum.foot[3]);
  assert.ok(vol < part.w * part.d * part.h);

  // Exports draw the real shape.
  assert.match(toScad(BED_SEED), /polyhedron\(points=/);
  assert.match(toCadQuery(BED_SEED), /makeLoft/);
  assert.match(toDxf(BED_SEED), /\n10\n-\d/, "a splayed foot left of x = 0");
  assert.equal(unitOf("legSplay"), "°");
  assert.equal(unitOf("leg"), "mm");
  assert.match(renderPrompt(BED_SEED), /splayed 8° outward/);

  // Straight, untapered legs stay plain boxes.
  const straight = applyConceptPatch(BED_SEED, {
    parameters: { legSplay: 0, legFoot: p.leg },
  });
  const sp = find(conceptParts(straight), "Foot left leg");
  assert.equal(sp.frustum, undefined);
  assert.deepEqual([sp.x, sp.w, sp.d], [0, p.leg, p.leg]);
  assert.doesNotMatch(renderPrompt(straight), /splayed \d|tapering/);

  // Checks: a flared foot blocks; a wide kick-out only advises.
  const flared = applyConceptPatch(BED_SEED, { parameters: { legFoot: 60 } });
  assert.match(designIssues(flared).join(" "), /larger than at the top/);
  assert.equal(isBlocked(flared), true);
  const kick = applyConceptPatch(BED_SEED, {
    parameters: { legSplay: 15, deckHeight: 500, railHeight: 120 },
  });
  assert.match(designIssues(kick).join(" "), /Leg feet reach \d+ mm outside/);
  assert.equal(isBlocked(kick), false);
});

test("older bed saves upgrade to straight, untapered legs", () => {
  const { legFoot, legSplay, ...rest } = BED_SEED.parameters;
  const old = { ...structuredClone(BED_SEED), parameters: rest };
  assert.match(conceptErrors(old).join(" "), /legFoot/);
  const up = upgradeConcept(old);
  assert.deepEqual(conceptErrors(up), []);
  assert.equal(up.parameters.legFoot, BED_SEED.parameters.leg);
  assert.equal(up.parameters.legSplay, 0);
  assert.equal(old.parameters.legFoot, undefined, "input untouched");
  assert.equal(upgradeConcept(BED_SEED), BED_SEED);
  assert.equal(upgradeConcept(APRON_SEED), APRON_SEED);
  assert.equal(upgradeConcept(null), null);
});

test("render prompts quote inches, never mm", () => {
  assert.equal(inchText(1604), "63 in");
  assert.equal(inchText(40), "1 1/2 in");
  assert.equal(inchText(10), "1/2 in");
  assert.equal(inchText(3), "0 in");
  for (const d of [
    SEED_CONCEPT,
    APRON_SEED,
    BED_SEED,
    FACETED_SEED,
    CREDENZA_SEED,
    SLATBED_SEED,
    PANELBED_SEED,
    FRAMEBED_SEED,
  ])
    assert.doesNotMatch(renderPrompt(d), /\d\s*mm\b/);
});

test("faceted seed: 64 in cabinet, parts don't collide, tip advice only", () => {
  assert.deepEqual(conceptErrors(FACETED_SEED), []);
  assert.deepEqual(designIssues(FACETED_SEED), [
    "Tall for its depth (height 3.6 × depth): ship it with an anti-tip wall anchor.",
  ]);
  assert.equal(isBlocked(FACETED_SEED), false);
  const p = FACETED_SEED.parameters;
  const l = facetedLayout(p);
  assert.deepEqual(overallSize(FACETED_SEED), {
    width: 914,
    depth: 457,
    height: 1626,
  });
  assert.equal(inchText(p.height), "64 in");
  const parts = conceptParts(FACETED_SEED);
  // 2 sides, top, bottom, back, 3 shelves, 2 stand ends, 2 rails, 2 doors
  assert.equal(parts.length, 14);
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++)
      assert.ok(
        !overlap(parts[i], parts[j]),
        `${parts[i].label} overlaps ${parts[j].label}`,
      );
  // Doors cover the case front, gaps all round; the case sits on the stand.
  const doors = parts.filter((x) => x.mesh);
  assert.equal(doors.length, 2);
  assert.ok(near(doors[1].x + doors[1].w, p.width - p.gap));
  assert.ok(near(doors[0].z + doors[0].h, p.height - p.gap));
  assert.equal(find(parts, "Left stand end").h, p.base);
  assert.equal(find(parts, "Case bottom").z, p.base);
  assert.equal(costEstimate(FACETED_SEED).doors, 2);
  assert.equal(costEstimate(FACETED_SEED).drawers, 0);
  assert.equal(costEstimate(FACETED_SEED).materials, 650 + 2 * 35 + 40 + 110);
  assert.match(renderPrompt(FACETED_SEED), /meet in a V/);
  assert.ok(l.facetW > 100);
});

test("faceted doors are closed meshes of flat facets, mirrored about the centre", () => {
  const p = FACETED_SEED.parameters;
  const [left, right] = conceptParts(FACETED_SEED).filter((x) => x.mesh);
  for (const door of [left, right]) {
    const { vertices, faces } = partMesh(door);
    // Closed and consistently wound: each edge once each way.
    const edges = new Map();
    for (const f of faces)
      f.forEach((a, k) => {
        const key = `${a}>${f[(k + 1) % f.length]}`;
        edges.set(key, (edges.get(key) || 0) + 1);
      });
    for (const [key, n] of edges) {
      const [a, b] = key.split(">");
      assert.equal(n, 1);
      assert.equal(edges.get(`${b}>${a}`), 1, `edge ${key} unmatched`);
    }
    // Every face is planar.
    for (const f of faces) {
      const n = faceNormal(vertices, f);
      const len = Math.hypot(...n);
      const o = vertices[f[0]];
      for (const i of f) {
        const v = vertices[i];
        const off = n.reduce((s, c, k) => s + c * (v[k] - o[k]), 0) / len;
        assert.ok(Math.abs(off) < 1e-6, "non-planar face");
      }
    }
    // Carved: less than the blank, no deeper than the relief allows.
    const vol = partVolume(door);
    const blank = door.w * door.d * door.h;
    assert.ok(vol < blank && vol > blank * (1 - p.relief / p.blank));
    // Front facets face forward, all at different tilts from square.
    const front = faces.filter((f) => f.length === 3);
    assert.equal(front.length, 2 * p.facets);
    for (const f of front) assert.ok(faceNormal(vertices, f)[1] < 0);
    // Side edges stay at full thickness for the hinges.
    for (const v of vertices)
      if (near(v[0], door.x) || near(v[0], door.x + door.w))
        assert.ok(v[1] === 0 || v[1] === p.blank);
  }
  // Mirror image: the right door's facet corners reflect the left's.
  const key = (v) => `${v[1]},${v[2]}`;
  const lv = partMesh(left).vertices.map((v) => [p.width - v[0], v[1], v[2]]);
  const rv = partMesh(right).vertices;
  for (const v of lv)
    assert.ok(
      rv.some((r) => near(r[0], v[0], 1e-6) && key(r) === key(v)),
      "right door is not the mirror of the left",
    );
});

test("faceted checks: thin web, narrow facets and stand faults block", () => {
  const issue = (patch) =>
    designIssues(applyConceptPatch(FACETED_SEED, { parameters: patch }));
  const blocked = (patch) =>
    isBlocked(applyConceptPatch(FACETED_SEED, { parameters: patch }));
  assert.match(issue({ blank: 25, relief: 20 })[0], /^Facet relief/);
  assert.ok(blocked({ blank: 25, relief: 20 }));
  assert.ok(blocked({ doors: 3, facets: 8 }));
  assert.ok(blocked({ standFoot: 450 }));
  assert.ok(blocked({ base: 150, stretcher: 120 }));
  assert.ok(blocked({ shelves: 6, height: 1200 }));
  // A wide single door and a deep cabinet: advisory / clear.
  assert.match(issue({ doors: 1 })[0], /^Each door is/);
  assert.equal(blocked({ doors: 1 }), false);
  assert.deepEqual(issue({ depth: 600 }), []);
  // Whole-number counts.
  assert.ok(
    conceptErrors(
      applyConceptPatch(FACETED_SEED, { parameters: { facets: 3.5 } }),
    ).some((e) => e.includes("whole number")),
  );
});

test("faceted exports: facet lines in the DXF, mesh in SCAD and CadQuery", () => {
  const dxf = toDxf(FACETED_SEED);
  // Each door front: 2 × facets triangles' unique edges, plus the box fronts.
  const lines = (dxf.match(/\nLINE\n/g) || []).length;
  assert.ok(lines > 12 * 4, `only ${lines} DXF lines`);
  const scad = toScad(FACETED_SEED);
  assert.equal((scad.match(/polyhedron\(/g) || []).length, 4); // 2 doors + 2 stand ends
  const py = toCadQuery(FACETED_SEED);
  assert.match(py, /if "mesh" in p:/);
  assert.match(py, /makeShell/);
  assert.equal(
    materialSchedule(FACETED_SEED).byMaterial.oak.count,
    conceptParts(FACETED_SEED).length,
  );
});

test("credenza seed: the Haven's 72 x 20 x 36 in, parts don't collide", () => {
  assert.deepEqual(conceptErrors(CREDENZA_SEED), []);
  assert.deepEqual(designIssues(CREDENZA_SEED), []);
  const p = CREDENZA_SEED.parameters;
  const l = credenzaLayout(p);
  assert.deepEqual(overallSize(CREDENZA_SEED), {
    width: 1829,
    depth: 508,
    height: 914,
  });
  assert.deepEqual([p.width, p.depth, p.height, l.caseH].map(inchText), [
    "72 in",
    "20 in",
    "36 in",
    "20 in",
  ]);
  const parts = conceptParts(CREDENZA_SEED);
  // 2 sides, top, bottom, back, 3 dividers, 2 shelves, 4 doors, 4 legs,
  // 4 base rails, 2 bays × 3 drawers × (2 sides + 2 ends + bottom)
  assert.equal(parts.length, 52);
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const [a, b] = [parts[i], parts[j]];
      if (a.material === "drawer" && b.material === "drawer") continue;
      assert.ok(!overlap(a, b), `${a.label} overlaps ${b.label}`);
    }
  // One bay behind each door; drawers in the two centre bays.
  assert.deepEqual(l.drawerBay, [false, true, true, false]);
  assert.ok(find(parts, "Bay 2 drawer 3 bottom"));
  assert.ok(find(parts, "Bay 1 shelf 1"));
  assert.equal(find(parts, "Bay 1 drawer 1 bottom"), undefined);
  const doors = parts.filter((x) => x.label.startsWith("Door "));
  assert.ok(near(doors[3].x + doors[3].w, p.width - p.gap));
  assert.ok(near(doors[0].z + doors[0].h, p.height - p.gap));
  // Legs: tapered and leaning toward the ends, feet inside the case ends.
  const leg = find(parts, "Front left leg");
  assert.equal(leg.h, p.base);
  assert.ok(leg.frustum.foot[0] < leg.frustum.top[0]);
  assert.equal(leg.frustum.foot[2], p.legFoot);
  assert.ok(near(leg.x, l.footInset) && l.footInset > 0);
  const right = find(parts, "Front right leg");
  assert.ok(near(right.x + right.w, p.width - l.footInset));
  assert.ok(partVolume(leg) < leg.w * leg.d * leg.h);
  const rail = find(parts, "Base front rail");
  assert.equal(rail.z + rail.h, p.base);
  assert.ok(near(rail.w, l.railSpan));
  const cost = costEstimate(CREDENZA_SEED);
  assert.equal(cost.doors, 4);
  assert.equal(cost.drawers, 6);
  assert.equal(cost.materials, 900 + 120 + 10 * 25 + 40 + 90);
  const prompt = renderPrompt(CREDENZA_SEED);
  assert.match(prompt, /exactly 4 flat slab doors/);
  assert.match(prompt, /72 in wide, 20 in deep and 36 in tall/);
  assert.ok(prompt.length < 1500);
});

test("credenza checks: bay, leg and drawer faults block; wide doors advise", () => {
  const issue = (patch) =>
    designIssues(applyConceptPatch(CREDENZA_SEED, { parameters: patch }));
  const blocked = (patch) =>
    isBlocked(applyConceptPatch(CREDENZA_SEED, { parameters: patch }));
  assert.match(issue({ drawerBays: 5 })[0], /^More drawer bays than doors/);
  assert.ok(blocked({ drawerBays: 5 }));
  assert.ok(blocked({ width: 1500, legInset: 600, legTop: 250 }));
  assert.ok(blocked({ legFoot: 150, legTop: 100 }));
  assert.ok(blocked({ base: 150, stretcher: 100 }));
  assert.ok(blocked({ drawers: 5 }));
  assert.ok(blocked({ shelves: 4 }));
  // Advisory: wide doors, feet past the ends, a long overhang.
  assert.match(issue({ doors: 2, drawerBays: 0 })[0], /^Each door is/);
  assert.equal(blocked({ doors: 2, drawerBays: 0 }), false);
  assert.match(
    issue({ legInset: 50, legSplay: 35 }).join(" "),
    /Leg feet reach \d+ mm outside the case ends/,
  );
  assert.equal(blocked({ legInset: 50, legSplay: 35 }), false);
  assert.match(issue({ legInset: 500 }).join(" "), /^Case overhangs the legs/);
  assert.equal(blocked({ legInset: 500 }), false);
  // No drawer bays: every bay shelves, no drawer parts, no runner sets.
  const open = applyConceptPatch(CREDENZA_SEED, {
    parameters: { drawerBays: 0 },
  });
  assert.equal(
    conceptParts(open).filter((x) => x.material === "drawer").length,
    0,
  );
  assert.equal(costEstimate(open).drawers, 0);
  assert.ok(
    conceptErrors(
      applyConceptPatch(CREDENZA_SEED, { parameters: { doors: 3.5 } }),
    ).some((e) => e.includes("whole number")),
  );
});

test("credenza exports: splayed legs in the DXF, SCAD and CadQuery", () => {
  const scad = toScad(CREDENZA_SEED);
  assert.equal((scad.match(/polyhedron\(/g) || []).length, 4);
  assert.match(toCadQuery(CREDENZA_SEED), /makeLoft/);
  assert.equal(
    toCsv(CREDENZA_SEED).trim().split("\n").length,
    conceptParts(CREDENZA_SEED).length + 1,
  );
  assert.match(toDxf(CREDENZA_SEED), /\nLINE\n/);
});

test("frame bed seed: the king Mansfield, 85 in wide and 42 in tall, parts don't collide", () => {
  assert.deepEqual(conceptErrors(FRAMEBED_SEED), []);
  // The centre rail and leg keep the king's slat span short: no warnings.
  assert.deepEqual(designIssues(FRAMEBED_SEED), []);
  assert.equal(isBlocked(FRAMEBED_SEED), false);
  const p = FRAMEBED_SEED.parameters;
  const l = framebedLayout(p);
  // Listing width and height; the length follows the mattress and border.
  assert.deepEqual([l.width, p.height, l.length].map(inchText), [
    "85 in",
    "42 in",
    "89 in",
  ]);
  assert.deepEqual(overallSize(FRAMEBED_SEED), {
    width: 2159,
    depth: 2334,
    height: 1067,
  });
  // A king mattress fits the opening inside the border with 1/2 in to spare.
  assert.ok(near(l.openW, p.mattressWidth + 12.7));
  assert.ok(near(l.openL, p.mattressLength + 12.7));
  const parts = conceptParts(FRAMEBED_SEED);
  // 4 frame boards, 2 ledges, 14 slats, 2 trestles (2 legs + stretcher each),
  // 2 long rails, the centre rail and its leg, the headboard panel and its 2 posts
  assert.equal(parts.length, 33);
  // A trestle's stretcher is cut to its legs' taper, so their bounding boxes
  // overlap; that pair is checked edge to edge below.
  const trestle = (label) =>
    / (left leg|right leg|stretcher)$/.test(label)
      ? label.replace(/ (left leg|right leg|stretcher)$/, "")
      : undefined;
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const [a, b] = [trestle(parts[i].label), trestle(parts[j].label)];
      if (a && a === b) continue;
      assert.ok(
        !overlap(parts[i], parts[j]),
        `${parts[i].label} overlaps ${parts[j].label}`,
      );
    }
  for (const name of ["Foot", "Head"]) {
    const r = find(parts, `${name} stretcher`);
    const leg = find(parts, `${name} left leg`);
    const t = (r.z - leg.z) / leg.h;
    const inside = (e) => e[0] + e[2] / 2;
    const end = (e) => e[0] - e[2] / 2;
    const { foot, top } = leg.frustum;
    assert.ok(near(end(r.frustum.top), inside(top)), name);
    assert.ok(
      near(
        end(r.frustum.foot),
        inside(foot) + t * (inside(top) - inside(foot)),
      ),
      name,
    );
  }
  // The frame is flat: every board's top at the frame top.
  for (const name of ["Foot", "Head", "Left", "Right"]) {
    const board = find(parts, `${name} frame board`);
    assert.ok(near(board.z + board.h, p.deckHeight), name);
  }
  // Owner's heights: 8 in clear under a 1 in frame; the slats are flush
  // with its top, so an 8 in mattress rests on the platform with its top at
  // 17 in, and the headboard panel runs from there to 42 in.
  assert.deepEqual(
    [l.frameZ, p.frame, p.mattressThickness, l.mattressTop, l.panelZ].map(
      inchText,
    ),
    ["8 in", "1 in", "8 in", "17 in", "17 in"],
  );
  const slat = find(parts, "Bed slat 1");
  assert.ok(near(slat.z + slat.h, p.deckHeight));
  assert.ok(l.stretcherClear >= 75);
  // Each slat ledge is fixed to its side board across a face, not an edge,
  // and carries the slat ends; also with a frame deeper than the slats.
  const ledgeHolds = (ps, bp) => {
    for (const side of ["Left", "Right"]) {
      const board = find(ps, `${side} frame board`);
      const ledge = find(ps, `${side} slat ledge`);
      const s1 = find(ps, "Bed slat 1");
      const xOverlap = (a, c) =>
        Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x);
      const zOverlap = (a, c) =>
        Math.min(a.z + a.h, c.z + c.h) - Math.max(a.z, c.z);
      const onFace =
        (near(ledge.z + ledge.h, board.z) && xOverlap(ledge, board) > 5) ||
        (zOverlap(ledge, board) > 5 &&
          (near(ledge.x, board.x + board.w) ||
            near(ledge.x + ledge.w, board.x)));
      assert.ok(onFace, `${side} ledge on its board (${bp.frame} mm frame)`);
      assert.ok(near(ledge.z + ledge.h, s1.z) && xOverlap(ledge, s1) > 5);
    }
  };
  ledgeHolds(parts, p);
  const deep = applyConceptPatch(FRAMEBED_SEED, { parameters: { frame: 55 } });
  ledgeHolds(conceptParts(deep), deep.parameters);
  const centre = find(parts, "Centre rail");
  const stretcher = find(parts, "Foot stretcher");
  assert.ok(near(centre.z, stretcher.z + stretcher.h));
  assert.ok(near(centre.z + centre.h, slat.z));
  assert.ok(near(centre.x + centre.w / 2, l.width / 2));
  const centreLeg = find(parts, "Centre support leg");
  assert.ok(near(centreLeg.z, 0) && near(centreLeg.h, centre.z));
  assert.ok(l.span < 1270);
  const rail = find(parts, "Left long rail");
  assert.ok(near(rail.z + rail.h, slat.z));
  // Legs: straight outside edge, tapering inside, set in from the ends and sides.
  const leg = find(parts, "Foot left leg");
  assert.ok(near(leg.x, p.legSide));
  assert.ok(near(leg.y, p.legInset));
  assert.ok(near(leg.frustum.foot[0] - leg.frustum.foot[2] / 2, p.legSide));
  assert.ok(leg.frustum.top[2] > leg.frustum.foot[2]);
  const head = find(parts, "Head right leg");
  assert.ok(near(head.y + head.d, l.length - p.legInset));
  // Headboard floats: posts from the frame top to the panel, leaning back.
  const panel = find(parts, "Headboard panel");
  const post = find(parts, "Headboard left post");
  assert.ok(near(panel.z + panel.h, p.height));
  assert.ok(near(post.z, p.deckHeight) && near(post.z + post.h, panel.z));
  assert.ok(panel.z - p.deckHeight > 150 && panel.z >= l.mattressTop - 1e-6);
  assert.ok(panel.frustum.top[1] > panel.frustum.foot[1]);
  assert.ok(post.frustum.top[1] > post.frustum.foot[1]);
  assert.ok(near(panel.y + panel.d, l.overallLength));
  assert.equal(costEstimate(FRAMEBED_SEED).drawers, 0);
  const prompt = renderPrompt(FRAMEBED_SEED);
  assert.match(prompt, /exactly two trestles/);
  assert.match(prompt, /exactly two slim square posts/);
  assert.match(prompt, /no dimensional accuracy claim\.$/);
});

test("frame bed: checks catch a headboard on the frame and inverted legs", () => {
  const issues = (patch) =>
    designIssues(applyConceptPatch(FRAMEBED_SEED, { parameters: patch }));
  assert.ok(
    issues({ headboardHeight: 700, height: 950 }).some((w) =>
      w.startsWith("Headboard panel reaches down"),
    ),
  );
  const low = issues({ headboardHeight: 700 });
  assert.ok(low.some((w) => w.startsWith("Headboard panel starts")));
  assert.ok(
    !isBlocked(
      applyConceptPatch(FRAMEBED_SEED, {
        parameters: { headboardHeight: 700 },
      }),
    ),
  );
  assert.ok(
    issues({ legFoot: 100 }).some((w) =>
      w.startsWith("Legs are wider at the floor"),
    ),
  );
  assert.ok(
    isBlocked(
      applyConceptPatch(FRAMEBED_SEED, {
        parameters: { headboardHeight: 700, height: 950 },
      }),
    ),
  );
  // A twin's slats span short enough for no advisory; the panel follows
  // the frame's width.
  assert.deepEqual(issues({ mattressWidth: 965.2, mattressLength: 1905 }), []);
});

test("slat bed seed: the queen Warwick's 64 x 86 x 37 in, parts don't collide", () => {
  assert.deepEqual(conceptErrors(SLATBED_SEED), []);
  assert.deepEqual(designIssues(SLATBED_SEED), []);
  const p = SLATBED_SEED.parameters;
  const l = slatbedLayout(p);
  assert.deepEqual(overallSize(SLATBED_SEED), {
    width: 1626,
    depth: 2184,
    height: 940,
  });
  assert.deepEqual(
    [l.width, l.overallLength, p.height, l.railZ, p.deckHeight].map(inchText),
    ["64 in", "86 in", "37 in", "10 in", "15 in"],
  );
  // A queen mattress fits the opening between the rails exactly.
  assert.ok(near(l.openW, p.mattressWidth) && near(l.openL, p.mattressLength));
  const parts = conceptParts(SLATBED_SEED);
  // 4 rails, 2 cleats, centre beam, 10 bed slats, 2 foot legs, 4 corner post
  // lengths, 2 centre post lengths, top rail, 10 headboard slats; no drawers
  assert.equal(parts.length, 36);
  // The slats run through notches in the centre post; nothing else touches.
  const through = (a, b) =>
    a.label === "Centre post (rails to top rail)" &&
    b.label.startsWith("Headboard slat");
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++)
      assert.ok(
        through(parts[i], parts[j]) || !overlap(parts[i], parts[j]),
        `${parts[i].label} overlaps ${parts[j].label}`,
      );
  for (const part of parts)
    assert.ok(part.x >= -1e-9 && part.x + part.w <= l.width + 1e-9, part.label);
  // Head posts: floor to headboard top, widest at the rails, leaning back above them.
  const lower = find(parts, "Left head post (floor to rails)");
  const upper = find(parts, "Left head post (rails to top)");
  assert.equal(lower.h + upper.h, p.height);
  assert.deepEqual(lower.frustum.top, upper.frustum.foot);
  assert.equal(lower.frustum.top[3], p.postDepth);
  assert.ok(near(lower.y + lower.d, l.length));
  assert.ok(near(upper.y + upper.d, l.overallLength));
  assert.ok(upper.frustum.top[1] > upper.frustum.foot[1]);
  // A third, thinner post at the centre, no deeper than the head rail at the rails.
  const centre = find(parts, "Centre post (rails to top rail)");
  assert.ok(centre.w < lower.w);
  assert.ok(near(centre.x + centre.w / 2, l.width / 2));
  assert.equal(centre.frustum.foot[3], p.rail);
  assert.equal(find(parts, "Centre post (floor to rails)").h, l.railZ);
  // Side rails stop at the posts; rail tops at 15 in.
  const rail = find(parts, "Left side rail");
  assert.ok(near(rail.y + rail.d, l.length - p.postDepth));
  assert.equal(rail.z + rail.h, p.deckHeight);
  // Foot legs: boards outside the side rails, set in from the foot, raked toward the head.
  const leg = find(parts, "Foot left leg");
  assert.equal(leg.x + leg.w, rail.x);
  assert.equal(leg.y, p.legInset);
  assert.equal(leg.h, p.deckHeight);
  assert.ok(leg.frustum.top[1] > leg.frustum.foot[1]);
  assert.ok(leg.frustum.top[3] > leg.frustum.foot[3]);
  // Cleats stay inside the rails.
  assert.ok(find(parts, "Left slat cleat").z >= l.railZ);
  // Headboard slats: one length post to post, stepping back with the lean,
  // under the top rail.
  const s1 = find(parts, "Headboard slat 1");
  const s10 = find(parts, "Headboard slat 10");
  assert.ok(near(s1.w, l.width - 2 * p.side));
  assert.ok(s10.y > s1.y);
  assert.ok(s10.z + s10.h < p.height - p.top);
  assert.ok(s1.frustum.top[1] < s1.frustum.foot[1]);
  assert.ok(l.slatGap > 6);
  assert.equal(costEstimate(SLATBED_SEED).drawers, 0);
  const prompt = renderPrompt(SLATBED_SEED);
  assert.match(prompt, /exactly 10 slim angled slats/);
  assert.match(prompt, /Exactly three flat board posts/);
  assert.match(prompt, /no drawers/);
  assert.match(prompt, /no dimensional accuracy claim\.$/);
});

test("panel bed seed: the queen Bosco, 64 in wide and 36 in tall, with two side tables", () => {
  assert.deepEqual(conceptErrors(PANELBED_SEED), []);
  assert.deepEqual(designIssues(PANELBED_SEED), []);
  const p = PANELBED_SEED.parameters;
  const l = panelbedLayout(p);
  assert.deepEqual(overallSize(PANELBED_SEED), {
    width: 2746,
    depth: 2241,
    height: 914,
  });
  assert.deepEqual(
    [l.boxW, p.height, l.railZ, p.deckHeight, l.overallLength].map(inchText),
    ["64 in", "36 in", "7 in", "13 1/2 in", "88 in"],
  );
  // A queen mattress drops into the box with 1/2 in to spare each way.
  assert.ok(near(l.openW - p.mattressWidth, 25.4));
  assert.ok(l.openL > p.mattressLength && l.openL < p.mattressLength + 40);
  // The mattress sits 4 in down inside the rails on the slats.
  assert.ok(near(p.deckHeight - (l.mattressTop - p.mattressThickness), 101.6));
  const parts = conceptParts(PANELBED_SEED);
  // Bed: 3 rails, 2 ledges, beam, centre leg, 12 slats, 2 trestles of 3,
  // headboard = 26. Each nightstand: 5 case panels, drawer front, 4 drawer
  // box parts, 2 trestles of 3 = 16.
  assert.equal(parts.length, 28 + 2 * 16);
  // A trestle's stretcher or apron is cut to its legs' lean, so their
  // bounding boxes overlap; those pairs are checked edge to edge below.
  const trestle = (label) =>
    / (left|right) leg$| stretcher$| apron$/.test(label)
      ? label.replace(/ (left leg|right leg|stretcher|apron)$/, "")
      : undefined;
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const [a, b] = [trestle(parts[i].label), trestle(parts[j].label)];
      if (a && a === b) continue;
      assert.ok(
        !overlap(parts[i], parts[j]),
        `${parts[i].label} overlaps ${parts[j].label}`,
      );
    }
  for (const part of parts)
    assert.ok(part.x >= -1e-9 && part.x + part.w <= l.width + 1e-9, part.label);
  // Each stretcher or apron meets its legs' inside edges, top and bottom.
  for (const [name, rail] of [
    ["Foot", "stretcher"],
    ["Head", "stretcher"],
    ["Left nightstand front", "apron"],
    ["Right nightstand back", "apron"],
  ]) {
    const r = find(parts, `${name} ${rail}`);
    for (const [side, sign] of [
      ["left", 1],
      ["right", -1],
    ]) {
      const leg = find(parts, `${name} ${side} leg`);
      const t = (r.z - leg.z) / leg.h;
      /** The leg's inside edge and the rail's end at the rail's bottom and top. */
      const inside = (e) => e[0] + (sign * e[2]) / 2;
      const end = (e) => e[0] - (sign * e[2]) / 2;
      const { foot, top } = leg.frustum;
      assert.ok(near(end(r.frustum.top), inside(top)), `${name} ${side}`);
      assert.ok(
        near(
          end(r.frustum.foot),
          inside(foot) + t * (inside(top) - inside(foot)),
        ),
        `${name} ${side}`,
      );
      assert.equal(r.frustum.foot[3], leg.frustum.foot[3]);
    }
  }
  // Nightstand base, from the nightstand listing's photos: board legs 3 3/4
  // in wide under the case tapering to 1 7/8 in at the floor, 1 1/2 in thick,
  // the outside edge raked out 10.5°, the foot still inside the case side; a
  // 2 1/4 in apron between each pair.
  const sLeg = find(parts, "Left nightstand front left leg");
  assert.deepEqual(
    [sLeg.frustum.top[2], sLeg.frustum.foot[2], sLeg.frustum.top[3]],
    [95.25, 47.625, 38.1],
  );
  const outer = (e) => e[0] - e[2] / 2;
  assert.ok(
    near(
      Math.atan((outer(sLeg.frustum.top) - outer(sLeg.frustum.foot)) / sLeg.h) *
        (180 / Math.PI),
      10.5,
    ),
  );
  assert.ok(near(outer(sLeg.frustum.top), 47.625));
  assert.ok(outer(sLeg.frustum.foot) > 0);
  assert.ok(l.standFootInset > 0);
  assert.equal(find(parts, "Left nightstand front apron").h, 57.15);
  // The bed keeps its own slimmer legs.
  assert.equal(find(parts, "Foot left leg").frustum.top[2], p.legTop);
  // Headboard: one panel between the side rails, from the rail underside to
  // 36 in, its face leaning 10° back and the blank thinning toward the top.
  const hb = find(parts, "Headboard panel");
  assert.ok(near(hb.w, l.openW - 2 * 44.45));
  // An upright stile at each end, 1 3/4 in wide, the same wedge as the
  // panel and flush with both of its faces; together they fill the span
  // between the side rails.
  const stL = find(parts, "Headboard left stile");
  const stR = find(parts, "Headboard right stile");
  assert.ok(near(stL.x, p.standWidth + p.standGap + p.rail));
  assert.ok(near(stL.x + stL.w, hb.x));
  assert.ok(near(hb.x + hb.w, stR.x));
  assert.ok(near(stL.w + hb.w + stR.w, l.openW));
  for (const st of [stL, stR]) {
    assert.ok(near(st.w, 44.45));
    assert.equal(st.z, hb.z);
    assert.equal(st.h, hb.h);
    for (const end of ["foot", "top"]) {
      assert.deepEqual(
        st.frustum[end].slice(1, 2),
        hb.frustum[end].slice(1, 2),
      );
      assert.equal(st.frustum[end][3], hb.frustum[end][3]);
    }
  }
  assert.equal(hb.z, l.railZ);
  assert.ok(near(hb.z + hb.h, p.height));
  assert.ok(near(hb.y, l.length - p.rail));
  assert.ok(near(hb.y + hb.d, l.overallLength));
  assert.equal(hb.frustum.foot[3], p.headboardFoot);
  assert.equal(hb.frustum.top[3], p.panel);
  const face = (e) => e[1] - e[3] / 2;
  assert.ok(
    near(
      (face(hb.frustum.top) - face(hb.frustum.foot)) / hb.h,
      Math.tan((10 * Math.PI) / 180),
    ),
  );
  // Side rails run the whole box; the rail tops are at 13 5/8 in.
  const rail = find(parts, "Left side rail");
  assert.equal(rail.x, l.x0);
  assert.ok(near(rail.y + rail.d, l.length));
  assert.equal(rail.z + rail.h, p.deckHeight);
  // Legs: under the rails, tapered, feet splayed out to the sides but inside
  // the rail faces; the head trestle stands under the headboard.
  const leg = find(parts, "Foot left leg");
  assert.equal(leg.h, l.railZ);
  assert.ok(near(leg.y, p.legInset));
  assert.ok(leg.frustum.foot[0] < leg.frustum.top[0]);
  assert.ok(leg.frustum.foot[2] < leg.frustum.top[2]);
  assert.ok(leg.x > l.x0);
  assert.ok(
    find(parts, "Foot right leg").frustum.foot[0] >
      find(parts, "Foot right leg").frustum.top[0],
  );
  assert.ok(near(find(parts, "Head stretcher").y, hb.y));
  assert.ok(near(find(parts, "Foot stretcher").z + p.stretcher, l.railZ));
  // Nightstands: 17 W x 18 D x 26 H in, the nightstand listing's size,
  // freestanding either side of the head, back in line with the back of the
  // headboard at the rails.
  const top = find(parts, "Left nightstand top");
  const right = find(parts, "Right nightstand top");
  assert.deepEqual(
    [p.standWidth, p.standDepth, p.standHeight].map((v) => v / 25.4),
    [17, 18, 26],
  );
  assert.deepEqual([top.w, top.d], [p.standWidth, p.standDepth]);
  assert.equal(top.x, 0);
  assert.ok(near(top.x + top.w + p.standGap, l.x0));
  assert.ok(near(right.x, l.x0 + l.boxW + p.standGap));
  assert.ok(near(right.x + right.w, l.width));
  assert.ok(near(top.z + top.h, p.standHeight));
  assert.ok(near(top.y + top.d, l.standBack));
  assert.ok(near(find(parts, "Left nightstand bottom").z, 179.3875));
  const front = find(parts, "Left nightstand drawer front");
  assert.ok(front.z - find(parts, "Left nightstand bottom").z > 200);
  assert.equal(costEstimate(PANELBED_SEED).drawers, 2);
  // Each nightstand back has a 1 3/4 in cable hole through it, centred across
  // the open shelf under the drawer and high in it, as the listing's photos
  // show: a closed mesh, less wood than the blank.
  const bottom = find(parts, "Left nightstand bottom");
  for (const side of ["Left", "Right"]) {
    const back = find(parts, `${side} nightstand back`);
    const { vertices, faces } = back.mesh;
    const ring = vertices.filter(
      ([x, y, z]) =>
        y === back.y &&
        x > back.x + 1 &&
        x < back.x + back.w - 1 &&
        z > back.z &&
        z < back.z + back.h,
    );
    assert.equal(ring.length, 24);
    const cx = back.x + back.w / 2;
    const cz = bottom.z + p.case + 0.72 * l.shelfH;
    for (const [x, , z] of ring)
      assert.ok(near(Math.hypot(x - cx, z - cz), 44.45 / 2));
    assert.ok(Math.max(...ring.map((v) => v[2])) < front.z);
    assert.ok(Math.min(...ring.map((v) => v[2])) > bottom.z + p.case);
    // Closed and consistently wound: every edge is met once by its reverse.
    const edges = new Map();
    for (const f of faces)
      f.forEach((i, k) => {
        const key = `${i}>${f[(k + 1) % f.length]}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      });
    for (const [key, count] of edges) {
      assert.equal(count, 1, key);
      assert.equal(edges.get(key.split(">").reverse().join(">")), 1, key);
    }
    // Every face fans from its first vertex without leaving the face: the
    // fan's triangles all turn the face's own way.
    for (const f of faces) {
      const n = faceNormal(vertices, f);
      for (let k = 1; k < f.length - 1; k++) {
        const t = faceNormal(vertices, [f[0], f[k], f[k + 1]]);
        const dot = t[0] * n[0] + t[1] * n[1] + t[2] * n[2];
        assert.ok(dot > -1e-9 * Math.hypot(...n) ** 2, f.join(" "));
      }
    }
    // A 24-sided hole: the blank less the polygon's prism.
    const prism = 12 * (44.45 / 2) ** 2 * Math.sin(Math.PI / 12) * back.d;
    assert.ok(near(partVolume(back), back.w * back.d * back.h - prism, 1e-3));
    assert.match(back.note, /1 3\/4 in cable hole/);
  }
  // Each drawer front has its finger notch cut through the top edge: 7 3/4 in
  // wide, 7/8 in deep, centred, ends rounded. Closed, fan-safe, less wood.
  for (const side of ["Left", "Right"]) {
    const df = find(parts, `${side} nightstand drawer front`);
    const { vertices, faces } = df.mesh;
    const topEdge = df.z + df.h;
    const low = vertices.filter(
      ([, y, z]) => y === df.y && z > df.z && z < topEdge,
    );
    assert.ok(near(Math.min(...low.map((v) => v[2])), topEdge - 22.225));
    const ends = vertices
      .filter(([, y, z]) => y === df.y && z === topEdge)
      .map((v) => v[0])
      .sort((a, b) => a - b);
    assert.equal(ends.length, 4);
    assert.ok(near(ends[2] - ends[1], 196.85));
    assert.ok(near(ends[1] - ends[0], ends[3] - ends[2]));
    const edges = new Map();
    for (const f of faces)
      f.forEach((i, k) => {
        const key = `${i}>${f[(k + 1) % f.length]}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      });
    for (const [key, count] of edges) {
      assert.equal(count, 1, key);
      assert.equal(edges.get(key.split(">").reverse().join(">")), 1, key);
    }
    for (const f of faces) {
      const n = faceNormal(vertices, f);
      for (let k = 1; k < f.length - 1; k++) {
        const t = faceNormal(vertices, [f[0], f[k], f[k + 1]]);
        const dot = t[0] * n[0] + t[1] * n[1] + t[2] * n[2];
        assert.ok(dot > -1e-9 * Math.hypot(...n) ** 2, f.join(" "));
      }
    }
    const blank = df.w * df.d * df.h;
    const cut = blank - partVolume(df);
    assert.ok(cut < 196.85 * 22.225 * df.d);
    assert.ok(cut > (196.85 - 2 * 22.225) * 22.225 * df.d);
    assert.match(df.note, /7 3\/4 x 7\/8 in finger notch/);
  }
  // A narrow nightstand keeps a plain front.
  const narrow = structuredClone(PANELBED_SEED);
  narrow.parameters.standWidth = 300;
  narrow.parameters.standGap = 100;
  const plainFront = find(conceptParts(narrow), "Left nightstand drawer front");
  if (plainFront.w < 196.85 + 50.8) {
    assert.equal(plainFront.mesh, undefined);
    assert.match(plainFront.note, /No finger notch/);
  } else assert.ok(plainFront.mesh);
  // The front elevation draws the hole, not the seams the face is split on.
  const lines = toDxf(PANELBED_SEED).split("0\nLINE\n").slice(1);
  const back = find(parts, "Left nightstand back");
  const mid = back.x + back.w / 2;
  const xs = lines.map((e) => [3, 9].map((i) => Number(e.split("\n")[i])));
  assert.deepEqual(
    xs.filter(([a, b]) => near(a, mid, 1e-3) && near(b, mid, 1e-3)),
    [],
  );
  assert.ok(xs.some(([a, b]) => Math.abs(a - mid) < 23 && a !== b));
  // A short open shelf leaves no room for the hole: a plain panel again.
  const short = structuredClone(PANELBED_SEED);
  short.parameters.standHeight = 480;
  assert.equal(panelbedLayout(short.parameters).cable, 0);
  const plain = find(conceptParts(short), "Left nightstand back");
  assert.equal(plain.mesh, undefined);
  assert.match(plain.note, /No cable hole/);
  assert.equal(l.cable, 44.45);
  const prompt = renderPrompt(PANELBED_SEED);
  assert.match(prompt, /round cable hole/);
  assert.match(prompt, /one solid flat wood panel/);
  assert.match(prompt, /Exactly four bed legs/);
  assert.match(prompt, /Exactly 2 matching freestanding nightstands/);
  assert.match(prompt, /no dimensional accuracy claim\.$/);
});

test("panel bed checks and options", () => {
  const patched = (patch) =>
    applyConceptPatch(PANELBED_SEED, { parameters: patch });
  const issue = (patch) => designIssues(patched(patch));
  assert.match(issue({ reveal: 20 })[0], /narrower than the mattress/);
  assert.match(issue({ deckHeight: 250 })[0], /Less than 100 mm clear/);
  assert.match(issue({ legFoot: 80 })[0], /wider at the floor/);
  assert.match(issue({ panel: 90 })[0], /thicker at the top/);
  assert.match(issue({ standHeight: 450 })[0], /too low for a drawer/);
  assert.match(issue({ standDepth: 300 })[0], /too shallow/);
  assert.ok(isBlocked(patched({ reveal: 20 })));
  // Splayed feet past the rails and a low headboard advise without blocking.
  const wide = patched({ legSplay: 20 });
  assert.match(designIssues(wide)[0], /^Leg feet reach/);
  assert.ok(!isBlocked(wide));
  const low = patched({ height: 700, mattressThickness: 400 });
  assert.match(designIssues(low).at(-1), /^Headboard rises only/);
  assert.ok(!isBlocked(low));
  assert.match(
    conceptErrors(patched({ stands: 1.5 })).join(" "),
    /whole number/,
  );
  // No nightstands: the bed alone is the listing's 64 in, at x = 0.
  const bare = patched({ stands: 0 });
  assert.deepEqual(designIssues(bare), []);
  assert.equal(conceptParts(bare).length, 28);
  assert.equal(overallSize(bare).width, 1626);
  assert.equal(costEstimate(bare).drawers, 0);
  assert.match(renderPrompt(bare), /No nightstands\./);
  // An upright headboard is deepest at the rails: the length follows its base.
  for (const tilt of [0, 2, 10, 20]) {
    const d = patched({ headboardTilt: tilt, stands: 0 });
    assert.equal(
      Math.round(panelbedLayout(d.parameters).overallLength),
      overallSize(d).depth,
      `tilt ${tilt}`,
    );
  }
  const thin = patched({ headboardTilt: 0, headboardFoot: 20, panel: 19 });
  assert.equal(
    Math.round(panelbedLayout(thin.parameters).overallLength),
    overallSize(thin).depth,
  );
  // One nightstand stands on the left.
  const one = patched({ stands: 1 });
  assert.equal(conceptParts(one).length, 28 + 16);
  assert.equal(
    find(conceptParts(one), "Left side rail").x,
    panelbedLayout(one.parameters).x0,
  );
  // A king keeps the same sections on a wider box.
  const king = patched({ mattressWidth: 1930 });
  assert.deepEqual(designIssues(king), []);
  assert.equal(inchText(panelbedLayout(king.parameters).boxW), "80 in");
  // Tapered parts export as lofts.
  assert.match(toCadQuery(PANELBED_SEED), /makeLoft/);
});

test("slat bed checks and options", () => {
  const issue = (patch) =>
    designIssues(applyConceptPatch(SLATBED_SEED, { parameters: patch }));
  const blocked = (patch) =>
    isBlocked(applyConceptPatch(SLATBED_SEED, { parameters: patch }));
  assert.match(
    issue({ slats: 20 }).join(" "),
    /Headboard slats are -?\d+ mm apart/,
  );
  assert.ok(blocked({ slats: 20 }));
  assert.ok(blocked({ deckHeight: 250, railHeight: 200 }));
  assert.ok(blocked({ postFoot: 200 }));
  assert.ok(blocked({ postTop: 40 }));
  assert.ok(blocked({ side: 60 }));
  assert.match(issue({ reveal: 20 }).join(" "), /Mattress opening is 1513 mm/);
  assert.match(issue({ railHeight: 100 }).join(" "), /Slat cleats hang below/);
  assert.ok(blocked({ drawers: 2, drawerWidth: 900 }));
  assert.ok(blocked({ legFoot: 150 }));
  // A thick mattress under a low headboard only advises.
  const low = { mattressThickness: 400, height: 800, slatRise: 0, slats: 6 };
  assert.match(issue(low).join(" "), /Headboard rises only/);
  assert.equal(blocked(low), false);
  // Upright headboard and plumb foot legs.
  const plain = applyConceptPatch(SLATBED_SEED, {
    parameters: { headboardTilt: 0, legSplay: 0 },
  });
  assert.deepEqual(designIssues(plain), []);
  assert.equal(conceptParts(plain).length, 36);
  assert.equal(overallSize(plain).depth, 2083);
  // Optional rolling storage drawers under the foot.
  const stored = applyConceptPatch(SLATBED_SEED, {
    parameters: { drawers: 2 },
  });
  assert.deepEqual(designIssues(stored), []);
  assert.equal(conceptParts(stored).length, 46);
  assert.equal(costEstimate(stored).drawers, 2);
  assert.match(renderPrompt(stored), /Exactly 2 low wooden storage boxes/);
  assert.match(renderPrompt(stored), /no dimensional accuracy claim\.$/);
  assert.doesNotMatch(renderPrompt(plain), /leans back about|raked so/);
  assert.equal(unitOf("headboardTilt"), "°");
  assert.equal(unitOf("legSplay"), "°");
  assert.match(toCadQuery(SLATBED_SEED), /makeLoft/);
});

test("bed prompt and form switching", () => {
  const prompt = renderPrompt(BED_SEED);
  assert.match(prompt, /platform bed with floating nightstands/);
  assert.match(prompt, /Exactly 2 floating nightstands/);
  assert.match(prompt, /63 in wide and 81 1\/2 in long/);
  assert.doesNotMatch(prompt, /rattan|leather|sled/i);
  assert.ok(prompt.length <= 1500);

  const switched = applyConceptPatch(APRON_SEED, {
    form: "bed",
    parameters: { mattressWidth: 1930 },
  });
  assert.equal(switched.form, "bed");
  assert.equal(switched.parameters.mattressWidth, 1930);
  assert.equal(switched.parameters.deckHeight, BED_SEED.parameters.deckHeight);
  assert.equal(switched.name, APRON_SEED.name);
  assert.deepEqual(conceptErrors(switched), []);
  assert.throws(
    () => applyConceptPatch(BED_SEED, { parameters: { width: 1200 } }),
    /Unknown parameter "width"/,
  );
  // A king mattress needs a wider headboard to carry the nightstands.
  assert.match(designIssues(switched).join(" "), /overhang the headboard/);
  assert.equal(
    isBlocked(
      applyConceptPatch(switched, { parameters: { headboardWidth: 3200 } }),
    ),
    false,
  );
});

/* ------------------------------ MCP server ------------------------------ */

const serverPath = fileURLToPath(
  new URL("../scripts/furniture-studio-mcp.mjs", import.meta.url),
);

function startServer(dir) {
  const child = spawn(process.execPath, [serverPath], {
    env: { ...process.env, FURNITURE_STUDIO_DIR: dir },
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
  const request = (method, params) =>
    new Promise((resolve) => {
      const id = nextId++;
      waiting.set(id, resolve);
      child.stdin.write(
        `${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
      );
    });
  const call = async (name, args = {}) => {
    const res = await request("tools/call", { name, arguments: args });
    return res.result;
  };
  return { child, request, call };
}

test("MCP server lists tools and saves, revises and exports a concept", async () => {
  const dir = mkdtempSync(join(tmpdir(), "furniture-studio-"));
  const s = startServer(dir);
  try {
    const init = await s.request("initialize", {
      protocolVersion: "2024-11-05",
    });
    assert.equal(init.result.serverInfo.name, "moderncre8ve-furniture-studio");
    const list = await s.request("tools/list", {});
    const names = list.result.tools.map((t) => t.name);
    for (const n of [
      "get_design_template",
      "list_concepts",
      "get_concept",
      "save_concept",
      "evaluate_concept",
      "get_cut_list",
      "export_concept",
      "build_render_prompt",
    ])
      assert.ok(names.includes(n), n);

    const evaluated = await s.call("evaluate_concept", {
      parameters: { width: 1500 },
    });
    assert.ok(!evaluated.isError);
    assert.match(evaluated.structuredContent.warnings.join(" "), /Knee/);

    const created = await s.call("save_concept", {
      name: "Walnut vanity",
      wood: "Black walnut",
    });
    const id = created.structuredContent.id;
    assert.equal(created.structuredContent.revision, 1);

    const stale = await s.call("save_concept", {
      id,
      expectedRevision: 0,
      parameters: { width: 1800 },
    });
    assert.equal(stale.isError, true);
    assert.match(stale.content[0].text, /revision 1/);

    const revised = await s.call("save_concept", {
      id,
      expectedRevision: 1,
      parameters: { width: 1800 },
    });
    assert.equal(revised.structuredContent.revision, 2);

    const bad = await s.call("save_concept", {
      id,
      parameters: { width: 9999 },
    });
    assert.equal(bad.isError, true);
    const typo = await s.call("save_concept", {
      id,
      parameters: { widht: 1900 },
    });
    assert.equal(typo.isError, true);
    assert.match(typo.content[0].text, /Unknown parameter/);

    const got = await s.call("get_concept", { id, revision: 1 });
    assert.equal(got.structuredContent.document.parameters.width, 1727);
    assert.equal(got.structuredContent.document.wood, "Black walnut");

    const listed = await s.call("list_concepts");
    assert.equal(listed.structuredContent.concepts[0].latestRevision, 2);

    const exported = await s.call("export_concept", {
      id,
      formats: ["csv", "dxf", "scad"],
    });
    const files = exported.structuredContent.files;
    assert.equal(files.length, 3);
    assert.match(readFileSync(files[0].path, "utf8"), /^"Part"/);
    assert.ok(files.every((f) => f.path.startsWith(dir)));

    const template = await s.call("get_design_template");
    assert.deepEqual(Object.keys(template.structuredContent.forms), [
      "cabinet",
      "apron",
      "bed",
      "faceted",
      "credenza",
      "slatbed",
      "panelbed",
      "framebed",
    ]);
    const queen = await s.call("save_concept", {
      form: "framebed",
      name: "Queen Mansfield",
      parameters: { mattressWidth: 1524 },
    });
    assert.ok(!queen.isError, queen.content[0].text);
    assert.equal(queen.structuredContent.derived.form, "framebed");
    assert.equal(queen.structuredContent.derived.frameMm.width, 1752.6);
    assert.equal(
      queen.structuredContent.derived.mattressOpeningMm.width,
      1536.7,
    );
    const bosco = await s.call("save_concept", {
      form: "panelbed",
      name: "King Bosco, one side table",
      parameters: { mattressWidth: 1930, stands: 1 },
    });
    assert.ok(!bosco.isError, bosco.content[0].text);
    assert.equal(bosco.structuredContent.derived.form, "panelbed");
    assert.equal(bosco.structuredContent.derived.bedMm.width, 2031.6);
    assert.equal(bosco.structuredContent.derived.nightstands.count, 1);
    assert.equal(bosco.structuredContent.derived.clearUnderRailsMm, 177.8);
    const king = await s.call("save_concept", {
      form: "slatbed",
      name: "King Warwick",
      parameters: { mattressWidth: 1930 },
    });
    assert.ok(!king.isError, king.content[0].text);
    assert.equal(king.structuredContent.derived.form, "slatbed");
    assert.equal(king.structuredContent.derived.overallMm.width, 2032);
    assert.equal(king.structuredContent.derived.frameMm.width, 1980.8);
    assert.equal(king.structuredContent.derived.headboardSlats.count, 10);
    assert.equal(king.structuredContent.derived.clearUnderRailsMm, 254);
    const credenza = await s.call("save_concept", {
      form: "credenza",
      name: "Six-door credenza",
      parameters: { width: 2400, doors: 6 },
    });
    assert.ok(!credenza.isError, credenza.content[0].text);
    assert.equal(credenza.structuredContent.derived.form, "credenza");
    assert.deepEqual(credenza.structuredContent.derived.drawerBays, [
      false,
      false,
      true,
      true,
      false,
      false,
    ]);
    assert.equal(credenza.structuredContent.derived.drawerCount, 6);
    assert.equal(template.structuredContent.forms.bed.parameters.length, 24);

    const bed = await s.call("save_concept", {
      form: "bed",
      name: "King bed",
      parameters: { mattressWidth: 1930, headboardWidth: 3200 },
    });
    assert.ok(!bed.isError, bed.content[0].text);
    assert.equal(bed.structuredContent.document.form, "bed");
    assert.equal(bed.structuredContent.derived.form, "bed");
    assert.deepEqual(bed.structuredContent.derived.frameMm, {
      width: 2010,
      length: 2072,
    });
    assert.equal(bed.structuredContent.derived.mattressTopMm, 580);
    const overhang = await s.call("save_concept", {
      id: bed.structuredContent.id,
      parameters: { headboardWidth: 2600 },
    });
    assert.equal(overhang.isError, true);
    assert.match(overhang.content[0].text, /overhang the headboard/);
    const bedPrompt = await s.call("build_render_prompt", {
      id: bed.structuredContent.id,
    });
    assert.match(bedPrompt.structuredContent.prompt, /floating nightstands/);
    const bedPack = await s.call("get_build_pack", {
      id: bed.structuredContent.id,
    });
    assert.ok(!bedPack.isError, bedPack.content[0].text);
    assert.deepEqual(
      bedPack.structuredContent.drawers.map((d) => d.label),
      ["Left nightstand drawer", "Right nightstand drawer"],
    );
    const bedSeedPack = await s.call("get_build_pack", { form: "bed" });
    assert.equal(bedSeedPack.structuredContent.source, "bed seed");
    const apronSeedPack = await s.call("get_build_pack", {});
    assert.equal(apronSeedPack.structuredContent.source, "apron seed");

    const apron = await s.call("save_concept", {
      form: "apron",
      name: "Slab vanity",
      parameters: { width: 1000 },
    });
    assert.ok(!apron.isError, apron.content[0].text);
    assert.equal(apron.structuredContent.document.form, "apron");
    assert.equal(apron.structuredContent.document.cane, "None");
    assert.equal(apron.structuredContent.derived.form, "apron");
    const wrongKey = await s.call("save_concept", {
      id: apron.structuredContent.id,
      parameters: { leftDrawers: 3 },
    });
    assert.equal(wrongKey.isError, true);

    const converted = await s.call("save_concept", {
      id,
      expectedRevision: 2,
      form: "apron",
      parameters: { width: 1200 },
    });
    assert.ok(!converted.isError, converted.content[0].text);
    assert.equal(converted.structuredContent.revision, 3);
    assert.equal(converted.structuredContent.document.wood, "Black walnut");
    assert.equal(converted.structuredContent.document.parameters.width, 1200);
    const apronPrompt = await s.call("build_render_prompt", { id });
    assert.match(apronPrompt.structuredContent.prompt, /slab-side/);

    const traversal = await s.call("get_concept", { id: "../../etc" });
    assert.equal(traversal.isError, true);

    const prompt = await s.call("build_render_prompt", { id, revision: 2 });
    assert.match(prompt.structuredContent.prompt, /71 in wide/);
  } finally {
    s.child.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("import_concept continues a committed concept's lineage", async () => {
  const dir = mkdtempSync(join(tmpdir(), "furniture-studio-import-"));
  const committed = fileURLToPath(
    new URL(
      "../docs/furniture-studio/concepts/slab-side-vanity-42x20-5-blum-2026-12-05/concept-r3.json",
      import.meta.url,
    ),
  );
  const exported = JSON.parse(readFileSync(committed, "utf8"));
  const s = startServer(dir);
  try {
    const restored = await s.call("import_concept", { path: committed });
    assert.ok(!restored.isError, restored.content[0].text);
    assert.equal(restored.structuredContent.id, exported.id);
    assert.equal(restored.structuredContent.revision, 3);
    assert.equal(restored.structuredContent.imported, "restored");
    assert.deepEqual(
      restored.structuredContent.document.checks,
      exported.document.checks,
    );

    const got = await s.call("get_concept", { id: exported.id });
    assert.equal(got.structuredContent.revision, 3);

    const next = await s.call("save_concept", {
      id: exported.id,
      expectedRevision: 3,
      brief: "Continued after import.",
    });
    assert.ok(!next.isError, next.content[0].text);
    assert.equal(next.structuredContent.id, exported.id);
    assert.equal(next.structuredContent.revision, 4);

    // A second import of the same id never overwrites the store.
    const again = await s.call("import_concept", { path: committed });
    assert.equal(again.isError, true);
    assert.match(again.content[0].text, /already in this store.*revision 4/);

    // as_new keeps the old behaviour: a fresh id at revision 1, checks cleared.
    const copy = await s.call("import_concept", {
      path: committed,
      as_new: true,
    });
    assert.ok(!copy.isError, copy.content[0].text);
    assert.notEqual(copy.structuredContent.id, exported.id);
    assert.match(copy.structuredContent.id, /-[0-9a-f]{8}$/);
    assert.equal(copy.structuredContent.revision, 1);
    assert.equal(copy.structuredContent.imported, "new");
    assert.deepEqual(copy.structuredContent.document.checks, {});

    // An export with no id (a fresh /ops/design draft) is also a new concept.
    const draftPath = join(dir, "draft.json");
    writeFileSync(
      draftPath,
      JSON.stringify({ ...exported, id: "", revision: 0 }),
    );
    const draft = await s.call("import_concept", { path: draftPath });
    assert.ok(!draft.isError, draft.content[0].text);
    assert.notEqual(draft.structuredContent.id, exported.id);
    assert.equal(draft.structuredContent.revision, 1);

    const listed = await s.call("list_concepts");
    const lineage = listed.structuredContent.concepts.find(
      (c) => c.id === exported.id,
    );
    assert.equal(lineage.latestRevision, 4);
  } finally {
    s.child.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("concurrent saves from the same revision never both land", async () => {
  const dir = mkdtempSync(join(tmpdir(), "furniture-studio-race-"));
  const a = startServer(dir);
  const b = startServer(dir);
  try {
    const created = await a.call("save_concept", { name: "Race vanity" });
    const id = created.structuredContent.id;
    for (let round = 1; round <= 20; round++) {
      const [ra, rb] = await Promise.all([
        a.call("save_concept", {
          id,
          expectedRevision: round,
          parameters: { width: 1700 + round },
        }),
        b.call("save_concept", {
          id,
          expectedRevision: round,
          parameters: { depth: 600 + round },
        }),
      ]);
      const wins = [ra, rb].filter((r) => !r.isError);
      assert.equal(wins.length, 1, `round ${round}: exactly one save lands`);
      assert.equal(wins[0].structuredContent.revision, round + 1);
    }
    const latest = await a.call("get_concept", { id });
    assert.equal(latest.structuredContent.revision, 21);
  } finally {
    a.child.kill();
    b.child.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("apron: an older save keeps its front overhang and side-mount runners", () => {
  const old = structuredClone(APRON_SEED);
  delete old.parameters.frontOverhang;
  delete old.parameters.undermount;
  delete old.parameters.trayRows;
  delete old.parameters.trayCols;
  old.parameters.overhang = 30;
  const up = upgradeConcept(old);
  assert.equal(up.parameters.frontOverhang, 30);
  assert.equal(up.parameters.undermount, 0);
  assert.equal(up.parameters.trayRows, 0);
  assert.equal(up.parameters.trayCols, 0);
  assert.deepEqual(conceptErrors(up), []);
  assert.equal(upgradeConcept(up), up);
});

test("apron: the front overhang is separate from the ends", () => {
  const flushFront = applyConceptPatch(APRON_SEED, {
    parameters: { frontOverhang: 0 },
  });
  const seed = apronLayout(APRON_SEED.parameters);
  const l = apronLayout(flushFront.parameters);
  // Ends unchanged: same knee span. Front flush: 15 mm more inside depth.
  assert.equal(l.span, seed.span);
  assert.equal(l.insideDepth, seed.insideDepth + 15);
  const side = conceptParts(flushFront).find(
    (x) => x.label === "Left slab side",
  );
  assert.equal(side.x, 15);
  assert.equal(side.y, 0);
  assert.equal(side.d, flushFront.parameters.depth);
});

test("apron: undermount runners size the box from Blum's table", () => {
  const at = (depth, extra = {}) =>
    applyConceptPatch(APRON_SEED, {
      parameters: { depth, frontOverhang: 0, undermount: 1, ...extra },
    });
  // 525 − 2 × 20 = 485 inside: the 457 mm (18 in) drawer needs 480.
  const d = at(525);
  const l = apronLayout(d.parameters);
  assert.equal(l.runner.drawer, 457);
  assert.equal(l.boxD, 457);
  assert.equal(l.spareDepth, 5);
  // Inside drawer width = opening − 42: 15 mm study sides leave 12 mm.
  assert.equal(l.boxAllowance, 12);
  // 14 mm under the box and 7 mm over it.
  assert.equal(l.boxLift, 14);
  assert.equal(l.boxH, l.openingH - 21);
  assert.deepEqual(designIssues(d), []);
  const side = conceptParts(d).find((x) => x.label === "Drawer 1 box side");
  assert.equal(side.d, 457);
  assert.equal(side.z, l.deckZ + d.parameters.rail + 14);

  // 519 inside is one size down; 0.7 mm spare is flagged but not blocking.
  assert.equal(apronLayout(at(519).parameters).runner.drawer, 381);
  const tight = at(520.7);
  assert.match(
    designIssues(tight).join(" "),
    /^Undermount runner fit is tight: 480.7 mm/,
  );
  assert.equal(isBlocked(tight), false);

  // Too shallow for the shortest runner blocks exports.
  const shallow = at(380, { rail: 30, frontOverhang: 60 });
  assert.match(
    designIssues(shallow).join(" "),
    /too shallow for undermount runners/,
  );
  assert.equal(isBlocked(shallow), true);

  // The locking devices need 170 mm inside the box (opening − 42), stricter
  // than the generic box check: a 180 mm opening leaves 138 mm and blocks.
  const narrow = applyConceptPatch(APRON_SEED, {
    parameters: { width: 1000, leadShare: 80, undermount: 1 },
  });
  assert.equal(
    Math.round(
      Math.min(...apronLayout(narrow.parameters).openings.map((o) => o.w)),
    ),
    180,
  );
  assert.match(
    designIssues(narrow).join(" "),
    /too narrow inside for undermount runners: 138 mm inside, and the locking devices need 170 mm/,
  );
  assert.equal(isBlocked(narrow), true);
  // The same piece on side-mount slides passes the generic check.
  assert.deepEqual(
    designIssues(applyConceptPatch(narrow, { parameters: { undermount: 0 } })),
    [],
  );
  // Exactly 170 mm inside (a 212 mm opening) is allowed. With two drawers at an
  // 80 % lead share the narrow opening takes a fifth of any added width.
  const edge = at(525, { width: 1000, leadShare: 80 });
  const edgeW = Math.min(
    ...apronLayout(edge.parameters).openings.map((o) => o.w),
  );
  const fit = applyConceptPatch(edge, {
    parameters: { width: edge.parameters.width + (212 - edgeW) / 0.2 },
  });
  assert.equal(
    Math.round(
      Math.min(...apronLayout(fit.parameters).openings.map((o) => o.w)) * 1000,
    ) / 1000,
    212,
  );
  assert.deepEqual(designIssues(fit), []);
  assert.equal(undermountFit(265.9), null);
  assert.equal(undermountFit(266).drawer, 229);
});

test("apron: a divider tray in every drawer, advisory when the grid is too fine", () => {
  const vanity = applyConceptPatch(APRON_SEED, {
    parameters: { depth: 523.875, frontOverhang: 0, undermount: 1 },
  });
  assert.equal(apronLayout(vanity.parameters).tray, null);
  const base = conceptParts(vanity).length;
  const d = applyConceptPatch(vanity, {
    parameters: { trayRows: 2, trayCols: 3 },
  });
  assert.deepEqual(designIssues(d), []);
  const parts = conceptParts(d);
  // Per drawer: bottom, 2 front / back, 2 sides, 1 cross and 2 long dividers.
  assert.equal(parts.length, base + 2 * 8);
  const p = d.parameters;
  for (const part of parts) {
    assert.ok(part.x >= 0 && part.x + part.w <= p.width + 1e-9, part.label);
    assert.ok(part.y >= 0 && part.y + part.d <= p.depth + 1e-9, part.label);
  }
  // Each tray sits inside its drawer box, on the box bottom.
  for (const n of ["Drawer 1", "Drawer 2 (lead)"]) {
    const sides = parts.filter((x) => x.label === `${n} box side`);
    const bottom = parts.find((x) => x.label === `${n} bottom`);
    for (const t of parts.filter((x) => x.label.startsWith(`${n} tray`))) {
      assert.ok(t.x >= sides[0].x + sides[0].w - 1e-9, t.label);
      assert.ok(t.x + t.w <= sides[1].x + 1e-9, t.label);
      assert.ok(t.z >= bottom.z + bottom.h - 1e-9, t.label);
      assert.ok(t.z + t.h <= sides[0].z + sides[0].h + 1e-9, t.label);
    }
  }
  // Six columns in a narrow side drawer (3 drawers, side-mount) make
  // compartments under 1 1/2 in: advice, not a block.
  const fine = applyConceptPatch(vanity, {
    parameters: { drawers: 3, undermount: 0, trayRows: 2, trayCols: 6 },
  });
  const issues = designIssues(fine);
  assert.ok(issues.some((w) => /divider tray compartment/.test(w)));
  assert.ok(!isBlocked(fine));
  // Either count at 0 means no tray.
  assert.equal(
    conceptParts(applyConceptPatch(d, { parameters: { trayCols: 0 } })).length,
    base,
  );
});

test("bed forms: every seed uses a standard US mattress, odd sizes get an advisory", () => {
  assert.deepEqual(
    MATTRESS_SIZES.map(([name, w, l]) => [
      name,
      +(w / 25.4).toFixed(6),
      +(l / 25.4).toFixed(6),
    ]),
    [
      ["Twin", 38, 75],
      ["Twin XL", 38, 80],
      ["Full", 54, 75],
      ["Queen", 60, 80],
      ["King", 76, 80],
      ["California king", 72, 84],
    ],
  );
  const beds = FORM_KEYS.map((form) => seedFor(form)).filter(isBedForm);
  assert.equal(beds.length, 4);
  for (const seed of beds) {
    assert.ok(mattressSizeOf(seed.parameters), formOf(seed));
    const [, , min] = fieldsFor(seed).find(([k]) => k === "mattressWidth");
    assert.ok(min <= 965.2, `${formOf(seed)} allows a twin`);
    const odd = applyConceptPatch(seed, {
      parameters: { mattressWidth: 1600 },
    });
    const warning = designIssues(odd).find((w) =>
      w.startsWith("Mattress is not"),
    );
    assert.ok(warning, formOf(seed));
    assert.ok(isAdvisory(warning));
  }
  assert.ok(!isBedForm(seedFor("apron")));
});
