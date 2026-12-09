import { useEffect, useMemo, useState } from "react";
import { ViewSwitch } from "~/components/ops/furniture-models";
import { opsTextLinkClass } from "~/components/ops/ops-shell";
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
  framebedLayout,
  GATES,
  integerFieldsFor,
  isBedForm,
  isBlocked,
  MATERIAL_FIELDS,
  MATTRESS_SIZES,
  materialSchedule,
  mattressSizeOf,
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

/* "Less, but better" (the brand skill): the workbench is set in type, space
   and hairlines, with no boxes around its panels. Controls take the 6px
   corner, and Signal Orange appears once, as the primary button's hover,
   under an Ink label. These stay local so the other Ops tabs are unchanged. */
const buttonClass =
  "inline-flex items-center justify-center whitespace-nowrap rounded-(--radius-control) border border-line px-4 py-2 text-sm transition-colors hover:border-body disabled:cursor-not-allowed disabled:opacity-40";
const primaryButtonClass =
  "inline-flex items-center justify-center whitespace-nowrap rounded-(--radius-control) border border-body bg-body px-4 py-2 text-background text-sm transition-colors hover:border-[#E0601B] hover:bg-[#E0601B] hover:text-[#1A1A1A] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-body disabled:hover:bg-body disabled:hover:text-background";
const inputClass =
  "w-full rounded-(--radius-control) border border-line bg-background px-3 py-2 text-body placeholder:text-body-subtle transition-colors hover:border-body focus:border-body";

function Panel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-line-subtle border-t pt-5", className)}>
      {children}
    </section>
  );
}

function PanelHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 pb-4 md:flex-row md:items-start md:justify-between">
      <div className="max-w-2xl space-y-1">
        <h3 className="font-medium font-sans text-[17px] leading-snug">
          {title}
        </h3>
        {description ? (
          <p className="text-body-subtle text-sm">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-body-subtle text-sm">{label}</span>
      {children}
    </label>
  );
}

function Notice({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <div
      role={ok ? "status" : "alert"}
      className={cn(
        "rounded-(--radius-control) border px-4 py-3 text-sm",
        ok ? "border-line-subtle" : "border-body",
      )}
    >
      {children}
    </div>
  );
}

/**
 * One parameter on one line: label, a quiet note, the control. The note is
 * the value in mm; while the field has focus, or is out of range, it gives
 * the allowed range instead, so nothing moves when you tab through.
 */
function ParamRow({
  label,
  note,
  range,
  invalid,
  wide,
  children,
}: {
  label: string;
  note?: string;
  range?: string;
  invalid?: boolean;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "group grid items-center gap-x-3 py-1",
        wide
          ? "grid-cols-[minmax(0,1fr)_minmax(0,13rem)]"
          : "grid-cols-[minmax(0,1fr)_auto_6.5rem]",
      )}
    >
      <span className="text-sm">{label}</span>
      {!wide && (
        <span className="text-right text-body-subtle text-xs tabular-nums">
          {note && range ? (
            <>
              <span
                className={cn(invalid ? "hidden" : "group-focus-within:hidden")}
              >
                {note}
              </span>
              <span
                className={cn(
                  invalid ? "text-body" : "hidden group-focus-within:inline",
                )}
              >
                {range}
              </span>
            </>
          ) : (
            (note ?? range)
          )}
        </span>
      )}
      {children}
    </label>
  );
}

/** Downloads as a list: the file as a text link, what it is beside it. */
function FileList({
  files,
  disabled,
}: {
  files: (readonly [title: string, description: string, run: () => void])[];
  disabled?: boolean;
}) {
  return (
    <ul className="border-line-subtle border-b">
      {files.map(([title, description, run]) => (
        <li
          key={title}
          className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 border-line-subtle border-t py-2.5"
        >
          <button
            type="button"
            disabled={disabled}
            onClick={run}
            className={cn(
              opsTextLinkClass,
              "text-left disabled:cursor-not-allowed disabled:opacity-40",
            )}
          >
            {title}
          </button>
          <span className="text-body-subtle text-sm">{description}</span>
        </li>
      ))}
    </ul>
  );
}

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
      className={cn(
        inputClass,
        "px-2.5 py-1.5 text-right tabular-nums",
        (invalid || bad) && "border-red-600",
      )}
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

const DRAWING_VIEWS: [View, string][] = [
  ["iso", "Isometric"],
  ["front", "Front"],
  ["side", "Side"],
  ["plan", "Plan"],
];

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
  if (form === "framebed") {
    const l = framebedLayout(p);
    return [
      [Math.round(l.width), "Bed width"],
      [Math.round(l.overallLength), "Length"],
      [p.height, "Headboard top"],
      [Math.round(l.frameZ), "Clear under the frame"],
      [Math.round(l.stretcherClear), "Clear under stretchers"],
    ];
  }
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
          <Field label="Concept name">
            <input
              className={inputClass}
              maxLength={140}
              value={draft.name}
              onChange={(e) => edit({ ...draft, name: e.target.value })}
            />
          </Field>
          <Field label="Template form">
            <select
              className={inputClass}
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
          </Field>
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
        {message} Drafts stay in this browser. Export JSON to share one or hand
        it to the furniture-studio MCP tools.
      </p>

      {errors.length > 0 && (
        <Notice ok={false}>
          <ul className="list-disc pl-4">
            {errors.map((x) => (
              <li key={x}>{inchError(x)}</li>
            ))}
          </ul>
        </Notice>
      )}
      {warnings.length > 0 && (
        <Notice ok={!blocked}>
          <strong className="font-sans">
            {blocked ? "Geometry collides — exports paused" : "Design check"}
          </strong>
          <ul className="list-disc pl-4">
            {warnings.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Notice>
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
        <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_400px]">
          <Panel className="border-t-0 pt-0">
            <PanelHeading title="Component study" />
            <div className="space-y-6 pb-2">
              {valid ? (
                <div>
                  <Drawing concept={draft} view={view} />
                  <ViewSwitch
                    label="Drawing view"
                    views={DRAWING_VIEWS}
                    value={view}
                    onChange={(next: View) => setView(next)}
                    caption="Square blanks stand in for sculpted profiles"
                  />
                </div>
              ) : (
                <p className="text-body-subtle">
                  Fix the highlighted values to redraw.
                </p>
              )}
              <dl className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
                {readout.map(([value, label]) => (
                  <div key={label}>
                    <dt className="text-body-subtle">{label}</dt>
                    <dd className="font-sans text-xl tabular-nums">
                      {inches(value)} in
                    </dd>
                    <dd className="text-body-subtle text-xs">{value} mm</dd>
                  </div>
                ))}
              </dl>
              <Field label="Design intent">
                <textarea
                  className={inputClass}
                  rows={4}
                  maxLength={4000}
                  value={draft.brief}
                  onChange={(e) => edit({ ...draft, brief: e.target.value })}
                />
              </Field>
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
          </Panel>
          <Panel className="border-t-0 pt-0">
            <PanelHeading
              title="Shape the prototype"
              description="Type inches as 2 3/16 or 2.1875, or 55 mm."
            />
            <div className="pb-2">
              {isBedForm(draft) && (
                <ParamRow label="Mattress size" wide>
                  <select
                    className={cn(inputClass, "px-2.5 py-1.5")}
                    value={mattressSizeOf(p) ?? ""}
                    onChange={(e) => {
                      const size = MATTRESS_SIZES.find(
                        ([name]) => name === e.target.value,
                      );
                      if (size)
                        edit({
                          ...draft,
                          parameters: {
                            ...p,
                            mattressWidth: size[1],
                            mattressLength: size[2],
                          },
                        });
                    }}
                  >
                    <option value="" disabled>
                      Custom (not a standard size)
                    </option>
                    {MATTRESS_SIZES.map(([name, w, l]) => (
                      <option key={name} value={name}>
                        {name} ({inches(w)} x {inches(l)} in)
                      </option>
                    ))}
                  </select>
                </ParamRow>
              )}
              {fieldsFor(draft).map(([key, label, min, max]) => {
                const integer = integerFieldsFor(draft).includes(key);
                const v = p[key];
                const invalid = !(v >= min && v <= max);
                if (!integer && unitOf(key) === "mm")
                  return (
                    <ParamRow
                      key={key}
                      label={label}
                      note={
                        Number.isFinite(v)
                          ? `${Math.round(v * 10) / 10} mm`
                          : "—"
                      }
                      range={`${inches(min)} to ${inches(max)} in`}
                      invalid={invalid}
                    >
                      <InchInput
                        mm={v}
                        invalid={invalid}
                        onChange={(next) =>
                          edit({
                            ...draft,
                            parameters: { ...p, [key]: next },
                          })
                        }
                      />
                    </ParamRow>
                  );
                if (key === "undermount")
                  return (
                    <ParamRow key={key} label="Drawer runners" wide>
                      <select
                        className={cn(inputClass, "px-2.5 py-1.5")}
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
                        <option value={1}>Undermount (Blum TANDEM 563H)</option>
                      </select>
                    </ParamRow>
                  );
                return (
                  <ParamRow
                    key={key}
                    label={label}
                    range={`${min} to ${max}${integer ? "" : unitOf(key)}`}
                    invalid={invalid}
                  >
                    <input
                      type="number"
                      className={cn(
                        inputClass,
                        "px-2.5 py-1.5 text-right tabular-nums",
                        invalid && "border-red-600",
                      )}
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
                  </ParamRow>
                );
              })}
              <p className="pt-3 text-body-subtle text-xs">
                Runner allowance is provisional. Set it from the exact hardware
                drawing before machining.
              </p>
            </div>
          </Panel>
        </div>
      )}

      {tab === "materials" && (
        <MaterialsTab
          draft={draft}
          form={form}
          parts={parts}
          budget={budget}
          schedule={schedule}
          blocked={blocked}
          edit={edit}
          onExportCsv={() => exportFile("csv")}
        />
      )}

      {tab === "render" && (
        <Panel className="border-t-0 pt-0">
          <PanelHeading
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
          <div className="pb-2">
            <textarea
              aria-label="Generated rendering prompt"
              className={inputClass}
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
        </Panel>
      )}

      {tab === "build" && <BuildPackTab draft={draft} revision={revision} />}

      {tab === "release" && (
        <div className="grid gap-x-12 gap-y-8 lg:grid-cols-2">
          <Panel className="border-t-0 pt-0">
            <PanelHeading
              title={`${GATES.filter(([k]) => draft.checks[k]).length} of ${GATES.length} decisions checked`}
              description="Your recorded review checks, not automated engineering approval. Editing the design clears them."
            />
            <div className="grid gap-3 pb-2">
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
          </Panel>
          <Panel className="border-t-0 pt-0">
            <PanelHeading
              title="Take the study to your maker"
              description={EXPORT_NOTICE}
            />
            <FileList
              disabled={blocked}
              files={(
                [
                  ["json", "Design parameters", "JSON, portable revision"],
                  ["csv", "Materials schedule", "CSV, net components"],
                  ["scad", "CAD study model", "OpenSCAD, solids"],
                  ["dxf", "Front elevation", "DXF, mm lines"],
                  [
                    "cadquery",
                    "STEP conversion",
                    "CadQuery Python, run locally",
                  ],
                ] as const
              ).map(
                ([key, title, description]) =>
                  [title, description, () => exportFile(key)] as const,
              )}
            />
            <p className="pt-3 text-body-subtle text-xs">
              Rattan is an aperture panel and leather a flat blank. Sculpted
              profiles, radii, joints, cane retention and runner machining are
              unresolved.
            </p>
          </Panel>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Materials & costs tab: the per-unit total and its split first, the cost
   allowances as a build-up (each line shows its unit and what it adds), the
   material palette with swatches, and the component schedule with identical
   parts merged into one line. Display only: the numbers come from
   costEstimate / materialSchedule, and the CSV export is unchanged.
--------------------------------------------------------------------------- */

type CostKey = keyof Concept["costs"];
type Material = Part["material"];

const MATERIAL_SWATCH: Record<Material, string> = {
  oak: "#d6b68d",
  drawer: "#8f7a5c",
  cane: "repeating-linear-gradient(45deg,#e9dcc0 0 3px,#bfa77a 3px 4px)",
  leather: "#5e4630",
};
const MATERIAL_LABEL: Record<Material, string> = {
  oak: "Primary wood",
  drawer: "Drawer box stock",
  cane: "Rattan",
  leather: "Leather",
};
const MATERIAL_ORDER: Material[] = ["oak", "drawer", "cane", "leather"];
/** Which part material each palette field specifies (finish has no parts). */
const FIELD_MATERIAL: Record<string, Material | undefined> = {
  wood: "oak",
  cane: "cane",
  leather: "leather",
};
const COST_LABEL = Object.fromEntries(COST_FIELDS) as Record<CostKey, string>;
const SEGMENT_COLOR = ["#c9a473", "#1a1a1a", "#8a8880", "#e3e0d8"];

const usd2 = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Identical parts (same material, name and net size) as one line with a quantity. */
function mergedParts(parts: Part[]) {
  const rows = new Map<
    string,
    { material: Material; label: string; size: number[]; ids: string[] }
  >();
  for (const part of parts) {
    const label = part.label.replace(/\s+\d+\b/g, "").replace(/ [AB]$/, "");
    const size = [part.w, part.d, part.h];
    const key = [part.material, label, ...size].join("|");
    const row = rows.get(key);
    if (row) row.ids.push(part.id);
    else
      rows.set(key, { material: part.material, label, size, ids: [part.id] });
  }
  return [...rows.values()];
}

function Swatch(props: { fill: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block shrink-0 border border-line",
        props.className,
      )}
      style={{ background: props.fill }}
    />
  );
}

function AffixInput(props: {
  value: number;
  onChange: (value: number) => void;
  prefix?: string;
  suffix?: string;
  max?: number;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex h-10 items-center rounded-(--radius-control) border border-line bg-background transition-colors focus-within:border-body hover:border-body",
        props.className,
      )}
    >
      {props.prefix && (
        <span aria-hidden="true" className="pl-3 text-body-subtle">
          {props.prefix}
        </span>
      )}
      <input
        type="number"
        aria-label={props.label}
        className="h-full w-full min-w-0 rounded-none border-0 bg-transparent px-2 tabular-nums focus:ring-0"
        min={0}
        max={props.max ?? 100000}
        step={0.25}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
      {props.suffix && (
        <span aria-hidden="true" className="pr-3 text-body-subtle">
          {props.suffix}
        </span>
      )}
    </span>
  );
}

function MaterialsTab(props: {
  draft: Concept;
  form: (typeof FORM_KEYS)[number];
  parts: Part[];
  budget: ReturnType<typeof costEstimate> | null;
  schedule: ReturnType<typeof materialSchedule> | null;
  blocked: boolean;
  edit: (next: Concept) => void;
  onExportCsv: () => void;
}) {
  const { draft, form, parts, budget, schedule, blocked, edit } = props;
  const [filter, setFilter] = useState<"all" | Material>("all");
  const c = draft.costs;
  const setCost = (key: CostKey) => (value: number) =>
    edit({ ...draft, costs: { ...c, [key]: value } });

  // `leather` and `slide` are priced each, once per drawer and per door.
  const units = budget ? budget.drawers + budget.doors : 0;
  const lines = (
    [
      ["oak", 1],
      ["drawer", 1],
      ["cane", 1],
      ["leather", units],
      ["slide", units],
      ["other", 1],
      ["finish", 1],
    ] as [CostKey, number][]
  ).map(([key, count]) => ({
    key,
    each: key === "leather" || key === "slide",
    count,
    amount: c[key] * count,
  }));
  const largest = Math.max(1, ...lines.map((line) => line.amount));
  const contingency = budget ? budget.total - budget.subtotal : 0;
  const segments: [string, number][] = budget
    ? [
        ["Materials & hardware", budget.materials],
        ["Labor", budget.labor],
        ["Packaging", c.packaging],
        ["Contingency", contingency],
      ]
    : [];
  const share = (n: number) =>
    budget && budget.total > 0 ? (n / budget.total) * 100 : 0;
  const money = (n: number) => (budget ? usd2(n) : "—");
  const fittings =
    budget &&
    (form === "faceted"
      ? `${budget.doors} doors / hinge sets`
      : form === "credenza"
        ? `${budget.doors} doors / hinge sets, ${budget.drawers} drawers / runner sets`
        : `${budget.drawers} drawers / runner sets / pulls`);

  const merged = useMemo(() => mergedParts(parts), [parts]);
  const countOf = (m: Material) => schedule?.byMaterial[m]?.count ?? 0;
  const groups = MATERIAL_ORDER.filter(
    (m) => countOf(m) > 0 && (filter === "all" || filter === m),
  ).map((m) => ({ m, rows: merged.filter((part) => part.material === m) }));
  const chips: ["all" | Material, string, number][] = [
    ["all", "All parts", parts.length],
    ...MATERIAL_ORDER.filter((m) => countOf(m) > 0).map(
      (m): ["all" | Material, string, number] => [
        m,
        MATERIAL_LABEL[m],
        countOf(m),
      ],
    ),
  ];
  const groupHeading = "font-medium font-sans";
  const row = "flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5";

  return (
    <>
      <Panel className="border-t-0 pt-0">
        <div className="flex flex-wrap items-center gap-x-12 gap-y-6 pb-5">
          <div className="min-w-[220px] flex-1">
            <p className="text-body-subtle text-sm">Estimated cost per unit</p>
            <p className="font-sans text-5xl tabular-nums leading-tight">
              {budget ? usd(budget.total) : "—"}
            </p>
            <p className="text-body-subtle text-sm">
              Illustrative repeat-batch budget in USD. Replace with a quote.
            </p>
          </div>
          {budget && (
            <div className="min-w-0 flex-[3_1_480px] space-y-3">
              <div
                role="img"
                aria-label={`Share of unit cost: ${segments
                  .map(([label, n]) => `${label} ${Math.round(share(n))}%`)
                  .join(", ")}`}
                className="flex h-7 gap-0.5"
              >
                {segments.map(([label, n], i) => (
                  <span
                    key={label}
                    className="min-w-0.5"
                    style={{
                      width: `${share(n)}%`,
                      background: SEGMENT_COLOR[i],
                    }}
                  />
                ))}
              </div>
              <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {segments.map(([label, n], i) => (
                  <div key={label} className="flex items-start gap-2.5">
                    <Swatch
                      fill={SEGMENT_COLOR[i]}
                      className="mt-1 size-3 border-body"
                    />
                    <div>
                      <dt className="text-body-subtle text-sm">{label}</dt>
                      <dd className="font-sans text-xl tabular-nums">
                        {usd(n)}
                      </dd>
                      <dd className="text-body-subtle text-sm tabular-nums">
                        {Math.round(share(n))}% of unit
                      </dd>
                    </div>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
        <p className="pb-2 text-body-subtle text-sm">
          Not included: mirror, freight, taxes, tooling and profit. Allowances
          don't scale with size.
        </p>
      </Panel>

      <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel>
          <PanelHeading
            title="Cost build-up"
            description="Edit any allowance. Each line shows what it adds to the unit."
          />
          <div className="flex items-baseline justify-between gap-4 pb-1">
            <h4 className={groupHeading}>Materials and hardware</h4>
            <p className="font-sans tabular-nums">
              {money(budget?.materials ?? 0)}
            </p>
          </div>
          {fittings && (
            <p className="pb-2 text-body-subtle text-sm">{fittings}</p>
          )}
          {lines.map((line) => (
            <label
              key={line.key}
              className={cn(row, "border-line-subtle border-t")}
            >
              <span className="min-w-[180px] flex-1">
                <span className="block">{COST_LABEL[line.key]}</span>
                <span className="mt-1.5 block h-1 bg-line-subtle">
                  <span
                    className="block h-1"
                    style={{
                      width: `${budget ? (line.amount / largest) * 100 : 0}%`,
                      background: SEGMENT_COLOR[0],
                    }}
                  />
                </span>
              </span>
              <span className="w-16 text-right text-body-subtle text-sm tabular-nums">
                {line.each && budget ? `${line.count} ×` : ""}
              </span>
              <AffixInput
                className="w-32"
                prefix="$"
                value={c[line.key]}
                onChange={setCost(line.key)}
              />
              <span className="w-24 text-right tabular-nums">
                {money(line.amount)}
              </span>
            </label>
          ))}

          <div className="mt-2 flex items-baseline justify-between gap-4 border-line-subtle border-t pt-4 pb-1">
            <h4 className={groupHeading}>Labor</h4>
            <p className="font-sans tabular-nums">
              {money(budget?.labor ?? 0)}
            </p>
          </div>
          <div className={cn(row, "pb-4")}>
            <label className="flex items-center gap-2.5">
              {COST_LABEL.hours}
              <AffixInput
                className="w-28"
                suffix="h"
                value={c.hours}
                onChange={setCost("hours")}
              />
            </label>
            <span aria-hidden="true" className="text-body-subtle">
              ×
            </span>
            <label className="flex items-center gap-2.5">
              {COST_LABEL.rate}
              <AffixInput
                className="w-32"
                prefix="$"
                value={c.rate}
                onChange={setCost("rate")}
              />
            </label>
          </div>

          <label className={cn(row, "border-line-subtle border-t py-3.5")}>
            <span className={cn(groupHeading, "min-w-[180px] flex-1")}>
              Packaging
            </span>
            <AffixInput
              className="w-32"
              prefix="$"
              value={c.packaging}
              onChange={setCost("packaging")}
            />
            <span className="w-24 text-right font-sans tabular-nums">
              {money(c.packaging)}
            </span>
          </label>

          <div className="flex justify-between gap-4 border-line-subtle border-t py-3.5">
            <span>Before contingency</span>
            <span className="tabular-nums">{money(budget?.subtotal ?? 0)}</span>
          </div>
          <label className={cn(row, "pb-4")}>
            <span className="min-w-[180px] flex-1">Contingency</span>
            <AffixInput
              className="w-28"
              suffix="%"
              value={c.contingency}
              onChange={setCost("contingency")}
            />
            <span className="w-24 text-right tabular-nums">
              {money(contingency)}
            </span>
          </label>
          <div className="flex items-baseline justify-between gap-4 border-body border-t py-4">
            <span>Per unit</span>
            <span className="font-sans text-2xl tabular-nums">
              {money(budget?.total ?? 0)}
            </span>
          </div>
        </Panel>

        <Panel>
          <PanelHeading
            title="Material palette"
            description="What the maker is asked to source and sample."
          />
          {MATERIAL_FIELDS.map(([key, label]) => {
            const m = FIELD_MATERIAL[key];
            return (
              <label
                key={key}
                className="flex gap-4 border-line-subtle border-t py-4"
              >
                <Swatch
                  className="size-16"
                  fill={
                    m
                      ? MATERIAL_SWATCH[m]
                      : "linear-gradient(135deg,#d6b68d 50%,#e6cda8 50%)"
                  }
                />
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="flex flex-wrap justify-between gap-x-3 text-body-subtle text-sm">
                    <span>{label}</span>
                    {m && schedule && (
                      <span className="tabular-nums">
                        {countOf(m)
                          ? `${countOf(m)} parts${m === "oak" ? `, ${schedule.oakBoardFeet} bd ft net` : ""}`
                          : "No parts in this form"}
                      </span>
                    )}
                  </span>
                  <input
                    className={inputClass}
                    maxLength={4000}
                    value={draft[key]}
                    onChange={(e) => edit({ ...draft, [key]: e.target.value })}
                  />
                </span>
              </label>
            );
          })}
          <p className="border-line-subtle border-t pt-3 text-body-subtle text-sm">
            Still open for engineering: drawer stock, cane retention and leather
            hole spacing.
          </p>
        </Panel>
      </div>

      <Panel>
        <PanelHeading
          title="Component schedule"
          description={`Identical parts are merged into one line with a quantity. Net sizes only; add joint, machining, cane retention and yield allowances before buying or cutting.${schedule ? ` Oak net volume ${schedule.oakBoardFeet} board feet (not an order quantity).` : ""}`}
          action={
            <button
              type="button"
              className={buttonClass}
              disabled={blocked}
              onClick={props.onExportCsv}
            >
              Export CSV
            </button>
          }
        />
        <ViewSwitch
          label="Show parts of"
          views={chips.map(
            ([key, label, count]): ["all" | Material, string] => [
              key,
              `${label} ${count}`,
            ],
          )}
          value={filter}
          onChange={(next: "all" | Material) => setFilter(next)}
        />
        <div className="max-h-[640px] overflow-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="sticky top-0 bg-background">
              <tr className="border-line-subtle border-b text-body-subtle">
                <th className="py-2 pr-3 font-normal">Component</th>
                <th className="px-3 py-2 text-right font-normal">Qty</th>
                <th className="px-3 py-2 font-normal">Net W × D × H in</th>
                <th className="px-3 py-2 font-normal">mm</th>
                <th className="py-2 pl-3 font-normal">Part</th>
              </tr>
            </thead>
            {groups.map(({ m, rows }) => (
              <tbody key={m}>
                <tr className="border-line-subtle border-b">
                  <th colSpan={5} scope="colgroup" className="pt-5 pb-2">
                    <span className="flex items-center gap-2.5 font-medium font-sans">
                      <Swatch fill={MATERIAL_SWATCH[m]} className="size-3.5" />
                      {MATERIAL_LABEL[m]}
                      <span className="font-normal text-body-subtle tabular-nums">
                        {countOf(m)} parts in {rows.length} sizes
                      </span>
                    </span>
                  </th>
                </tr>
                {rows.map((part) => (
                  <tr key={part.ids[0]} className="border-line-subtle border-b">
                    <td className="py-2 pr-3">{part.label}</td>
                    <td className="px-3 py-2 text-right font-sans tabular-nums">
                      × {part.ids.length}
                    </td>
                    <td className="px-3 py-2 tabular-nums">
                      {part.size.map(inches).join(" × ")}
                    </td>
                    <td className="px-3 py-2 text-body-subtle tabular-nums">
                      {part.size.map(mm).join(" × ")}
                    </td>
                    <td className="py-2 pl-3 text-body-subtle tabular-nums">
                      {part.ids.length > 1
                        ? `${part.ids[0]} +${part.ids.length - 1}`
                        : part.ids[0]}
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </Panel>
    </>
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
    <Panel className="border-t-0 pt-0">
      <PanelHeading
        title="Saved build packs"
        description="Current finished packs: folders in the repo, or zips in the owner's private Google Drive that open only for accounts they are shared with."
      />
      <ul className="grid gap-4 pb-2 text-sm">
        {SAVED_BUILD_PACKS.map((p) => (
          <li key={`${p.concept}-r${p.revision}`} className="space-y-1">
            <a
              href={p.href}
              target="_blank"
              rel="noopener noreferrer"
              className={opsTextLinkClass}
            >
              {p.title}, revision {p.revision} ({p.format})
            </a>
            <p className="text-body-subtle">{p.summary}</p>
            <p className="text-body-subtle">Concept {p.concept}</p>
          </li>
        ))}
      </ul>
    </Panel>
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
      <Panel>
        <PanelHeading
          title="Build pack"
          description="Shop cut list, sheet layout, CNC DXF and 3D model."
        />
        <div className="pb-2">
          <Notice ok={false}>
            <ul className="list-disc pl-4">
              {reasons.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </Notice>
        </div>
      </Panel>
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
      "HTML, Letter landscape, one page per sheet",
      () =>
        download(
          `${stem}-cut-sheet.html`,
          toBuildPackHtml(draft, { revision }),
          "text/html",
        ),
    ],
    [
      "Cut list",
      "CSV, inches exact + 1/16, mm",
      () => download(`${stem}-cut-list.csv`, toCutListCsv(draft), "text/csv"),
    ],
    ...cncDxfFiles(draft).map((f): [string, string, () => void] => [
      `CNC DXF, ${f.label}`,
      "DXF R12, inches, net part outlines",
      () => download(`${stem}-${f.name}`, f.text, "application/dxf"),
    ]),
    [
      "3D model",
      "GLB, carcass, boxes, placeholder slides",
      () =>
        download(
          `${stem}.glb`,
          toGlb(buildAssembly(draft), draft.name),
          "model/gltf-binary",
        ),
    ],
    [
      "Assembly boxes",
      "JSON, input for the STEP / STL script",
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
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-2">
        <Panel>
          <PanelHeading
            title="Drawers and slides"
            description={`${frac16(BUILD_PACK_SPEC.boxSide)} in solid boxes, ${frac16(BUILD_PACK_SPEC.bottomThickness)} in luan bottoms, ${fit.kind === "undermount" ? "undermount runners" : "side-mount slides"} with ${frac16(fit.clearance)} in clearance each side. Inches.`}
          />
          <div className="grid gap-2 pb-2 text-sm">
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
        </Panel>
        <Panel>
          <PanelHeading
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
          <FileList files={files} />
        </Panel>
      </div>
      <Panel>
        <PanelHeading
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
                  <th key={h} className="py-2 pr-4 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.letter} className="border-line-subtle border-b">
                  <td className="py-2 pr-4 font-sans">{r.letter}</td>
                  <td className="py-2 pr-4">{r.name}</td>
                  <td className="py-2 pr-4">×{r.qty}</td>
                  <td className="py-2 pr-4 tabular-nums">
                    {r.lengthFrac}{" "}
                    <span className="text-body-subtle text-xs">
                      {r.lengthIn.toFixed(3)}
                    </span>
                  </td>
                  <td className="py-2 pr-4 tabular-nums">
                    {r.widthFrac}{" "}
                    <span className="text-body-subtle text-xs">
                      {r.widthIn.toFixed(3)}
                    </span>
                  </td>
                  <td className="py-2 pr-4">{r.thicknessFrac}</td>
                  <td className="py-2 pr-4">{r.material}</td>
                  <td className="py-2 pr-4">{r.sheet}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel>
        <PanelHeading
          title="Print view"
          description="The pages Print cut sheet sends to the printer (Letter landscape, one per sheet)."
        />
        <div className="grid gap-4 rounded-(--radius-control) bg-[#E2E0DB] p-4 md:p-6">
          {pages.map((pg) => (
            <img
              key={pg.title}
              className="mx-auto w-full max-w-[1050px] bg-white"
              alt={pg.title}
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(pg.svg)}`}
            />
          ))}
        </div>
      </Panel>
    </div>
  );
}
