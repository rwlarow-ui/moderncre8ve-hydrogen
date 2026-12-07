import { useEffect, useMemo, useState } from "react";
import {
  OpsCard,
  OpsField,
  OpsNotice,
  OpsSectionHeading,
  opsInputClass,
  opsTextLinkClass,
} from "~/components/ops/ops-shell";
import { cn } from "~/utils/cn";
import {
  BUILD_PACK_SPEC,
  buildAssembly,
  buildPack,
  buildPackUnavailable,
  cncDxfFiles,
  cutListRows,
  frac16,
  MM_PER_IN,
  parseLength,
  toAssemblyJson,
  toCutListCsv,
  toGlb,
} from "~/utils/furniture-build-pack";
import {
  buildPackPages,
  toBuildPackHtml,
} from "~/utils/furniture-build-pack-sheets";
import {
  applyConceptPatch,
  bedLayout,
  COST_FIELDS,
  cloneSeed,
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
  faceNormal,
  facetedLayout,
  fieldsFor,
  formOf,
  GATES,
  integerFieldsFor,
  isBlocked,
  MATERIAL_FIELDS,
  materialSchedule,
  overallSize,
  panelbedLayout,
  partMesh,
  renderPrompt,
  seedFor,
  slatbedLayout,
  unitOf,
  upgradeConcept,
} from "~/utils/furniture-studio";

/* ---------------------------------------------------------------------------
   Furniture Studio: parametric workbench for prototype concepts. Ported from
   the retired ChatGPT-hosted hub's /design tab. Drafts live in this browser
   (localStorage) and move between people and the furniture-studio MCP server
   as JSON exports; there is no server-side store yet.
--------------------------------------------------------------------------- */

type Concept = ReturnType<typeof cloneSeed>;
type Part = ReturnType<typeof conceptParts>[number];
type ParamKey = Parameters<typeof unitOf>[0];
/** Stored draft / JSON export shape (untrusted until conceptErrors passes). */
type ConceptFile = { document?: Concept; revision?: number };
type Tab = "design" | "materials" | "render" | "release" | "build";
type View = "iso" | "front" | "side" | "plan";

const DRAFT_KEY = "mc8-studio-draft-v1";

const buttonClass =
  "inline-flex items-center justify-center border border-line px-4 py-2 text-sm transition-colors hover:border-body disabled:cursor-not-allowed disabled:opacity-40";
const primaryButtonClass =
  "inline-flex items-center justify-center border border-body bg-body px-4 py-2 text-background text-sm transition-colors hover:border-[#2CBF96] hover:bg-[#2CBF96] disabled:cursor-not-allowed disabled:opacity-40";

const MATERIAL_FILL: Record<Part["material"], string> = {
  oak: "#d6b68d",
  drawer: "#b59c79",
  cane: "url(#cane)",
  leather: "#bb9369",
};

function download(name: string, text: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const mm = (n: number) => n.toFixed(1);
/** Imperial first, metric alongside (owner, 2026-12): "63 1/8 in (1604 mm)". */
const inches = (n: number) => frac16(n / MM_PER_IN);
const usd = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

/**
 * A length parameter typed in inches (owner rule: shop-facing numbers are
 * imperial). Shows the nearest 1/16 and accepts "2 3/16", "2-3/16", "2.1875",
 * "60"" or "1524 mm"; the model value stays exact mm, so an untouched field
 * never moves by the 1/16 rounding.
 */
function InchInput({
  mm: value,
  invalid,
  onChange,
}: {
  mm: number;
  invalid: boolean;
  onChange: (mm: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = Number.isFinite(value) ? `${inches(value)}"` : "";
  const bad = text !== null && parseLength(text) === null;
  return (
    <input
      type="text"
      inputMode="decimal"
      className={cn(opsInputClass, (invalid || bad) && "border-red-600")}
      aria-invalid={invalid || bad}
      value={text ?? shown}
      onFocus={() => setText(shown)}
      onChange={(e) => {
        setText(e.target.value);
        const next = parseLength(e.target.value);
        if (next !== null) onChange(next);
      }}
      onBlur={() => setText(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

/** Model range errors ("… must be 990–1940.", mm) restated in inches. */
function inchError(error: string) {
  const m = error.match(/^(.*) \((\w+)\) must be ([\d.]+)\u2013([\d.]+)\.$/);
  if (!m) return error;
  const [, label, key, lo, hi] = m;
  if (unitOf(key as ParamKey) !== "mm") return `${label} must be ${lo}–${hi}°.`;
  return `${label} must be ${inches(Number(lo))}–${inches(Number(hi))} in (${lo}–${hi} mm).`;
}

const VIEW_TOWARD: Record<View, [number, number, number]> = {
  front: [0, -1, 0],
  side: [1, 0, 0],
  plan: [0, 0, 1],
  iso: [1, -1, 1],
};

/**
 * Face opacity: the iso view's right sides are a little lighter, and in the
 * front view a face tilted off square (a carved facet) shades by its angle.
 */
function shade(view: View, n: number[]) {
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  if (view === "iso")
    return Math.abs(n[0]) > Math.abs(n[1]) && Math.abs(n[0]) > Math.abs(n[2])
      ? 0.84
      : 1;
  if (view === "front") return 0.72 + 0.28 * Math.abs(n[1] / len) ** 8;
  return 1;
}

export function Drawing({ concept, view }: { concept: Concept; view: View }) {
  const parts = conceptParts(concept);
  const size = overallSize(concept);
  const project = ([x, y, z]: number[]) =>
    view === "front"
      ? [x, -z]
      : view === "side"
        ? [y, -z]
        : view === "plan"
          ? [x, y]
          : [x + y * 0.55, -z - y * 0.35];
  const corners = parts.flatMap((a) => partMesh(a).vertices).map(project);
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const minX = Math.min(...xs) - 70;
  const minY = Math.min(...ys) - 70;
  const w = Math.max(...xs) - minX + 70;
  const h = Math.max(...ys) - minY + 100;
  // Faces turned toward the viewer: front (-y), right side (+x), top (+z).
  const toward = VIEW_TOWARD[view];
  return (
    <svg
      className="h-auto w-full"
      viewBox={`${minX} ${minY} ${w} ${h}`}
      role="img"
      aria-label={`${view} component study, ${inches(size.width)} inches wide`}
    >
      <defs>
        <pattern id="cane" width="9" height="9" patternUnits="userSpaceOnUse">
          <rect width="9" height="9" fill="#eee0bb" />
          <path d="M0 0H9M0 0V9" stroke="#baa67d" strokeWidth="2" />
        </pattern>
      </defs>
      {[...parts]
        .sort((a, b) => b.y - a.y || a.x - b.x)
        .map((a) => {
          const mesh = partMesh(a);
          const v = mesh.vertices.map(project);
          const shown = mesh.faces
            .map((f) => ({ f, n: faceNormal(mesh.vertices, f) }))
            .filter(
              ({ n }) =>
                n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] > 1e-9,
            );
          return (
            <g key={a.id}>
              <title>{`${a.id}: ${a.label}, ${[a.w, a.d, a.h].map(inches).join(" × ")} in (${[a.w, a.d, a.h].map(mm).join(" × ")} mm)`}</title>
              {shown.map(({ f, n }) => (
                <polygon
                  key={f.join("-")}
                  points={f.map((j) => v[j].join(",")).join(" ")}
                  fill={MATERIAL_FILL[a.material]}
                  stroke="#765f48"
                  strokeWidth={1.3}
                  opacity={shade(view, n)}
                />
              ))}
            </g>
          );
        })}
      <text x={minX + 12} y={minY + h - 18} fill="#695d50" fontSize="19">
        {view.toUpperCase()} · {inches(size.width)} W × {inches(size.depth)} D ×{" "}
        {inches(size.height)} H in ({size.width} × {size.depth} × {size.height}{" "}
        mm) · STUDY
      </text>
    </svg>
  );
}

/** The four headline dimensions (mm) shown under the drawing. */
function dimensionReadout(
  form: ReturnType<typeof formOf>,
  p: Concept["parameters"],
): [number, string][] {
  if (form === "panelbed") {
    const l = panelbedLayout(p);
    return [
      [Math.round(l.boxW), "Bed width"],
      [Math.round(l.overallLength), "Length"],
      [p.height, "Headboard top"],
      [Math.round(l.railZ), "Clear under rails"],
    ];
  }
  if (form === "slatbed") {
    const l = slatbedLayout(p);
    return [
      [Math.round(l.width), "Width"],
      [Math.round(l.overallLength), "Length"],
      [p.height, "Headboard top"],
      [Math.round(l.railZ), "Clear under rails"],
    ];
  }
  if (form === "credenza") {
    const l = credenzaLayout(p);
    return [
      [p.width, "Width"],
      [p.depth, "Depth"],
      [p.height, "Height"],
      [Math.round(l.caseH), "Case height"],
    ];
  }
  if (form === "faceted") {
    const l = facetedLayout(p);
    return [
      [p.width, "Width"],
      [p.depth, "Depth"],
      [p.height, "Height"],
      [Math.round(l.facetW), "Facet column"],
    ];
  }
  if (form === "bed") {
    const l = bedLayout(p);
    return [
      [Math.round(l.width), "Frame width"],
      [Math.round(l.length), "Frame length"],
      [Math.round(l.mattressTop), "Mattress top"],
      [p.standTop, "Nightstand top"],
    ];
  }
  return [
    [p.width, "Width"],
    [p.depth, "Depth"],
    [p.height, "Worktop"],
    form === "apron"
      ? [p.height - p.top - p.apron, "Knee clearance"]
      : [p.width - p.leftWidth - p.rightWidth, "Knee opening"],
  ];
}

export function FurnitureStudio({
  open,
}: {
  /** A model picked in the gallery above: load that form's seed as the draft. */
  open?: { form: (typeof FORM_KEYS)[number]; at: number } | null;
} = {}) {
  const [draft, setDraft] = useState<Concept>(cloneSeed);
  const [revision, setRevision] = useState(0);
  const [tab, setTab] = useState<Tab>("design");
  const [view, setView] = useState<View>("iso");
  const [message, setMessage] = useState(
    "Start from the oak and rattan vanity, or import a JSON export.",
  );
  const [ready, setReady] = useState(false);

  // Recover the local draft after hydration (localStorage is browser-only).
  useEffect(() => {
    try {
      const stored = JSON.parse(
        localStorage.getItem(DRAFT_KEY) || "null",
      ) as ConceptFile | null;
      const document = stored && upgradeConcept(stored.document);
      if (stored && conceptErrors(document).length === 0) {
        setDraft(document);
        setRevision(stored.revision || 0);
        setMessage("Recovered your draft from this browser.");
      }
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ document: draft, revision }),
      );
    } catch {}
  }, [draft, revision, ready]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once per gallery pick, against the draft as it stands then
  useEffect(() => {
    if (!open) return;
    const seed = seedFor(open.form);
    const untouched =
      JSON.stringify({ ...draft, checks: {} }) ===
      JSON.stringify({ ...seedFor(formOf(draft)), checks: {} });
    if (
      !untouched &&
      !window.confirm(
        `Replace the current draft with the ${seed.name} seed? Export JSON first to keep it.`,
      )
    )
      return;
    setDraft(seed);
    setRevision(0);
    setTab("design");
    setMessage(`Opened the ${seed.name} from its seed.`);
  }, [open]);

  const errors = conceptErrors(draft);
  const valid = errors.length === 0;
  const warnings = valid ? designIssues(draft) : [];
  const blocked = isBlocked(draft);
  const parts = useMemo(
    () => (valid ? conceptParts(draft) : []),
    [draft, valid],
  );
  const budget = valid ? costEstimate(draft) : null;
  const schedule = valid ? materialSchedule(draft) : null;
  const p = draft.parameters;
  const form = formOf(draft);
  const readout = dimensionReadout(form, p);

  /** Any design edit clears the review checks, as in the original studio. */
  const edit = (next: Concept) => setDraft({ ...next, checks: {} });

  function exportFile(format: keyof typeof EXPORT_FORMATS) {
    if (blocked) return;
    const [ext, type, build] = EXPORT_FORMATS[format];
    download(
      `${exportStem(draft, revision)}.${ext}`,
      build(draft, { revision }),
      type,
    );
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 100_000) throw new Error("too large");
      const data = JSON.parse(await file.text()) as ConceptFile;
      data.document = upgradeConcept(data.document);
      if (conceptErrors({ ...data.document, checks: {} }).length)
        throw new Error("invalid");
      if (!window.confirm("Replace the current draft with this concept?"))
        return;
      setDraft({ ...data.document, checks: {} });
      setRevision(Number(data.revision) || 0);
      setMessage(
        `Imported ${data.document.name}${data.revision ? ` r${data.revision}` : ""}. Review checks were cleared.`,
      );
    } catch {
      setMessage("Choose a valid Furniture Studio JSON export under 100 KB.");
    }
  }

  function reset() {
    if (!window.confirm("Discard this draft and start from the seed concept?"))
      return;
    const seed = seedFor(form);
    setDraft(seed);
    setRevision(0);
    setMessage(`Started again from the ${seed.name}.`);
  }

  function switchForm(next: (typeof FORM_KEYS)[number]) {
    if (next === form) return;
    if (
      !window.confirm(
        `Switch to the ${FORMS[next].label} form? Its parameters start from that form's seed values; name, brief and materials are kept.`,
      )
    )
      return;
    edit(applyConceptPatch(draft, { form: next }));
    setMessage(`Switched to the ${FORMS[next].label} form.`);
  }

  const tabs: [Tab, string][] = [
    ["design", "Design & parameters"],
    ["materials", "Materials & costs"],
    ["render", "Render prompt"],
    ["release", "Prototype & exports"],
    ["build", "Build pack"],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="grid flex-1 gap-4 md:max-w-xl">
          <OpsField label="Concept name">
            <input
              className={opsInputClass}
              maxLength={140}
              value={draft.name}
              onChange={(e) => edit({ ...draft, name: e.target.value })}
            />
          </OpsField>
          <OpsField label="Template form" hint={FORMS[form].description}>
            <select
              className={opsInputClass}
              value={form}
              onChange={(e) =>
                switchForm(e.target.value as (typeof FORM_KEYS)[number])
              }
            >
              {FORM_KEYS.map((key) => (
                <option key={key} value={key}>
                  {FORMS[key].label}
                </option>
              ))}
            </select>
          </OpsField>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass} onClick={reset}>
            New from seed
          </button>
          <label className={cn(buttonClass, "cursor-pointer")}>
            Import JSON
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => {
                void importFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            className={primaryButtonClass}
            disabled={blocked}
            onClick={() => exportFile("json")}
          >
            Export JSON
          </button>
        </div>
      </div>

      <p role="status" className="text-body-subtle text-sm">
        {revision ? `Based on revision ${revision}. ` : ""}
        {message} Drafts are kept in this browser only; export JSON to share or
        to hand to the furniture-studio MCP tools.
      </p>

      {errors.length > 0 && (
        <OpsNotice ok={false}>
          <ul className="list-disc pl-4">
            {errors.map((x) => (
              <li key={x}>{inchError(x)}</li>
            ))}
          </ul>
        </OpsNotice>
      )}
      {warnings.length > 0 && (
        <OpsNotice ok={!blocked}>
          <strong className="font-sans">
            {blocked ? "Geometry collides — exports paused" : "Design check"}
          </strong>
          <ul className="list-disc pl-4">
            {warnings.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </OpsNotice>
      )}

      <div
        role="tablist"
        aria-label="Furniture workbench"
        className="flex overflow-x-auto border-line-subtle border-b text-sm"
      >
        {tabs.map(([key, label]) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === key}
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-4 py-3 transition-colors",
              tab === key
                ? "border-body text-body"
                : "border-transparent text-body-subtle hover:text-body",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "design" && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <OpsCard>
            <OpsSectionHeading
              title="Component study"
              description="Geometry follows the parameters. Square blanks stand in for sculpted sleds and profiles; not a photoreal render or joinery model."
              action={
                <select
                  aria-label="Drawing view"
                  className="border border-line bg-background px-3 py-2 text-sm"
                  value={view}
                  onChange={(e) => setView(e.target.value as View)}
                >
                  <option value="iso">Isometric</option>
                  <option value="front">Front</option>
                  <option value="side">Side</option>
                  <option value="plan">Plan</option>
                </select>
              }
            />
            <div className="space-y-5 p-5 md:p-6">
              {valid ? (
                <Drawing concept={draft} view={view} />
              ) : (
                <p className="text-body-subtle">
                  Fix the highlighted values to redraw.
                </p>
              )}
              <dl className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
                {readout.map(([value, label]) => (
                  <div key={label} className="border-line-subtle border-l pl-3">
                    <dt className="text-body-subtle">{label}</dt>
                    <dd className="font-sans text-xl">{inches(value)} in</dd>
                    <dd className="text-body-subtle text-xs">{value} mm</dd>
                  </div>
                ))}
              </dl>
              <OpsField label="Design intent">
                <textarea
                  className={opsInputClass}
                  rows={4}
                  maxLength={4000}
                  value={draft.brief}
                  onChange={(e) => edit({ ...draft, brief: e.target.value })}
                />
              </OpsField>
              <p className="text-body-subtle text-xs">
                Concept images and the development brief live in the{" "}
                <a
                  className={opsTextLinkClass}
                  href={DESIGN_PAGE_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  design Page
                </a>
                .
              </p>
            </div>
          </OpsCard>
          <OpsCard>
            <OpsSectionHeading
              title="Shape the prototype"
              description={
                'Inches: type 2 3/16, 2-3/16 or 2.1875 (or "55 mm"). Shown to the nearest 1/16; study inputs, the original image was not measured.'
              }
            />
            <div className="grid gap-3 p-5">
              {fieldsFor(draft).map(([key, label, min, max]) => {
                const integer = integerFieldsFor(draft).includes(key);
                const v = p[key];
                if (!integer && unitOf(key) === "mm")
                  return (
                    <OpsField
                      key={key}
                      label={label}
                      hint={`${inches(min)}–${inches(max)} in · now ${Number.isFinite(v) ? `${Math.round(v * 10) / 10} mm` : "—"}`}
                    >
                      <InchInput
                        mm={v}
                        invalid={!(v >= min && v <= max)}
                        onChange={(next) =>
                          edit({
                            ...draft,
                            parameters: { ...p, [key]: next },
                          })
                        }
                      />
                    </OpsField>
                  );
                if (key === "undermount")
                  return (
                    <OpsField
                      key={key}
                      label="Drawer runners"
                      hint="Undermount sizes the boxes to Blum TANDEM 563H"
                    >
                      <select
                        className={opsInputClass}
                        value={v === 1 ? 1 : 0}
                        onChange={(e) =>
                          edit({
                            ...draft,
                            parameters: {
                              ...p,
                              [key]: Number(e.target.value),
                            },
                          })
                        }
                      >
                        <option value={0}>Side-mount</option>
                        <option value={1}>Undermount (Blum)</option>
                      </select>
                    </OpsField>
                  );
                return (
                  <OpsField
                    key={key}
                    label={label}
                    hint={`${min}–${max}${integer ? "" : ` ${unitOf(key)}`}`}
                  >
                    <input
                      type="number"
                      className={opsInputClass}
                      min={min}
                      max={max}
                      step={integer ? 1 : 0.5}
                      value={p[key]}
                      onChange={(e) =>
                        edit({
                          ...draft,
                          parameters: { ...p, [key]: Number(e.target.value) },
                        })
                      }
                    />
                  </OpsField>
                );
              })}
              <p className="text-body-subtle text-xs">
                Runner allowance is provisional. Set it from the exact hardware
                drawing before machining.
              </p>
            </div>
          </OpsCard>
        </div>
      )}

      {tab === "materials" && (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <OpsCard>
              <OpsSectionHeading
                title="Material palette"
                description="Drawer stock, cane retention and leather hole spacing remain engineering decisions."
              />
              <div className="grid gap-4 p-5 md:p-6">
                {MATERIAL_FIELDS.map(([key, label]) => (
                  <OpsField key={key} label={label}>
                    <input
                      className={opsInputClass}
                      maxLength={4000}
                      value={draft[key]}
                      onChange={(e) =>
                        edit({ ...draft, [key]: e.target.value })
                      }
                    />
                  </OpsField>
                ))}
              </div>
            </OpsCard>
            <OpsCard>
              <OpsSectionHeading
                title={
                  budget ? `${usd(budget.total)} per unit` : "Cost allowances"
                }
                description="Illustrative repeat-batch budget in USD. Allowances don't scale with size. Excludes mirror, freight, taxes, tooling and profit; replace with a quote."
              />
              <div className="grid grid-cols-2 gap-4 p-5 md:p-6">
                {COST_FIELDS.map(([key, label]) => (
                  <OpsField key={key} label={label}>
                    <input
                      type="number"
                      className={opsInputClass}
                      min={0}
                      max={100000}
                      step={0.25}
                      value={draft.costs[key]}
                      onChange={(e) =>
                        edit({
                          ...draft,
                          costs: {
                            ...draft.costs,
                            [key]: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </OpsField>
                ))}
                {budget && (
                  <p className="col-span-2 text-body-subtle text-sm">
                    {form === "faceted"
                      ? `${budget.doors} doors / hinge sets`
                      : form === "credenza"
                        ? `${budget.doors} doors / hinge sets · ${budget.drawers} drawers / runner sets`
                        : `${budget.drawers} drawers / runner sets / pulls`}{" "}
                    · Materials {usd(budget.materials)} · Labor{" "}
                    {usd(budget.labor)} · Before contingency{" "}
                    {usd(budget.subtotal)}
                  </p>
                )}
              </div>
            </OpsCard>
          </div>
          <OpsCard>
            <OpsSectionHeading
              title="Component schedule"
              description={`Net sizes only; add joint, machining, cane retention and yield allowances before buying or cutting.${schedule ? ` Oak net volume ${schedule.oakBoardFeet} board feet (not an order quantity).` : ""}`}
              action={
                <button
                  type="button"
                  className={buttonClass}
                  disabled={blocked}
                  onClick={() => exportFile("csv")}
                >
                  Export CSV
                </button>
              }
            />
            <div className="max-h-[480px] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-line-subtle border-b">
                    <th className="px-5 py-2 font-normal">Part</th>
                    <th className="px-5 py-2 font-normal">Component</th>
                    <th className="px-5 py-2 font-normal">Material</th>
                    <th className="px-5 py-2 font-normal">Net W × D × H in</th>
                    <th className="px-5 py-2 font-normal">mm</th>
                  </tr>
                </thead>
                <tbody>
                  {parts.map((part) => (
                    <tr key={part.id} className="border-line-subtle border-b">
                      <td className="px-5 py-2">{part.id}</td>
                      <td className="px-5 py-2">{part.label}</td>
                      <td className="px-5 py-2">{part.material}</td>
                      <td className="px-5 py-2 tabular-nums">
                        {[part.w, part.d, part.h].map(inches).join(" × ")}
                      </td>
                      <td className="px-5 py-2 text-body-subtle tabular-nums">
                        {[part.w, part.d, part.h].map(mm).join(" × ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </OpsCard>
        </>
      )}

      {tab === "render" && (
        <OpsCard>
          <OpsSectionHeading
            title="Photoreal render prompt"
            description="Paste into Adobe Firefly or another image tool (4:3). Generating may use credits. Prompts don't lock geometry: check drawer count, proportions and materials against the component schedule."
            action={
              <div className="flex gap-2">
                <button
                  type="button"
                  className={buttonClass}
                  disabled={!valid}
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(renderPrompt(draft))
                      .then(() => setMessage("Render prompt copied."));
                  }}
                >
                  Copy
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  disabled={blocked}
                  onClick={() => exportFile("prompt")}
                >
                  Download
                </button>
              </div>
            }
          />
          <div className="p-5 md:p-6">
            <textarea
              aria-label="Generated rendering prompt"
              className={opsInputClass}
              rows={10}
              readOnly
              value={valid ? renderPrompt(draft) : ""}
            />
            <p className="mt-3 text-body-subtle text-xs">
              In Claude Code, the furniture-studio MCP tool{" "}
              <code>build_render_prompt</code> returns the same prompt for a
              saved concept.
            </p>
          </div>
        </OpsCard>
      )}

      {tab === "build" && <BuildPackTab draft={draft} revision={revision} />}

      {tab === "release" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <OpsCard>
            <OpsSectionHeading
              title={`${GATES.filter(([k]) => draft.checks[k]).length} of ${GATES.length} decisions checked`}
              description="Your recorded review checks, not automated engineering approval. Editing the design clears them."
            />
            <div className="grid gap-3 p-5 md:p-6">
              {GATES.map(([key, label]) => (
                <label key={key} className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={Boolean(draft.checks[key])}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        checks: { ...draft.checks, [key]: e.target.checked },
                      })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </OpsCard>
          <OpsCard>
            <OpsSectionHeading
              title="Take the study to your maker"
              description={EXPORT_NOTICE}
            />
            <div className="grid gap-3 p-5 sm:grid-cols-2 md:p-6">
              {(
                [
                  ["json", "Design parameters", "JSON · portable revision"],
                  ["csv", "Materials schedule", "CSV · net components"],
                  ["scad", "CAD study model", "OpenSCAD · solids"],
                  ["dxf", "Front elevation", "DXF · mm lines"],
                  [
                    "cadquery",
                    "STEP conversion",
                    "CadQuery Python · run locally",
                  ],
                ] as const
              ).map(([key, title, description]) => (
                <button
                  type="button"
                  key={key}
                  disabled={blocked}
                  onClick={() => exportFile(key)}
                  className={cn(buttonClass, "flex-col items-start text-left")}
                >
                  <span className="font-sans">{title} ↓</span>
                  <span className="text-body-subtle text-xs">
                    {description}
                  </span>
                </button>
              ))}
            </div>
            <p className="px-5 pb-5 text-body-subtle text-xs md:px-6">
              Rattan is an aperture panel and leather a flat blank. Sculpted
              profiles, radii, joints, cane retention and runner machining are
              unresolved.
            </p>
          </OpsCard>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Build pack (apron and bed forms): lettered cut list in inches, nested sheets, a
   printable cut sheet, CNC DXF and a GLB model. Logic lives in
   ~/utils/furniture-build-pack*.js, shared with the furniture-studio MCP.
--------------------------------------------------------------------------- */

/**
 * Finished build packs, one click away whatever draft is open. A pack is either
 * a folder committed under docs/furniture-studio/concepts/ (public on purpose)
 * or a zip in the owner's private Google Drive (owner-only sharing, so the
 * address opens nothing for anyone else). Never link a Drive file shared
 * "anyone with the link". One row per current pack: when a concept is
 * superseded, replace its row (ADR-0013).
 */
const SAVED_BUILD_PACKS: {
  title: string;
  concept: string;
  revision: number;
  format: "folder" | "zip";
  summary: string;
  href: string;
}[] = [
  {
    title: "Slab-side oak vanity",
    concept: "slab-side-oak-vanity-42-x-20-1-2-blum-undermount-de923444",
    revision: 4,
    format: "folder",
    summary:
      "42 × 20 5/8 × 29 15/16 in, 3/4 in ply throughout, two drawers on 18 in Blum TANDEM 563H undermounts, each with a lift-out 2 × 3 divider tray in 1/4 in white oak ply. Cut sheet, cut list CSV, CNC DXFs (one 3/4 ply sheet, luan, two 1/4 tray-ply panels), GLB and assembly JSON, with the concept JSON beside it. Exported 2026-12-07.",
    href: "https://github.com/rwlarow-ui/moderncre8ve-hydrogen/tree/main/docs/furniture-studio/concepts/slab-side-vanity-42x20-5-blum-2026-12-05/build-pack-r4",
  },
];

function SavedBuildPacks() {
  return (
    <OpsCard>
      <OpsSectionHeading
        title="Saved build packs"
        description="Current finished packs: folders in the repo, or zips in the owner's private Google Drive that open only for accounts they are shared with."
      />
      <ul className="grid gap-4 p-5 text-sm md:p-6">
        {SAVED_BUILD_PACKS.map((p) => (
          <li key={`${p.concept}-r${p.revision}`} className="space-y-1">
            <a
              href={p.href}
              target="_blank"
              rel="noopener noreferrer"
              className={opsTextLinkClass}
            >
              {p.title} — revision {p.revision} ({p.format})
            </a>
            <p className="text-body-subtle">{p.summary}</p>
            <p className="text-body-subtle">Concept {p.concept}</p>
          </li>
        ))}
      </ul>
    </OpsCard>
  );
}

function BuildPackTab(props: { draft: Concept; revision: number }) {
  return (
    <div className="space-y-6">
      <SavedBuildPacks />
      <BuildPackBody {...props} />
    </div>
  );
}

function BuildPackBody({
  draft,
  revision,
}: {
  draft: Concept;
  revision: number;
}) {
  const reasons = buildPackUnavailable(draft);
  const available = reasons.length === 0;
  const pack = useMemo(
    () => (available ? buildPack(draft) : null),
    [draft, available],
  );
  const pages = useMemo(
    () => (available ? buildPackPages(draft) : []),
    [draft, available],
  );
  if (!pack)
    return (
      <OpsCard>
        <OpsSectionHeading
          title="Build pack"
          description="Shop cut list, sheet layout, CNC DXF and 3D model."
        />
        <div className="p-5 md:p-6">
          <OpsNotice ok={false}>
            <ul className="list-disc pl-4">
              {reasons.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </OpsNotice>
        </div>
      </OpsCard>
    );

  const stem = exportStem(draft, revision);
  const fit = pack.fit;
  const rows = cutListRows(pack);

  function openPrintView() {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.open();
    w.document.write(toBuildPackHtml(draft, { revision }));
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  const files: [string, string, () => void][] = [
    [
      "Printable cut sheet",
      "HTML · Letter landscape, one page per sheet",
      () =>
        download(
          `${stem}-cut-sheet.html`,
          toBuildPackHtml(draft, { revision }),
          "text/html",
        ),
    ],
    [
      "Cut list",
      "CSV · inches exact + 1/16, mm",
      () => download(`${stem}-cut-list.csv`, toCutListCsv(draft), "text/csv"),
    ],
    ...cncDxfFiles(draft).map((f): [string, string, () => void] => [
      `CNC DXF — ${f.label}`,
      "DXF R12 · inches · net part outlines",
      () => download(`${stem}-${f.name}`, f.text, "application/dxf"),
    ]),
    [
      "3D model",
      "GLB · carcass, boxes, placeholder slides",
      () =>
        download(
          `${stem}.glb`,
          toGlb(buildAssembly(draft), draft.name),
          "model/gltf-binary",
        ),
    ],
    [
      "Assembly boxes",
      "JSON · input for the STEP / STL script",
      () =>
        download(
          `${stem}-assembly.json`,
          toAssemblyJson(draft),
          "application/json",
        ),
    ],
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <OpsCard>
          <OpsSectionHeading
            title="Drawers and slides"
            description={`${frac16(BUILD_PACK_SPEC.boxSide)} in solid boxes, ${frac16(BUILD_PACK_SPEC.bottomThickness)} in luan bottoms, ${fit.kind === "undermount" ? "undermount runners" : "side-mount slides"} with ${frac16(fit.clearance)} in clearance each side. Inches.`}
          />
          <div className="grid gap-2 p-5 text-sm md:p-6">
            {fit.drawers.map((b) => (
              <p key={b.index}>
                {b.label}: opening {frac16(b.openingWidth)} ×{" "}
                {frac16(b.openingHeight)} → box {frac16(b.boxWidth)} W ×{" "}
                {b.boxDepth} D × {frac16(b.boxHeight)} H
              </p>
            ))}
            <p>
              {fit.slide} in slides, {frac16(fit.spareDepth)} in spare depth
              (inside depth {fit.insideDepth.toFixed(3)}).
            </p>
            <p className="text-body-subtle">
              Sheets: {pack.sheets.map((x) => x.label).join(", ")}. Solid stock:{" "}
              {Math.ceil(pack.solidLinearInches)} in net run.
            </p>
            {pack.notes.map((n) => (
              <p key={n} className="text-body-subtle">
                {n}
              </p>
            ))}
          </div>
        </OpsCard>
        <OpsCard>
          <OpsSectionHeading
            title="Shop files"
            description="Check the slide maker's drawing and the real sheet thickness before cutting. STEP / STL: run scripts/furniture-studio-export-step.py on the assembly JSON where CadQuery is installed, or use export_3d in the furniture-studio MCP."
            action={
              <button
                type="button"
                className={primaryButtonClass}
                onClick={openPrintView}
              >
                Print cut sheet
              </button>
            }
          />
          <div className="grid gap-3 p-5 sm:grid-cols-2 md:p-6">
            {files.map(([title, description, run]) => (
              <button
                type="button"
                key={title}
                onClick={run}
                className={cn(buttonClass, "flex-col items-start text-left")}
              >
                <span className="font-sans">{title} ↓</span>
                <span className="text-body-subtle text-xs">{description}</span>
              </button>
            ))}
          </div>
        </OpsCard>
      </div>
      <OpsCard>
        <OpsSectionHeading
          title="Cut list"
          description="Lettered parts, as on the cut sheet. Lengths run along the grain."
        />
        <div className="max-h-[480px] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-background">
              <tr className="border-line-subtle border-b">
                {[
                  "",
                  "Part",
                  "Qty",
                  "Length in",
                  "Width in",
                  "Thk",
                  "Material",
                  "Sheet",
                ].map((h) => (
                  <th key={h} className="px-4 py-2 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.letter} className="border-line-subtle border-b">
                  <td className="px-4 py-2 font-sans">{r.letter}</td>
                  <td className="px-4 py-2">{r.name}</td>
                  <td className="px-4 py-2">×{r.qty}</td>
                  <td className="px-4 py-2 tabular-nums">
                    {r.lengthFrac}{" "}
                    <span className="text-body-subtle text-xs">
                      {r.lengthIn.toFixed(3)}
                    </span>
                  </td>
                  <td className="px-4 py-2 tabular-nums">
                    {r.widthFrac}{" "}
                    <span className="text-body-subtle text-xs">
                      {r.widthIn.toFixed(3)}
                    </span>
                  </td>
                  <td className="px-4 py-2">{r.thicknessFrac}</td>
                  <td className="px-4 py-2">{r.material}</td>
                  <td className="px-4 py-2">{r.sheet}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </OpsCard>
      <OpsCard>
        <OpsSectionHeading
          title="Print view"
          description="The pages Print cut sheet sends to the printer (Letter landscape, one per sheet)."
        />
        <div className="grid gap-4 bg-[#ece7df] p-4 md:p-6">
          {pages.map((pg) => (
            <img
              key={pg.title}
              className="mx-auto w-full max-w-[1050px] bg-white shadow"
              alt={pg.title}
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(pg.svg)}`}
            />
          ))}
        </div>
      </OpsCard>
    </div>
  );
}
