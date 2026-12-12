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
  overallSize,
  partMesh,
  seedFor,
} from "~/utils/furniture-studio";
import type { ScenePart, SceneView } from "./furniture-model-scene.client";
import { opsTextLinkClass } from "./ops-shell";

/* ---------------------------------------------------------------------------
   Model gallery for /ops/design: one entry per Furniture Studio form, drawn
   from that form's seed concept. The 3/4 and Front views are saved AI concept
   renders (fal); Side, Top and 3D model are the live net part list, so they
   follow `furniture-studio.js` whenever a seed changes.

   "Less, but better": the picture sits on the page with nothing printed over
   it, a hairline, then the name and overall size. No card, no orange (it is
   kept for a primary button's hover).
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

const MATERIALS: Record<Part["material"], number> = {
  oak: 0xd2b083,
  drawer: 0xe6d9c0,
  cane: 0xeadbae,
  leather: 0x7a4b2e,
};
const WALNUT = 0x7a5238;
const FLOOR = 0xd6d3cc;

const VIEWS: [View, string][] = [
  ["iso", "3/4"],
  ["front", "Front"],
  ["side", "Side"],
  ["top", "Top"],
  ["model", "3D"],
];

const inches = (mm: number) => frac16(mm / MM_PER_IN);

/** Overall size on one line, worded like the workbench drawing's caption. */
export const sizeLine = (width: string, depth: string, height: string) =>
  `${width} W × ${depth} D × ${height} H in`;

/**
 * View switch and caption for a picture, set beneath it so nothing is printed
 * over the furniture. The view in use is Ink and underlined; the rest are
 * Graphite.
 */
export function ViewSwitch<T extends string>({
  label,
  views,
  value,
  onChange,
  caption,
}: {
  label: string;
  views: [T, string][];
  value: T;
  onChange: (view: T) => void;
  caption?: React.ReactNode;
}) {
  return (
    <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-6">
      {/* biome-ignore lint/a11y/useSemanticElements: a button group, not a form fieldset */}
      <div role="group" aria-label={label} className="-ml-1.5 flex">
        {views.map(([key, text]) => (
          <button
            key={key}
            type="button"
            aria-pressed={value === key}
            onClick={() => onChange(key)}
            className={cn(
              "px-1.5 py-1.5 underline-offset-[6px] transition-colors",
              value === key
                ? "text-body underline decoration-body"
                : "text-body-subtle hover:text-body",
            )}
          >
            {text}
          </button>
        ))}
      </div>
      {caption ? (
        <p className="min-w-0 truncate py-1.5 text-body-subtle text-sm">
          {caption}
        </p>
      ) : null}
    </div>
  );
}

function modelFor(form: Form) {
  const seed = seedFor(form);
  const walnut = /walnut/i.test(seed.wood);
  const color = (key: Part["material"]) =>
    key === "oak" && walnut ? WALNUT : MATERIALS[key];
  const parts = conceptParts(seed);
  return {
    form,
    seed,
    size: overallSize(seed),
    warnings: designIssues(seed),
    partCount: parts.length,
    edgeColor: walnut ? 0x3a2618 : 0x6b5540,
    sceneParts: parts.map((part): ScenePart => {
      const mesh = partMesh(part);
      return {
        id: part.id,
        label: part.label,
        dim: `${[part.w, part.d, part.h].map(inches).join(" × ")} in`,
        color: color(part.material),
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
    <div>
      <div
        ref={stage}
        className={cn(
          "relative aspect-[4/3] overflow-hidden rounded-(--radius-control) bg-[#E2E0DB]",
          // Touch drags orbit the drawing; over a photo they scroll the page.
          photo
            ? "cursor-default"
            : "cursor-grab touch-none active:cursor-grabbing",
        )}
      >
        {failed && !photo && (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-body-subtle text-sm">
            This browser could not start 3D drawing, so the model cannot be
            shown here.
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
      </div>
      <ViewSwitch
        label={`View of ${name}`}
        views={VIEWS.filter(
          ([key]) => renders || (key !== "iso" && key !== "front"),
        )}
        value={view}
        onChange={(next) => {
          setTip(null);
          setView(next);
        }}
        caption={
          photo
            ? "AI concept render, not to scale"
            : tip
              ? `${tip.label}, ${tip.dim}`
              : "Drag to turn, hover a part for its size"
        }
      />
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
    <article className="flex min-w-0 flex-col">
      <ModelStage model={model} />
      <div className="mt-3 flex flex-col gap-x-6 gap-y-1 border-line-subtle border-t pt-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-medium font-sans text-[17px] leading-snug">
            {seed.name}
          </h3>
          <p className="mt-1 text-body-subtle text-sm">
            {seed.wood}, {model.partCount} parts
          </p>
        </div>
        <p className="shrink-0 text-[17px] tabular-nums leading-snug sm:text-right">
          {sizeLine(
            inches(size.width),
            inches(size.depth),
            inches(size.height),
          )}
          <span className="mt-1 block text-body-subtle text-sm">
            {size.width} × {size.depth} × {size.height} mm
          </span>
        </p>
      </div>
      {model.warnings.map((warning) => (
        <p key={warning} className="mt-3 text-sm">
          {warning}
        </p>
      ))}
      <p className="mt-3">
        <button
          type="button"
          onClick={() => onOpen(model.form)}
          className={opsTextLinkClass}
        >
          Open in workbench
        </button>
      </p>
    </article>
  );
}

export function FurnitureModels({
  onOpen,
  children,
}: {
  onOpen: (form: Form) => void;
  /** More cards for the same grid: the reference models not yet forms. */
  children?: React.ReactNode;
}) {
  const models = useMemo(() => FORM_KEYS.map(modelFor), []);
  return (
    <section aria-labelledby="studio-models" className="space-y-6">
      <h2
        id="studio-models"
        className="scroll-mt-32 font-sans text-xl tracking-wide md:scroll-mt-36"
      >
        Models
      </h2>
      <div className="grid gap-x-8 gap-y-14 lg:grid-cols-2">
        {models.map((model) => (
          <ModelCard key={model.form} model={model} onOpen={onOpen} />
        ))}
        {children}
      </div>
      <p className="max-w-2xl pt-4 text-body-subtle text-sm">
        3/4 and Front are AI concept renders: not product photos, and not to the
        model’s dimensions. The Bosco pair shows the bed as built, a king, not
        the model’s queen. Side, Top and 3D are drawn from the part list at net
        sizes, without joinery or machining allowances. Cards marked “Your 3D
        model” are your own files from Drive, not forms yet: every view of them,
        3/4 and Front included, is drawn from the model at its scale.
      </p>
    </section>
  );
}
