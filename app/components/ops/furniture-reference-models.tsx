import { useEffect, useRef, useState } from "react";
import { cn } from "~/utils/cn";
import { frac16 } from "~/utils/furniture-build-pack";
import { driveUrl, REFERENCE_MODELS } from "~/utils/furniture-reference-models";
import { FORMS } from "~/utils/furniture-studio";
import { sizeLine, ViewSwitch } from "./furniture-models";
import type { ReferenceView } from "./furniture-reference-scene.client";
import { opsTextLinkClass } from "./ops-shell";

/* ---------------------------------------------------------------------------
   Reference models for /ops/design: the owner's own furniture GLBs, scaled
   and compressed (see `app/utils/furniture-reference-models.js`). A ledger,
   one row per model. A model is fetched and drawn only when its row is asked
   for 3D, so the page does not pull 12 MB of models up front; the scale and
   listing notes open in the row too.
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

/** Mounted only while a row's 3D view is open, so it loads on mount. */
function ReferenceStage({ model }: { model: Reference }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [view, setView] = useState<ReferenceView>("model");
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<{
    setView: (view: ReferenceView) => void;
    dispose: () => void;
  } | null>(null);

  useEffect(() => {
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
      scene.current?.dispose();
      scene.current = null;
    };
  }, [model.key]);

  return (
    <div className="mt-4 max-w-2xl">
      <div
        ref={stage}
        className={cn(
          "relative aspect-[4/3] overflow-hidden rounded-(--radius-control) bg-[#E2E0DB]",
          state === "ready" && "cursor-grab touch-none active:cursor-grabbing",
        )}
      >
        {state !== "ready" && (
          <p
            aria-live="polite"
            className="absolute inset-0 flex items-center justify-center p-6 text-center text-body-subtle text-sm"
          >
            {state === "failed"
              ? "This model could not be loaded or drawn in this browser."
              : "Loading the model"}
          </p>
        )}
      </div>
      {state === "ready" && (
        <ViewSwitch
          label={`View of ${model.name}`}
          views={VIEWS}
          value={view}
          onChange={(next) => {
            setView(next);
            scene.current?.setView(next);
          }}
          caption="Your model, scaled. Drag to turn"
        />
      )}
    </div>
  );
}

function ReferenceRow({
  model,
  onOpen,
}: {
  model: Reference;
  onOpen: (form: Form) => void;
}) {
  const [show3d, setShow3d] = useState(false);
  const [width, height, depth] = model.size;
  const form = model.form as Form | null;
  return (
    <li className="border-line-subtle border-t py-5">
      <div className="grid gap-x-8 gap-y-2 md:grid-cols-[minmax(0,1fr)_17rem] lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_24rem]">
        <div className="min-w-0">
          <h3 className="font-medium font-sans text-[17px] leading-snug">
            {model.name}
          </h3>
          <p className="mt-1 text-body-subtle text-sm">
            {form
              ? `In the studio as the ${FORMS[form].label.toLowerCase()}`
              : "Not a form yet"}
          </p>
        </div>
        <p className="text-[17px] tabular-nums leading-snug">
          {sizeLine(frac16(width), frac16(depth), frac16(height))}
          <span className="mt-1 block text-body-subtle text-sm">
            {[width, depth, height]
              .map((value) => Math.round(value * 25.4))
              .join(" × ")}{" "}
            mm
          </span>
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-1 md:col-span-2 lg:col-span-1 lg:justify-end">
          <button
            type="button"
            aria-expanded={show3d}
            onClick={() => setShow3d(!show3d)}
            className={opsTextLinkClass}
          >
            {show3d ? "Hide 3D" : "View 3D"}
          </button>
          {form && (
            <button
              type="button"
              aria-label={`Open ${FORMS[form].label.toLowerCase()} in workbench`}
              onClick={() => onOpen(form)}
              className={opsTextLinkClass}
            >
              Open in workbench
            </button>
          )}
          <a
            href={driveUrl(model.driveId)}
            target="_blank"
            rel="noreferrer"
            className={opsTextLinkClass}
          >
            Drive, {model.sourceMb} MB
          </a>
        </div>
      </div>
      {show3d && <ReferenceStage model={model} />}
      <details className="mt-3 max-w-2xl text-sm">
        <summary className="w-fit cursor-pointer text-body-subtle transition-colors hover:text-body">
          Scale and listing notes
        </summary>
        <div className="mt-2 space-y-1.5 text-body-subtle">
          <p>
            <span className="text-body">Scale:</span> {model.scaleFrom}.
          </p>
          <p>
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
            <p key={note}>{note}</p>
          ))}
        </div>
      </details>
    </li>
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
      className="mt-16 space-y-4 border-line-subtle border-t pt-10"
    >
      <div className="max-w-2xl space-y-1">
        <h2
          id="studio-reference"
          className="scroll-mt-32 font-sans text-xl tracking-wide md:scroll-mt-36"
        >
          Reference models
        </h2>
        <p className="text-body-subtle text-sm">
          Your 3D models from Drive, scaled to inches. The files carry no unit,
          so each one’s notes say which dimension set its scale and where the
          model and its listing disagree.
        </p>
      </div>
      <ul className="border-line-subtle border-b">
        {REFERENCE_MODELS.map((model) => (
          <ReferenceRow key={model.key} model={model} onOpen={onOpen} />
        ))}
      </ul>
    </section>
  );
}
