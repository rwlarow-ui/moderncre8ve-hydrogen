import { useEffect, useMemo, useRef, useState } from "react";
import apronIso from "~/assets/furniture-studio/apron.jpg?url";
import apronFront from "~/assets/furniture-studio/apron-front.jpg?url";
import bedIso from "~/assets/furniture-studio/bed.jpg?url";
import bedFront from "~/assets/furniture-studio/bed-front.jpg?url";
import cabinetIso from "~/assets/furniture-studio/cabinet.jpg?url";
import cabinetFront from "~/assets/furniture-studio/cabinet-front.jpg?url";
import credenzaIso from "~/assets/furniture-studio/credenza.jpg?url";
import credenzaFront from "~/assets/furniture-studio/credenza-front.jpg?url";
import facetedIso from "~/assets/furniture-studio/faceted.jpg?url";
import facetedFront from "~/assets/furniture-studio/faceted-front.jpg?url";
import panelbedIso from "~/assets/furniture-studio/panelbed.jpg?url";
import panelbedFront from "~/assets/furniture-studio/panelbed-front.jpg?url";
import slatbedIso from "~/assets/furniture-studio/slatbed.jpg?url";
import slatbedFront from "~/assets/furniture-studio/slatbed-front.jpg?url";
import { cn } from "~/utils/cn";
import { frac16, MM_PER_IN } from "~/utils/furniture-build-pack";
import {
  conceptParts,
  designIssues,
  FORM_KEYS,
  FORMS,
  overallSize,
  partMesh,
  seedFor,
} from "~/utils/furniture-studio";
import type { ScenePart, SceneView } from "./furniture-model-scene.client";

/* ---------------------------------------------------------------------------
   Model gallery for /ops/design: one card per Furniture Studio form, drawn
   from that form's seed concept. The 3/4 and Front views are saved AI concept
   renders (fal); Side, Top and 3D model are the live net part list, so they
   follow `furniture-studio.js` whenever a seed changes.
--------------------------------------------------------------------------- */

type Form = (typeof FORM_KEYS)[number];
type Part = ReturnType<typeof conceptParts>[number];
type View = "iso" | "front" | SceneView;

/**
 * Concept renders per form. Concept visualization only: not product photos,
 * and they do not match the model's dimensions. Sources and prompts:
 * `docs/furniture-studio/renders/`.
 */
const RENDERS: Partial<Record<Form, { iso: string; front: string }>> = {
  cabinet: { iso: cabinetIso, front: cabinetFront },
  apron: { iso: apronIso, front: apronFront },
  bed: { iso: bedIso, front: bedFront },
  faceted: { iso: facetedIso, front: facetedFront },
  credenza: { iso: credenzaIso, front: credenzaFront },
  slatbed: { iso: slatbedIso, front: slatbedFront },
  panelbed: { iso: panelbedIso, front: panelbedFront },
};

const MATERIALS: Record<Part["material"], { label: string; color: number }> = {
  oak: { label: "Oak", color: 0xd2b083 },
  drawer: { label: "Drawer boxes", color: 0xe6d9c0 },
  cane: { label: "Cane", color: 0xeadbae },
  leather: { label: "Leather", color: 0x7a4b2e },
};
const WALNUT = { label: "Walnut", color: 0x7a5238 };
const FLOOR = 0xd6d3cc;

const VIEWS: [View, string][] = [
  ["iso", "3/4"],
  ["front", "Front"],
  ["side", "Side"],
  ["top", "Top"],
  ["model", "3D model"],
];

const inches = (mm: number) => frac16(mm / MM_PER_IN);
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

function modelFor(form: Form) {
  const seed = seedFor(form);
  const walnut = /walnut/i.test(seed.wood);
  const material = (key: Part["material"]) =>
    key === "oak" && walnut ? WALNUT : MATERIALS[key];
  const parts = conceptParts(seed);
  const counts = new Map<Part["material"], number>();
  for (const part of parts)
    counts.set(part.material, (counts.get(part.material) || 0) + 1);
  return {
    form,
    seed,
    size: overallSize(seed),
    warnings: designIssues(seed),
    partCount: parts.length,
    materials: [...counts].map(([key, count]) => ({
      ...material(key),
      key,
      count,
    })),
    edgeColor: walnut ? 0x3a2618 : 0x6b5540,
    sceneParts: parts.map((part): ScenePart => {
      const mesh = partMesh(part);
      return {
        id: part.id,
        label: part.label,
        dim: `${[part.w, part.d, part.h].map(inches).join(" × ")} in`,
        color: material(part.material).color,
        vertices: mesh.vertices,
        faces: mesh.faces,
      };
    }),
  };
}

type Model = ReturnType<typeof modelFor>;

function ModelStage({ model }: { model: Model }) {
  const renders = RENDERS[model.form];
  // A form with no saved concept renders yet opens on its 3D drawing.
  const [view, setView] = useState<View>(renders ? "iso" : "model");
  const [tip, setTip] = useState<ScenePart | null>(null);
  const [failed, setFailed] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<{
    setView: (view: SceneView) => void;
    dispose: () => void;
  } | null>(null);
  const photo = view === "iso" || view === "front";
  const { name } = model.seed;

  // The drawing is built the first time a drawn view is picked, then kept.
  useEffect(() => {
    if (photo) return;
    if (scene.current) {
      scene.current.setView(view);
      return;
    }
    let cancelled = false;
    import("./furniture-model-scene.client")
      .then(({ mountModelScene }) => {
        if (cancelled || !stage.current || scene.current) return;
        scene.current = mountModelScene(stage.current, model.sceneParts, {
          edgeColor: model.edgeColor,
          floorColor: FLOOR,
          view,
          onHover: setTip,
        });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [photo, view, model]);
  useEffect(
    () => () => {
      scene.current?.dispose();
      scene.current = null;
    },
    [],
  );

  return (
    <div
      ref={stage}
      className={cn(
        "relative aspect-[4/3] bg-[#E2E0DB]",
        // Touch drags orbit the drawing; over a photo they scroll the page.
        photo
          ? "cursor-default"
          : "cursor-grab touch-none active:cursor-grabbing",
      )}
    >
      {failed && !photo && (
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-body-subtle text-sm">
          This browser could not start 3D drawing, so the model cannot be shown
          here.
        </p>
      )}
      {renders &&
        (["iso", "front"] as const).map((key) => (
          <img
            key={key}
            src={renders[key]}
            alt={`AI concept render of the ${name}, ${key === "front" ? "front" : "three-quarter"} view`}
            width={1600}
            height={1195}
            loading="lazy"
            hidden={view !== key}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ))}
      {photo && (
        <span className="absolute top-3 right-3 border border-line bg-background px-2 py-1 text-[11px] text-body-subtle">
          AI concept render (fal) · not to scale
        </span>
      )}
      {tip && !photo && (
        <div className="pointer-events-none absolute top-3 right-3 max-w-[70%] border border-line bg-background px-2 py-1 text-xs">
          <b className="font-semibold">{tip.label}</b> · {tip.dim}
        </div>
      )}
      {/* biome-ignore lint/a11y/useSemanticElements: a button group, not a form fieldset */}
      <div
        role="group"
        aria-label={`View of ${name}`}
        className="absolute bottom-3 left-3 flex flex-wrap gap-1"
      >
        {VIEWS.filter(
          ([key]) => renders || (key !== "iso" && key !== "front"),
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => {
              setTip(null);
              setView(key);
            }}
            className={cn(
              "border px-2.5 py-1 font-medium text-xs",
              view === key
                ? "border-[#E0601B] bg-[#E0601B] text-[#1A1A1A]"
                : "border-line bg-background text-body hover:border-body",
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ModelCard({
  model,
  onOpen,
}: {
  model: Model;
  onOpen: (form: Form) => void;
}) {
  const { seed, size } = model;
  return (
    <article className="flex min-w-0 flex-col overflow-hidden border border-line-subtle bg-background">
      <ModelStage model={model} />
      <div className="flex flex-1 flex-col gap-3 px-5 pt-4 pb-5">
        <div>
          <p className="text-[11px] text-body-subtle uppercase tracking-widest">
            {FORMS[model.form].label}
          </p>
          <h3 className="mt-0.5 font-sans text-xl">{seed.name}</h3>
        </div>
        <p className="text-body-subtle text-sm">
          {FORMS[model.form].description}
        </p>
        <dl className="grid grid-cols-3 gap-3 border-line-subtle border-t pt-3">
          {(
            [
              ["Width", size.width],
              ["Depth", size.depth],
              ["Height", size.height],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] text-body-subtle uppercase tracking-wider">
                {label}
              </dt>
              <dd className="mt-0.5 font-medium text-lg tabular-nums">
                {inches(value)} in
                <small className="block font-normal text-body-subtle text-xs">
                  {value} mm
                </small>
              </dd>
            </div>
          ))}
        </dl>
        <ul className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-body-subtle text-sm">
          <li>{model.partCount} parts</li>
          {model.materials.map((m) => (
            <li key={m.key} className="flex items-center gap-1.5">
              <span
                className="inline-block size-[11px] border border-line"
                style={{ background: hex(m.color) }}
              />
              {m.label} · {m.count} part{m.count > 1 ? "s" : ""}
            </li>
          ))}
          <li>
            {seed.wood}, {seed.finish}
          </li>
        </ul>
        {model.warnings.map((warning) => (
          <p
            key={warning}
            className="border-line border-l-[3px] pl-2.5 text-body-subtle text-sm"
          >
            {warning}
          </p>
        ))}
        <div className="mt-auto pt-1">
          <button
            type="button"
            onClick={() => onOpen(model.form)}
            className="inline-flex items-center justify-center border border-line px-4 py-2 text-sm transition-colors hover:border-body"
          >
            Open in workbench
          </button>
        </div>
      </div>
    </article>
  );
}

export function FurnitureModels({ onOpen }: { onOpen: (form: Form) => void }) {
  const models = useMemo(() => FORM_KEYS.map(modelFor), []);
  return (
    <section aria-labelledby="studio-models" className="space-y-5">
      <div className="max-w-3xl space-y-1">
        <h2 id="studio-models" className="font-sans text-xl tracking-wide">
          Models
        </h2>
        <p className="text-body-subtle text-sm">
          The parametric models, from their seed concepts. The 3/4 and Front
          views are AI concept renders where one has been made. Side, Top and 3D
          model are drawings of the net part list that you can drag to turn,
          zoom, and hover for part names and sizes.
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {models.map((model) => (
          <ModelCard key={model.form} model={model} onOpen={onOpen} />
        ))}
      </div>
      <div className="max-w-3xl space-y-1.5 text-body-subtle text-sm">
        <p>
          Sizes, part counts and drawings come from the current seeds in{" "}
          <code>app/utils/furniture-studio.js</code>. The Side, Top and 3D model
          views are study drawings of net part sizes; joinery and machining
          allowances are not shown. The 3/4 and Front concept renders are AI
          images made from a text prompt: concept visualization only, not
          product photos, and they do not match the model’s dimensions. The
          Bosco pair was redrawn from the Bosco product photos as reference
          images, so it shows the bed as built (photographed as a king) rather
          than the model’s queen seed.
        </p>
        <p>
          Dimensions are overall, in inches to the nearest 1/16 with millimetres
          beneath.
        </p>
      </div>
    </section>
  );
}
