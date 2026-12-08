import { useEffect, useRef, useState } from "react";
import { cn } from "~/utils/cn";
import { frac16 } from "~/utils/furniture-build-pack";
import { driveUrl, REFERENCE_MODELS } from "~/utils/furniture-reference-models";
import { FORMS } from "~/utils/furniture-studio";
import type { ReferenceView } from "./furniture-reference-scene.client";

/* ---------------------------------------------------------------------------
   Reference models for /ops/design: the owner's own furniture GLBs, scaled
   and compressed (see `app/utils/furniture-reference-models.js`). Each card
   loads its model only when asked, so the page does not pull 12 MB of
   models up front.
--------------------------------------------------------------------------- */

type Reference = (typeof REFERENCE_MODELS)[number];
type Form = keyof typeof FORMS;

const URLS = import.meta.glob<string>(
  "../../assets/furniture-studio/reference/*.glb",
  { query: "?url", import: "default", eager: true },
);
const urlFor = (key: string) =>
  URLS[`../../assets/furniture-studio/reference/${key}.glb`];

const FLOOR = 0xd6d3cc;
const VIEWS: [ReferenceView, string][] = [
  ["model", "3D"],
  ["front", "Front"],
  ["side", "Side"],
  ["top", "Top"],
];

function ReferenceStage({ model }: { model: Reference }) {
  const [state, setState] = useState<"idle" | "loading" | "ready" | "failed">(
    "idle",
  );
  const [view, setView] = useState<ReferenceView>("model");
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<{
    setView: (view: ReferenceView) => void;
    dispose: () => void;
  } | null>(null);

  useEffect(() => {
    if (state !== "loading") return;
    let cancelled = false;
    import("./furniture-reference-scene.client")
      .then(({ mountReferenceScene }) =>
        stage.current
          ? mountReferenceScene(stage.current, urlFor(model.key), {
              floorColor: FLOOR,
              view: "model",
            })
          : null,
      )
      .then((mounted) => {
        if (!mounted) return;
        if (cancelled) return mounted.dispose();
        scene.current = mounted;
        setState("ready");
      })
      .catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
    };
  }, [state, model.key]);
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
        state === "ready" && "cursor-grab touch-none active:cursor-grabbing",
      )}
    >
      {state !== "ready" && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
          {state === "failed" ? (
            <p className="text-body-subtle text-sm">
              This model could not be loaded or drawn in this browser.
            </p>
          ) : (
            <button
              type="button"
              disabled={state === "loading"}
              onClick={() => setState("loading")}
              className="border border-line bg-background px-4 py-2 text-sm transition-colors hover:border-body disabled:opacity-60"
            >
              {state === "loading" ? "Loading…" : "Load 3D model"}
            </button>
          )}
        </div>
      )}
      {state === "ready" && (
        // biome-ignore lint/a11y/useSemanticElements: a button group, not a form fieldset
        <div
          role="group"
          aria-label={`View of ${model.name}`}
          className="absolute bottom-3 left-3 flex flex-wrap gap-1"
        >
          {VIEWS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => {
                setView(key);
                scene.current?.setView(key);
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
      )}
      <span className="absolute top-3 right-3 border border-line bg-background px-2 py-1 text-[11px] text-body-subtle">
        Owner's GLB · scaled
      </span>
    </div>
  );
}

function ReferenceCard({
  model,
  onOpen,
}: {
  model: Reference;
  onOpen: (form: Form) => void;
}) {
  const [width, height, depth] = model.size;
  const form = model.form as Form | null;
  return (
    <article className="flex min-w-0 flex-col overflow-hidden border border-line-subtle bg-background">
      <ReferenceStage model={model} />
      <div className="flex flex-1 flex-col gap-3 px-5 pt-4 pb-5">
        <div>
          <p className="text-[11px] text-body-subtle uppercase tracking-widest">
            {form ? `In the studio · ${FORMS[form].label}` : "Not a form yet"}
          </p>
          <h3 className="mt-0.5 font-sans text-xl">{model.name}</h3>
        </div>
        <dl className="grid grid-cols-3 gap-3 border-line-subtle border-t pt-3">
          {(
            [
              ["Width", width],
              ["Depth", depth],
              ["Height", height],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] text-body-subtle uppercase tracking-wider">
                {label}
              </dt>
              <dd className="mt-0.5 font-medium text-lg tabular-nums">
                {frac16(value)} in
                <small className="block font-normal text-body-subtle text-xs">
                  {Math.round(value * 25.4)} mm
                </small>
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-body-subtle text-sm">
          <span className="text-body">Scale:</span> {model.scaleFrom}.
        </p>
        <p className="text-body-subtle text-sm">
          <span className="text-body">Listing:</span>{" "}
          {model.listing ? (
            <>
              {model.listing.title}, {model.listing.size}.
            </>
          ) : (
            "none found in the store."
          )}
        </p>
        {model.notes.map((note) => (
          <p
            key={note}
            className="border-line border-l-[3px] pl-2.5 text-body-subtle text-sm"
          >
            {note}
          </p>
        ))}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {form && (
            <button
              type="button"
              onClick={() => onOpen(form)}
              className="inline-flex items-center justify-center border border-line px-4 py-2 text-sm transition-colors hover:border-body"
            >
              Open {FORMS[form].label.toLowerCase()} in workbench
            </button>
          )}
          <a
            href={driveUrl(model.driveId)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center border border-line px-4 py-2 text-sm transition-colors hover:border-body"
          >
            Original in Drive ({model.sourceMb} MB)
          </a>
        </div>
      </div>
    </article>
  );
}

export function FurnitureReferenceModels({
  onOpen,
}: {
  onOpen: (form: Form) => void;
}) {
  return (
    <section
      aria-labelledby="studio-reference"
      className="mt-12 space-y-5 border-line-subtle border-t pt-10"
    >
      <div className="max-w-3xl space-y-1">
        <h2 id="studio-reference" className="font-sans text-xl tracking-wide">
          Reference models
        </h2>
        <p className="text-body-subtle text-sm">
          Your own 3D models from Google Drive, compressed for the browser and
          scaled to inches. The files carry no unit, so each card says which
          dimension set its scale and where the model and the product listing
          disagree. Three are already parametric forms; the rest are reference
          only until each one is built as a form.
        </p>
      </div>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {REFERENCE_MODELS.map((model) => (
          <ReferenceCard key={model.key} model={model} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}
