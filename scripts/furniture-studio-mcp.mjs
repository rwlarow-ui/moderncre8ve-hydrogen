#!/usr/bin/env node

/**
 * Furniture Studio MCP server (stdio, newline-delimited JSON-RPC).
 *
 * Design-aware tools over the parametric model in
 * app/utils/furniture-studio.js: template + ranges, saved revisions, design
 * checks, cut list / materials / cost, CAD study exports (CSV, DXF, OpenSCAD,
 * CadQuery → STEP), photoreal render prompts, and for the apron and bed forms a shop
 * build pack (lettered cut list, nested ply / luan sheets, printable cut
 * sheet, CNC DXF, GLB, and STEP / STL through CadQuery when it's installed).
 *
 * Storage is local files, no Shopify or network access:
 *   $FURNITURE_STUDIO_DIR (default ~/.moderncre8ve/furniture-studio)
 *     concepts/<id>/r<N>.json   immutable revisions
 *     exports/<id>/r<N>/…       generated files
 *     exports/<id>/r<N>/build-pack/…  build pack files
 *
 * Render prompts are returned, never sent: image generation (Adobe Firefly,
 * fal…) can spend credits, so the calling agent runs it only on the user's
 * explicit go-ahead.
 */

import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BUILD_PACK_NOTICE,
  BUILD_PACK_SPEC,
  buildAssembly,
  buildPack,
  buildPackUnavailable,
  cncDxfFiles,
  cutListRows,
  frac16,
  in3,
  toAssemblyJson,
  toCutListCsv,
  toGlb,
} from "../app/utils/furniture-build-pack.js";
import { toBuildPackHtml } from "../app/utils/furniture-build-pack-sheets.js";
import {
  applyConceptPatch,
  apronLayout,
  bedLayout,
  bedLegs,
  COST_FIELDS,
  conceptErrors,
  conceptParts,
  costEstimate,
  credenzaLayout,
  DESIGN_PAGE_URL,
  designIssues,
  EXPORT_FORMATS,
  EXPORT_NOTICE,
  exportStem,
  FORM_KEYS,
  FORMS,
  facetedLayout,
  formOf,
  framebedLayout,
  GATES,
  isBedForm,
  isBlocked,
  MATERIAL_FIELDS,
  MATTRESS_SIZES,
  materialSchedule,
  mattressSizeOf,
  overallSize,
  panelbedLayout,
  renderPrompt,
  seedFor,
  slatbedLayout,
  UNDERMOUNT,
  unitOf,
  upgradeConcept,
} from "../app/utils/furniture-studio.js";

const serverInfo = { name: "moderncre8ve-furniture-studio", version: "1.0.0" };

// Outside any checkout, so worktree cleanup never deletes saved concepts.
const ROOT = resolve(
  process.env.FURNITURE_STUDIO_DIR ||
    join(homedir(), ".moderncre8ve", "furniture-studio"),
);
const CONCEPTS = join(ROOT, "concepts");
const EXPORTS = join(ROOT, "exports");
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}$/;
const MAX_IMPORT_BYTES = 100_000;
const STEP_SCRIPT = join(
  dirname(fileURLToPath(import.meta.url)),
  "furniture-studio-export-step.py",
);
// A Python with CadQuery; a venv's python can be named here.
const PYTHON = process.env.FURNITURE_STUDIO_PYTHON || "python3";
const BUILD_PACK_NOTE =
  "Shop numbers in inches (exact to 0.001 and nearest 1/16). Carcass and drawer fronts from 3/4 ply, drawer boxes 1/2 in solid wood with 1/4 in luan bottoms. Check the slide maker's drawing and the actual sheet thickness before cutting.";

const LIMITS =
  "Concept study only: rectangular blanks stand in for sculpted sleds and profiles, rattan is an aperture panel and leather a flat blank. Joinery, radii, wood movement, cane retention, runner machining, hardware holes, loads and tolerances are unresolved. Material rows are net sizes; costs are editable allowances that do not scale with size.";

/* ------------------------------- schemas -------------------------------- */

/**
 * One flat schema over every form's parameters. Keys shared by both forms
 * get the widest range here; the model enforces each form's own range and
 * rejects keys that don't belong to the concept's form.
 */
function parameterProperties() {
  const props = {};
  for (const form of FORM_KEYS) {
    const { fields, integerFields } = FORMS[form];
    for (const [key, label, min, max] of fields) {
      const range = `${form} ${min}–${max}`;
      const prev = props[key];
      props[key] = prev
        ? {
            ...prev,
            minimum: Math.min(prev.minimum, min),
            maximum: Math.max(prev.maximum, max),
            description: `${prev.description}, ${range}`,
          }
        : {
            type: integerFields.includes(key) ? "integer" : "number",
            minimum: min,
            maximum: max,
            description: `${label} (${range}`,
          };
    }
  }
  for (const p of Object.values(props)) p.description += ")";
  return props;
}

const parameterSchema = {
  type: "object",
  description:
    "Any subset of the parameters of the concept's form, in mm (drawer, door, bay, facet and shelf counts are whole numbers, and the apron's undermount is 0 or 1 and trayRows / trayCols are whole numbers, 0 for no divider tray; legSplay and headboardTilt are degrees). Each form (cabinet, apron, bed, faceted, credenza, slatbed, panelbed, framebed) has its own parameter set; get_design_template lists them.",
  properties: parameterProperties(),
  additionalProperties: false,
};

const costSchema = {
  type: "object",
  description:
    "Any subset of the USD cost allowances (contingency is a percent).",
  properties: Object.fromEntries(
    COST_FIELDS.map(([key, label]) => [
      key,
      { type: "number", minimum: 0, maximum: 100000, description: label },
    ]),
  ),
  additionalProperties: false,
};

const checksSchema = {
  type: "object",
  description:
    "Prototype review gates to mark true/false. Any design edit in the same call clears earlier checks first.",
  properties: Object.fromEntries(
    GATES.map(([key, label]) => [key, { type: "boolean", description: label }]),
  ),
  additionalProperties: false,
};

const patchProperties = {
  form: {
    type: "string",
    enum: FORM_KEYS,
    description:
      "Template form: cabinet (left tower, right case, sled bases), apron (slab-side desk with apron drawers) or bed (platform bed with a wall-hung headboard panel and two floating nightstands). Switching form on an existing concept resets parameters to that form's seed values before applying any parameters given in the same call.",
  },
  name: { type: "string", maxLength: 140 },
  brief: { type: "string", maxLength: 4000, description: "Design intent" },
  ...Object.fromEntries(
    MATERIAL_FIELDS.map(([key, label]) => [
      key,
      { type: "string", maxLength: 4000, description: label },
    ]),
  ),
  parameters: parameterSchema,
  costs: costSchema,
  checks: checksSchema,
};

const ref = {
  id: { type: "string", description: "Saved concept id (from list_concepts)." },
  revision: {
    type: "integer",
    minimum: 1,
    description: "Revision number; defaults to the latest.",
  },
};

const TOOLS = [
  {
    name: "get_design_template",
    description:
      "Describe the parametric furniture template and its eight forms: cabinet (asymmetric vanity / desk: left drawer tower, right drawer case, bridge worktop, rear shelf, sled bases), apron (slab-side desk: top on two full-height side panels, side-by-side drawers in an apron, open knee space) and bed (platform bed: rail box on splayed legs sized from the mattress, deck flush with the rails, wall-hung headboard panel carrying two one-drawer floating nightstands) and faceted (tall cabinet on a stand of two tapered slab ends, handle-free doors carved into triangular facets — each door part carries a closed mesh of planar faces — adjustable shelves) and credenza (long low case behind full-overlay slab doors, one bay per door holding interior drawers or adjustable shelves, on four tapered board legs that lean out toward the ends; the seed is the Haven credenza, 72 x 20 x 36 in) and slatbed (rail-box platform bed on bed slats, a leaning louvred headboard of full-width angled slats on three full-height board posts, raked board legs outside the rails near the foot, optional rolling storage drawers under the foot; the seed is the queen Warwick bed, 64 x 86 x 37 in) and panelbed (rail-box bed on bed slats with a solid headboard panel that leans back and thins toward the top, a splayed-leg trestle at the head and the foot, and 0 to 2 freestanding one-drawer nightstands on their own wide tapered board legs; the seed is the queen Bosco bed with its two side tables, bed 64 in wide and 36 in tall) and framebed (flat frame of wide boards around the mattress on bed slats, two tapered-leg trestles set in from the head and the foot, a solid headboard panel held clear above the frame on two square posts, leaning back; the seed is the king Mansfield bed, 85 in wide, 42 in tall). Returns each form's parameters with label and mm range and its seed concept, material and cost fields, the 10 prototype review gates, the design brief link and the export limits. Call this first.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_concepts",
    description:
      "List saved furniture concepts with their latest revision, name and update time.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_concept",
    description:
      "Read a saved concept revision with its design warnings, whether exports are blocked, and the cost estimate.",
    inputSchema: { type: "object", properties: ref, required: ["id"] },
  },
  {
    name: "save_concept",
    description:
      "Create a concept or save the next immutable revision of one. Without id, starts from the seed of the given form (cabinet by default) or from fromId, and applies the given fields. With id, applies the fields to its latest revision; pass expectedRevision to refuse the save if someone else saved first. Rejected when values are out of range or the geometry collides (advisory warnings are allowed: knee room, and a bed's nightstand-top and headboard heights). Design edits clear review checks.",
    inputSchema: {
      type: "object",
      properties: {
        id: ref.id,
        expectedRevision: {
          type: "integer",
          minimum: 0,
          description:
            "The revision you edited from; the save fails if the latest differs.",
        },
        fromId: {
          type: "string",
          description:
            "New concept only: copy this saved concept's latest revision instead of the seed.",
        },
        ...patchProperties,
      },
    },
  },
  {
    name: "evaluate_concept",
    description:
      "Dry-run a design change without saving: applies the fields to a saved concept (or the seed of the given form) and returns validation errors, design warnings, whether exports would be blocked, key derived dimensions (knee opening / clearance, drawer front sizes; for a bed the frame size, mattress top and nightstand drawer), part count and cost estimate.",
    inputSchema: {
      type: "object",
      properties: { ...ref, ...patchProperties },
    },
  },
  {
    name: "get_cut_list",
    description:
      "Net component schedule for a saved concept (or the seed when id is omitted): every part with position and W × D × H mm, per-material totals, oak board feet and the cost breakdown. Net sizes only; add joinery, machining and yield allowances before buying stock.",
    inputSchema: {
      type: "object",
      properties: {
        ...ref,
        material: {
          type: "string",
          enum: ["oak", "drawer", "cane", "leather"],
          description: "Only list parts of this material.",
        },
      },
    },
  },
  {
    name: "export_concept",
    description: `Write CAD / build-study files for a saved revision and return their paths. Formats: json (portable revision, importable in /ops/design), csv (materials schedule), dxf (front elevation, mm), scad (OpenSCAD study solids), cadquery (Python that writes a STEP assembly when run in a CadQuery environment), prompt (render prompt). Refused while the geometry collides. ${LIMITS}`,
    inputSchema: {
      type: "object",
      properties: {
        ...ref,
        formats: {
          type: "array",
          items: { type: "string", enum: Object.keys(EXPORT_FORMATS) },
          description: "Defaults to all formats.",
        },
      },
      required: ["id"],
    },
  },
  {
    name: "build_render_prompt",
    description:
      "Build a photorealistic concept-render prompt (4:3, three-quarter front view) from a saved revision or the seed. This tool does NOT generate an image. Image tools (Adobe Firefly, fal) may spend credits: ask the user before sending the prompt to one, and review drawer count, proportions and materials of the result against the cut list, since prompts do not lock geometry.",
    inputSchema: { type: "object", properties: ref },
  },
  {
    name: "import_concept",
    description:
      "Load a JSON export (from /ops/design or export_concept, e.g. a committed docs/furniture-studio/concepts/<id>/concept-r<N>.json). When the export carries an id and revision, the concept is restored under that same id and revision, review checks included, so the next save_concept with that id writes revision N+1 of the same lineage. That is how to continue an existing idea. If the id is already in the store this fails instead of overwriting: continue it with save_concept, or pass as_new. With as_new: true, or for an export with no id (a fresh /ops/design draft), it is saved as a new concept with a new id at revision 1 and review checks cleared.",
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "Absolute path to the .json export (under 100 KB).",
        },
        as_new: {
          type: "boolean",
          description:
            "Import as a separate new concept (new id, revision 1, checks cleared) instead of restoring the export's id and revision. Defaults to false.",
        },
      },
      required: ["path"],
    },
  },
  {
    name: "get_build_pack",
    description: `Shop build pack for an apron- or bed-form concept (saved revision, or that form's seed when id is omitted: form "apron" by default, or "bed"): each drawer box sized from its opening with the side-mount slide fit (1/2 in clearance each side, longest standard slide 10–22 in that fits) or, for an apron concept with undermount = 1, the Blum TANDEM 563H undermount fit (inside drawer width = opening − 42 mm, longest 9–21 in drawer whose minimum inside depth fits, 1/2 in bottom recess), the lettered cut list (inches exact + nearest 1/16, mm, material, grain, sheet), the guillotine nest of the 3/4 ply on 48 × 96 sheets and the 1/4 luan bottoms on 24 × 48, with crosscut order and offcuts. An apron concept with trayRows and trayCols both above 0 adds a lift-out divider tray in every drawer (1/4 in face ply on 24 × 48 panels: bottom, walls and a half-lapped divider grid, 1/16 in clear inside the box, at most 2 in tall). For a saved concept it also writes the printable cut sheet (HTML, Letter landscape) and the cut list CSV under exports/<id>/r<N>/build-pack/. The bed adds solid-wood stock (rails, spine, cleats, leg blanks, French cleat). Cabinet- and faceted-form concepts have no build pack. ${BUILD_PACK_NOTE}`,
    inputSchema: {
      type: "object",
      properties: {
        ...ref,
        form: {
          type: "string",
          enum: ["apron", "bed"],
          description:
            "Seed to use when id is omitted; defaults to apron. Ignored with id.",
        },
      },
    },
  },
  {
    name: "export_cnc_dxf",
    description:
      "Write CNC DXF files (R12 ASCII, inches, $INSUNITS 1) for a saved apron or bed concept: one per nested 3/4 ply sheet and one for the luan bottoms. X runs along the sheet length (face grain). Layers: SHEET_DO_NOT_CUT (sheet outline), CUT_PROFILE_OUTSIDE (closed polylines at NET part size; set the outside offset in CAM), LABELS_DO_NOT_CUT (part letters and sizes). Returns the paths under exports/<id>/r<N>/build-pack/.",
    inputSchema: { type: "object", properties: ref, required: ["id"] },
  },
  {
    name: "export_3d",
    description:
      'Write a 3D model of a saved apron or bed concept\'s build: GLB (always; carcass, drawer boxes and placeholder slides named "…_purchased"), the named-box JSON (mm, X left-right, Y front-back, Z up), and STEP AP214 + STL when a local Python has CadQuery (runs scripts/furniture-studio-export-step.py; set FURNITURE_STUDIO_PYTHON to use a venv). Without CadQuery, returns how to install it instead of failing.',
    inputSchema: {
      type: "object",
      properties: {
        ...ref,
        formats: {
          type: "array",
          items: { type: "string", enum: ["glb", "json", "step", "stl"] },
          description: "Defaults to all four.",
        },
      },
      required: ["id"],
    },
  },
];

/* ------------------------------- storage -------------------------------- */

function conceptDir(id) {
  if (typeof id !== "string" || !ID_PATTERN.test(id))
    throw new ToolError("id must be lowercase letters, digits and dashes.");
  return join(CONCEPTS, id);
}

function revisionsOf(id) {
  const dir = conceptDir(id);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((f) => /^r(\d+)\.json$/.exec(f)?.[1])
    .filter(Boolean)
    .map(Number)
    .sort((a, b) => a - b);
}

function readRevision(id, revision) {
  const revisions = revisionsOf(id);
  if (!revisions.length) throw new ToolError(`No concept with id ${id}.`);
  const n = revision ?? revisions.at(-1);
  if (!revisions.includes(n))
    throw new ToolError(
      `Concept ${id} has no revision ${n}. Latest is ${revisions.at(-1)}.`,
    );
  const record = JSON.parse(
    readFileSync(join(conceptDir(id), `r${n}.json`), "utf8"),
  );
  // Older bed saves predate the leg taper / splay parameters.
  record.document = upgradeConcept(record.document);
  return { ...record, latestRevision: revisions.at(-1) };
}

/**
 * Writes revision `baseRevision + 1`, the one after the revision the caller
 * read. The exclusive "wx" create is the compare-and-swap: if another save
 * already took that number, this one fails instead of landing on top of it.
 */
function writeRevision(id, baseRevision, document, note) {
  const dir = conceptDir(id);
  mkdirSync(dir, { recursive: true });
  const revision = baseRevision + 1;
  const record = {
    id,
    revision,
    savedAt: new Date().toISOString(),
    note: note || "",
    document,
  };
  try {
    writeFileSync(
      join(dir, `r${revision}.json`),
      JSON.stringify(record, null, 2),
      { flag: "wx" },
    );
  } catch (error) {
    if (error?.code === "EEXIST")
      throw new ToolError(
        `Concept ${id} was saved by someone else as revision ${revision} while you edited revision ${baseRevision}. Read it again before saving.`,
      );
    throw error;
  }
  return record;
}

/* -------------------------------- tools --------------------------------- */

class ToolError extends Error {}

function pickPatch(args) {
  const patch = {};
  for (const key of [
    "form",
    "name",
    "brief",
    "wood",
    "finish",
    "cane",
    "leather",
    "parameters",
    "costs",
    "checks",
  ])
    if (args[key] !== undefined) patch[key] = args[key];
  return patch;
}

function summary(document) {
  const p = document.parameters;
  const valid = conceptErrors(document).length === 0;
  return {
    valid,
    errors: conceptErrors(document),
    warnings: valid ? designIssues(document) : [],
    exportsBlocked: isBlocked(document),
    derived: valid
      ? {
          ...derived(document),
          ...(isBedForm(document)
            ? { mattressSize: mattressSizeOf(p) ?? "custom" }
            : {}),
        }
      : null,
    estimateUsd: valid ? costEstimate(document) : null,
    reviewChecks: `${GATES.filter(([k]) => document.checks?.[k]).length} of ${GATES.length}`,
  };
}

function derived(document) {
  const p = document.parameters;
  if (formOf(document) === "bed") {
    const l = bedLayout(p);
    return {
      form: "bed",
      frameMm: { width: round(l.width), length: round(l.length) },
      overallMm: overallSize(document),
      mattressTopMm: round(l.mattressTop),
      underRailClearanceMm: round(l.railZ),
      legs: bedLegs(p).map((g) => ({
        label: g.label,
        splayDeg: g.splay,
        axisLengthMm: round(g.axis),
        footOffsetMm: round(g.run),
      })),
      headboardNeededWidthMm: round(l.neededHeadboard),
      nightstandDrawerFrontMm: {
        width: round(l.openingW - 2 * p.gap),
        height: round(l.openingH - 2 * p.gap),
      },
      nightstandDrawerBoxMm: {
        width: round(l.boxW),
        height: round(l.boxH),
        depth: round(l.boxD),
      },
      partCount: conceptParts(document).length,
    };
  }
  if (formOf(document) === "framebed") {
    const l = framebedLayout(p);
    return {
      form: "framebed",
      overallMm: overallSize(document),
      frameMm: { width: round(l.width), length: round(l.length) },
      frameTopMm: round(p.deckHeight),
      clearUnderFrameMm: round(l.frameZ),
      clearUnderStretchersMm: round(l.stretcherClear),
      mattressTopMm: round(l.mattressTop),
      mattressOpeningMm: { width: round(l.openW), length: round(l.openL) },
      headboard: {
        panelBottomMm: round(l.panelZ),
        clearAboveFrameMm: round(l.postH),
      },
      slatSpanMm: round(l.span),
      partCount: conceptParts(document).length,
    };
  }
  if (formOf(document) === "panelbed") {
    const l = panelbedLayout(p);
    return {
      form: "panelbed",
      overallMm: overallSize(document),
      bedMm: { width: round(l.boxW), length: round(l.overallLength) },
      frameMm: { width: round(l.boxW), length: round(l.length) },
      clearUnderRailsMm: round(l.railZ),
      mattressTopMm: round(l.mattressTop),
      mattressOpeningMm: { width: round(l.openW), length: round(l.openL) },
      nightstands: {
        count: l.stands,
        caseHeightMm: round(l.caseH),
        openShelfHeightMm: round(l.shelfH),
      },
      partCount: conceptParts(document).length,
    };
  }
  if (formOf(document) === "slatbed") {
    const l = slatbedLayout(p);
    return {
      form: "slatbed",
      overallMm: overallSize(document),
      frameMm: { width: round(l.boxW), length: round(l.length) },
      clearUnderRailsMm: round(l.railZ),
      mattressTopMm: round(l.mattressTop),
      headboardSlats: {
        count: p.slats,
        lengthMm: round(l.slatW),
        gapMm: round(l.slatGap),
      },
      storageDrawers: p.drawers,
      partCount: conceptParts(document).length,
    };
  }
  if (formOf(document) === "credenza") {
    const l = credenzaLayout(p);
    return {
      form: "credenza",
      overallMm: overallSize(document),
      caseMm: { height: round(l.caseH), depth: round(l.caseD) },
      doorMm: { width: round(l.doorW), height: round(l.doorH) },
      bayWidthMm: round(l.bayW),
      drawerBays: l.drawerBay,
      drawerCount: l.drawerCount,
      drawerBoxMm: {
        width: round(l.boxW),
        height: round(l.boxH),
        depth: round(l.boxD),
      },
      shelfPitchMm: round(l.shelfPitch),
      legFootInsetMm: round(l.footInset),
      baseRailSpanMm: round(l.railSpan),
      partCount: conceptParts(document).length,
    };
  }
  if (formOf(document) === "faceted") {
    const l = facetedLayout(p);
    return {
      form: "faceted",
      overallMm: overallSize(document),
      caseMm: { height: round(l.caseH), depth: round(l.caseD) },
      doorMm: { width: round(l.doorW), height: round(l.doorH) },
      facetColumnWidthMm: round(l.facetW),
      shelfPitchMm: round(l.shelfPitch),
      partCount: conceptParts(document).length,
    };
  }
  if (formOf(document) === "apron") {
    const l = apronLayout(p);
    return {
      form: "apron",
      kneeClearanceMm: round(l.kneeClearance),
      kneeWidthMm: round(l.span),
      drawerOpeningWidthsMm: l.openings.map((o) => round(o.w)),
      drawerFrontHeightMm: round(l.openingH - 2 * p.gap),
      drawerBoxMm: { height: round(l.boxH), depth: round(l.boxD) },
      insideDepthMm: round(l.insideDepth),
      runners: l.undermount ? "undermount" : "side-mount",
      ...(l.runner
        ? {
            undermountDrawerLengthMm: l.runner.drawer,
            undermountMinInsideDepthMm: l.runner.minDepth,
            undermountSpareDepthMm: round(l.spareDepth),
          }
        : {}),
      dividerTray: l.tray
        ? `${l.tray.rows} rows × ${l.tray.cols} columns, one lift-out 1/4 in ply tray per drawer (get_build_pack sizes it)`
        : "none",
      partCount: conceptParts(document).length,
    };
  }
  return {
    form: "cabinet",
    kneeOpeningMm: p.width - p.leftWidth - p.rightWidth,
    leftDrawerFrontMm: round(
      (p.height +
        p.towerRise -
        p.base -
        2 * p.wall -
        (p.leftDrawers + 1) * p.gap) /
        p.leftDrawers,
    ),
    rightDrawerFrontMm: round(
      (p.rightCase - 2 * p.wall - (p.rightDrawers + 1) * p.gap) /
        p.rightDrawers,
    ),
    partCount: conceptParts(document).length,
  };
}

const round = (n) => Math.round(n * 10) / 10;

function baseDocument(args) {
  if (args.id) return readRevision(args.id, args.revision).document;
  return seedFor(args.form ?? "cabinet");
}

/* ------------------------------ build pack ------------------------------- */

function requirePack(document) {
  const reasons = buildPackUnavailable(document);
  if (reasons.length) throw new ToolError(reasons.join(" "));
}

function buildPackDir(id, revision) {
  const dir = join(EXPORTS, id, `r${revision}`, "build-pack");
  mkdirSync(dir, { recursive: true });
  return dir;
}

function packSummary(document) {
  const pack = buildPack(document);
  const f = pack.fit;
  return {
    notice: BUILD_PACK_NOTICE,
    units: "inches (mm columns included)",
    note: BUILD_PACK_NOTE,
    overallIn: {
      width: in3(pack.overall.width),
      depth: in3(pack.overall.depth),
      height: in3(pack.overall.height),
    },
    drawers: f.drawers.map((b) => ({
      drawer: b.index + 1,
      label: b.label,
      lead: b.lead,
      openingIn: `${frac16(b.openingWidth)} × ${frac16(b.openingHeight)}`,
      boxIn: `${frac16(b.boxWidth)} W × ${b.boxDepth} D × ${frac16(b.boxHeight)} H`,
      box: {
        width: in3(b.boxWidth),
        depth: b.boxDepth,
        height: b.boxHeight,
      },
      bottomIn: `${frac16(b.bottom.width)} × ${frac16(b.bottom.depth)}`,
    })),
    slide: {
      lengthIn: f.slide,
      type: f.kind,
      ...(f.runner
        ? {
            runner: UNDERMOUNT.name,
            drawerLengthMm: f.runner.drawer,
            minInsideDepthMm: f.runner.minDepth,
            bottomRecessIn: in3(f.grooveUp),
            boxAboveFloorIn: in3(f.lift),
          }
        : {}),
      clearanceEachSideIn: in3(f.clearance),
      insideDepthIn: in3(f.insideDepth),
      spareDepthIn: in3(f.spareDepth),
      spareDepth: frac16(f.spareDepth),
    },
    cutList: cutListRows(pack),
    sheets: pack.sheets.map((s) => ({
      label: s.label,
      material: s.material,
      crosscutsIn: s.strips.map((st) => frac16(st.length)),
      cutOrder: s.cuts,
      offcutsIn: s.offcuts.map(
        (o) => `${frac16(o.length)} × ${frac16(o.width)} (${o.where})`,
      ),
      parts: s.placements.map((pl) => ({
        letter: pl.letter,
        x: in3(pl.x),
        y: in3(pl.y),
        length: in3(pl.length),
        width: in3(pl.width),
      })),
    })),
    solidStock: {
      section: `${frac16(BUILD_PACK_SPEC.boxSide)} × ${frac16(f.boxHeight)} in`,
      netRunIn: in3(pack.solidLinearInches),
    },
    notes: pack.notes,
  };
}

/** True when PYTHON can import CadQuery (checked once per server). */
let cadqueryOk;
function hasCadQuery() {
  if (cadqueryOk === undefined) {
    const r = spawnSync(PYTHON, ["-c", "import cadquery"], {
      timeout: 60_000,
      stdio: "ignore",
    });
    cadqueryOk = r.status === 0;
  }
  return cadqueryOk;
}

function getBuildPack(args) {
  const document = baseDocument({
    ...args,
    form: args.id ? undefined : args.form === "bed" ? "bed" : "apron",
  });
  requirePack(document);
  const result = packSummary(document);
  if (!args.id) return { source: `${formOf(document)} seed`, ...result };
  const r = readRevision(args.id, args.revision);
  const dir = buildPackDir(args.id, r.revision);
  const stem = exportStem(r.document, r.revision);
  const files = [
    {
      kind: "cut-sheet",
      path: join(dir, `${stem}-cut-sheet.html`),
      text: toBuildPackHtml(r.document, { revision: r.revision }),
    },
    {
      kind: "cut-list",
      path: join(dir, `${stem}-cut-list.csv`),
      text: toCutListCsv(r.document),
    },
  ];
  for (const file of files) writeFileSync(file.path, file.text);
  return {
    id: args.id,
    revision: r.revision,
    files: files.map(({ kind, path }) => ({ kind, path })),
    printing:
      "Open the cut sheet in a browser and print Letter landscape at 100% (one page per sheet).",
    ...result,
  };
}

function exportCncDxf(args) {
  const r = readRevision(args.id, args.revision);
  requirePack(r.document);
  const dir = buildPackDir(args.id, r.revision);
  const stem = exportStem(r.document, r.revision);
  const files = cncDxfFiles(r.document).map((f) => {
    const path = join(dir, `${stem}-${f.name}`);
    writeFileSync(path, f.text);
    return { sheet: f.label, path };
  });
  return {
    id: args.id,
    revision: r.revision,
    files,
    format:
      "DXF R12 (AC1009), inches ($INSUNITS 1), X along the sheet length (face grain), origin at the sheet corner.",
    layers: {
      SHEET_DO_NOT_CUT: "sheet outline",
      CUT_PROFILE_OUTSIDE:
        "closed polylines at NET part size; apply the outside tool offset in CAM",
      LABELS_DO_NOT_CUT: "part letters and sizes",
    },
    note: BUILD_PACK_NOTE,
  };
}

function export3d(args) {
  const r = readRevision(args.id, args.revision);
  requirePack(r.document);
  const formats = args.formats?.length
    ? args.formats
    : ["glb", "json", "step", "stl"];
  const dir = buildPackDir(args.id, r.revision);
  const stem = exportStem(r.document, r.revision);
  const boxes = buildAssembly(r.document);
  const files = [];
  const jsonPath = join(dir, `${stem}-assembly.json`);
  const wantsCad = formats.includes("step") || formats.includes("stl");
  if (formats.includes("json") || wantsCad) {
    writeFileSync(jsonPath, toAssemblyJson(r.document));
    if (formats.includes("json"))
      files.push({ format: "json", path: jsonPath });
  }
  if (formats.includes("glb")) {
    const path = join(dir, `${stem}.glb`);
    writeFileSync(path, toGlb(boxes, r.document.name));
    files.push({ format: "glb", path });
  }
  let cad = null;
  if (wantsCad) {
    const stepPath = join(dir, `${stem}.step`);
    const stlPath = join(dir, `${stem}.stl`);
    const command = `${PYTHON} ${STEP_SCRIPT} ${jsonPath} ${stepPath} ${stlPath}`;
    if (!hasCadQuery()) {
      cad = {
        available: false,
        message: `STEP / STL need CadQuery, which ${PYTHON} can't import. Install it (pip install cadquery, ideally in a venv) and set FURNITURE_STUDIO_PYTHON to that python, or run the script yourself: ${command}`,
      };
    } else {
      const run = spawnSync(
        PYTHON,
        [
          STEP_SCRIPT,
          jsonPath,
          stepPath,
          ...(formats.includes("stl") ? [stlPath] : []),
        ],
        { encoding: "utf8", timeout: 300_000 },
      );
      if (run.status !== 0)
        throw new ToolError(
          `STEP export failed: ${(run.stderr || run.error?.message || "").trim().slice(-800)}`,
        );
      cad = {
        available: true,
        result: JSON.parse(run.stdout.trim().split("\n").at(-1)),
      };
      if (formats.includes("step"))
        files.push({ format: "step", path: stepPath });
      if (formats.includes("stl")) files.push({ format: "stl", path: stlPath });
    }
  }
  return {
    id: args.id,
    revision: r.revision,
    files,
    solids: boxes.length,
    purchased: boxes.filter((b) => b.name.endsWith("_purchased")).length,
    axes: "mm; model X left-right, Y front-back, Z up. GLB is metres, Y up, front facing +Z.",
    ...(cad ? { cad } : {}),
  };
}

const BUILD_PACK_TOOLS = {
  get_build_pack: getBuildPack,
  export_cnc_dxf: exportCncDxf,
  export_3d: export3d,
};

async function callTool(name, args) {
  if (Object.hasOwn(BUILD_PACK_TOOLS, name))
    return BUILD_PACK_TOOLS[name](args);
  switch (name) {
    case "get_design_template":
      return {
        template:
          "Parametric furniture with five forms: cabinet and apron vanity / desks, a platform bed, a faceted-front tall cabinet, a credenza on a splayed leg base and a slat-headboard platform bed. A concept without form is a cabinet.",
        units: "mm (angles in degrees, see each parameter's unit), USD",
        forms: Object.fromEntries(
          FORM_KEYS.map((form) => {
            const seed = seedFor(form);
            const { label, description, fields, integerFields } = FORMS[form];
            return [
              form,
              {
                label,
                description,
                parameters: fields.map(([key, l, min, max]) => ({
                  key,
                  label: l,
                  min,
                  max,
                  unit: integerFields.includes(key) ? "count" : unitOf(key),
                  integer: integerFields.includes(key),
                  seed: seed.parameters[key],
                })),
                seed,
              },
            ];
          }),
        ),
        materials: MATERIAL_FIELDS.map(([key, label]) => ({ key, label })),
        costs: COST_FIELDS.map(([key, label]) => ({ key, label })),
        mattressSizesMm: MATTRESS_SIZES.map(([name, width, length]) => ({
          name,
          width,
          length,
        })),
        reviewGates: GATES.map(([key, label]) => ({ key, label })),
        designBrief: DESIGN_PAGE_URL,
        exportFormats: Object.keys(EXPORT_FORMATS),
        buildPack:
          "Apron and bed forms: get_build_pack, export_cnc_dxf, export_3d.",
        limits: LIMITS,
        storage: ROOT,
      };

    case "list_concepts": {
      if (!existsSync(CONCEPTS)) return { concepts: [], storage: ROOT };
      const concepts = readdirSync(CONCEPTS)
        .filter((id) => ID_PATTERN.test(id) && revisionsOf(id).length)
        .map((id) => {
          const r = readRevision(id);
          return {
            id,
            name: r.document.name,
            latestRevision: r.revision,
            savedAt: r.savedAt,
          };
        })
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      return { concepts, storage: ROOT };
    }

    case "get_concept": {
      const r = readRevision(args.id, args.revision);
      return { ...r, ...summary(r.document) };
    }

    case "evaluate_concept": {
      const document = applyConceptPatch(baseDocument(args), pickPatch(args));
      return { document, ...summary(document) };
    }

    case "save_concept": {
      let id = args.id;
      let base;
      let baseRevision = 0;
      if (id) {
        const latest = readRevision(id);
        if (
          args.expectedRevision !== undefined &&
          args.expectedRevision !== latest.revision
        )
          throw new ToolError(
            `Concept ${id} is at revision ${latest.revision}, not ${args.expectedRevision}. Read it again before saving.`,
          );
        base = latest.document;
        baseRevision = latest.revision;
      } else {
        base = args.fromId
          ? readRevision(args.fromId).document
          : seedFor(args.form ?? "cabinet");
        id = `${exportStem({ name: args.name || base.name })
          .replace(/-r0$/, "")
          .slice(0, 60)}-${randomUUID().slice(0, 8)}`;
        if (!args.name && args.fromId) base.name = `${base.name} (copy)`;
      }
      const document = applyConceptPatch(base, pickPatch(args));
      const s = summary(document);
      if (!s.valid) throw new ToolError(`Not saved. ${s.errors.join(" ")}`);
      if (s.exportsBlocked)
        throw new ToolError(
          `Not saved: geometry collides. ${s.warnings.join(" ")}`,
        );
      const record = writeRevision(id, baseRevision, document);
      return { ...record, ...s };
    }

    case "get_cut_list": {
      const document = baseDocument(args);
      if (isBlocked(document))
        throw new ToolError(
          "This concept's geometry collides; fix it before using the cut list.",
        );
      const parts = conceptParts(document).filter(
        (p) => !args.material || p.material === args.material,
      );
      return {
        notice: EXPORT_NOTICE,
        parts: parts.map((p) => ({
          ...p,
          x: round(p.x),
          y: round(p.y),
          z: round(p.z),
          w: round(p.w),
          d: round(p.d),
          h: round(p.h),
        })),
        schedule: materialSchedule(document),
        estimateUsd: costEstimate(document),
        costNote:
          "Illustrative repeat-unit budget from editable allowances. Excludes mirror, freight, taxes, tooling and profit. Replace with a maker's quote.",
      };
    }

    case "export_concept": {
      const r = readRevision(args.id, args.revision);
      if (isBlocked(r.document))
        throw new ToolError(
          `Geometry collides; fix before exporting. ${designIssues(r.document).join(" ")}`,
        );
      const formats = args.formats?.length
        ? args.formats
        : Object.keys(EXPORT_FORMATS);
      const dir = join(EXPORTS, args.id, `r${r.revision}`);
      mkdirSync(dir, { recursive: true });
      const stem = exportStem(r.document, r.revision);
      const files = formats.map((format) => {
        const spec = EXPORT_FORMATS[format];
        if (!spec) throw new ToolError(`Unknown format ${format}.`);
        const [ext, mimeType, build] = spec;
        const path = join(dir, `${stem}.${ext}`);
        writeFileSync(
          path,
          build(r.document, { id: args.id, revision: r.revision }),
        );
        return { format, path, mimeType };
      });
      return {
        id: args.id,
        revision: r.revision,
        files,
        notice: EXPORT_NOTICE,
        limits: LIMITS,
      };
    }

    case "build_render_prompt": {
      const document = baseDocument(args);
      return {
        prompt: renderPrompt(document),
        aspectRatio: "4:3",
        source: args.id
          ? {
              id: args.id,
              revision: args.revision ?? readRevision(args.id).revision,
            }
          : "seed",
        guidance:
          "Not sent anywhere. Ask the user before passing this to an image generator (it may use credits). Prompts do not lock geometry: check drawer counts, proportions and materials of any result against get_cut_list.",
      };
    }

    case "import_concept": {
      const path = resolve(String(args.path || ""));
      if (!existsSync(path) || statSync(path).size > MAX_IMPORT_BYTES)
        throw new ToolError("path must be an existing JSON file under 100 KB.");
      let data;
      try {
        data = JSON.parse(readFileSync(path, "utf8"));
      } catch {
        throw new ToolError("File is not valid JSON.");
      }
      const keep =
        !args.as_new &&
        typeof data?.id === "string" &&
        data.id !== "" &&
        Number.isInteger(data?.revision) &&
        data.revision > 0;
      const document = upgradeConcept({
        ...data?.document,
        checks: keep ? (data?.document?.checks ?? {}) : {},
      });
      const errors = conceptErrors(document);
      if (errors.length)
        throw new ToolError(`Not a valid concept export. ${errors.join(" ")}`);
      if (keep) {
        // Restore the exported lineage so the next save_concept is N+1 of the
        // same id instead of a second lineage (ADR-0013 F1).
        const existing = revisionsOf(data.id);
        if (existing.length)
          throw new ToolError(
            `Concept ${data.id} is already in this store (latest revision ${existing.at(-1)}). Continue it with save_concept { id: "${data.id}" }, or pass as_new: true to import a separate copy.`,
          );
        const record = writeRevision(
          data.id,
          data.revision - 1,
          document,
          `Imported from ${path}`,
        );
        return { ...record, imported: "restored", ...summary(document) };
      }
      const id = `${exportStem(document).replace(/-r0$/, "").slice(0, 60)}-${randomUUID().slice(0, 8)}`;
      const record = writeRevision(id, 0, document, `Imported from ${path}`);
      return { ...record, imported: "new", ...summary(document) };
    }

    default:
      throw new ToolError(`Unknown tool: ${name}`);
  }
}

/* ------------------------------ transport ------------------------------- */

let negotiatedProtocolVersion = "2024-11-05";
let buffer = Buffer.alloc(0);

process.stdin.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, Buffer.from(chunk)]);
  consumeMessages();
});
process.stdin.on("end", () => process.exit(0));

function consumeMessages() {
  while (true) {
    const newlineIndex = buffer.indexOf("\n");
    if (newlineIndex === -1) return;
    const line = buffer.slice(0, newlineIndex).toString("utf8").trim();
    buffer = buffer.slice(newlineIndex + 1);
    if (!line) continue;
    handleMessage(line).catch((error) => {
      writeError(
        null,
        -32603,
        error instanceof Error ? error.message : "Unknown error",
      );
    });
  }
}

async function handleMessage(payload) {
  const message = JSON.parse(payload);
  if (!message.method || message.method.startsWith("notifications/")) return;

  if (message.method === "initialize") {
    negotiatedProtocolVersion =
      message.params?.protocolVersion || negotiatedProtocolVersion;
    writeResponse(message.id, {
      protocolVersion: negotiatedProtocolVersion,
      capabilities: { tools: {} },
      serverInfo,
    });
    return;
  }

  if (message.method === "ping") {
    writeResponse(message.id, {});
    return;
  }

  if (message.method === "tools/list") {
    writeResponse(message.id, { tools: TOOLS });
    return;
  }

  if (message.method === "tools/call") {
    const { name, arguments: args = {} } = message.params || {};
    try {
      const result = await callTool(name, args);
      writeResponse(message.id, {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      });
    } catch (error) {
      // Tool failures go back to the model as a result it can act on.
      writeResponse(message.id, {
        content: [
          {
            type: "text",
            text: error instanceof Error ? error.message : String(error),
          },
        ],
        isError: true,
      });
    }
    return;
  }

  writeError(message.id, -32601, `Method not found: ${message.method}`);
}

function writeResponse(id, result) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);
}

function writeError(id, code, message) {
  process.stdout.write(
    `${JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } })}\n`,
  );
}
