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
   and compressed (see `app/utils/furniture-reference-models.js`).

   A model that is not a form yet is a card in the Models library
   (`ReferenceModelCards`), like a form's: 3/4 and Front are stills drawn from
   the model itself (`scripts/furniture-reference-stills.mjs`), so unlike a
   form's AI renders they are to scale; Side, Top and 3D are the live model.
   A model already built as a form stays a row in the Reference models ledger
   below, beside the form it became. Either way a GLB is fetched only when a
   drawn view is asked for, so the page does not pull 12 MB of models up
   front.
--------------------------------------------------------------------------- */

type Reference = (typeof REFERENCE_MODELS)[number];
type Form = keyof typeof FORMS;

const URLS = import.meta.glob<string>(
  "../../assets/furniture-studio/reference/*.glb",
  { query: "?url", import: "default", eager: true },
);
const urlFor = (key: string) =>
  URLS[`../../assets/furniture-studio/reference/${key}.glb`];

const STILLS = import.meta.glob<string>(
  "../../assets/furniture-studio/reference/*.jpg",
  { query: "?url", import: "default", eager: true },
);
/** The 3/4 and Front stills of a model, where they have been rendered. */
const stillsFor = (key: string) => {
  const iso = STILLS[`../../assets/furniture-studio/reference/${key}.jpg`];
  const front =
    STILLS[`../../assets/furniture-studio/reference/${key}-front.jpg`];
  return iso && front ? { iso, front } : null;
};

const FLOOR = 0xd6d3cc;

type CardView = "iso" | "still-front" | ReferenceView;
const CARD_VIEWS: [CardView, string][] = [
  ["iso", "3/4"],
  ["still-front", "Front"],
  ["side", "Side"],
  ["top", "Top"],
  ["model", "3D"],
];
/** A ledger row has no stills: its Front is drawn too. */
const ROW_VIEWS: [CardView, string][] = [
  ["model", "3D"],
  ["front", "Front"],
  ["side", "Side"],
  ["top", "Top"],
];

/**
 * A reference model's picture. With stills it opens on the 3/4 still and
 * builds the live model the first time a drawn view is picked, then keeps
 * it; without, it is mounted only when asked for and draws at once.
 */
function ReferenceStage({
  model,
  stills,
}: {
  model: Reference;
  stills?: { iso: string; front: string } | null;
}) {
  const [view, setView] = useState<CardView>(stills ? "iso" : "model");
  const still = view === "iso" || view === "still-front";
  const [state, setState] = useState<"idle" | "loading" | "ready" | "failed">(
    "idle",
  );
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<{
    setView: (view: ReferenceView) => void;
    dispose: () => void;
  } | null>(null);
  const wanted = useRef<ReferenceView>("model");
  if (!still) wanted.current = view as ReferenceView;

  useEffect(() => {
    if (still) return;
    if (scene.current) {
      scene.current.setView(view as ReferenceView);
      return;
    }
    if (state !== "idle") return;
    setState("loading");
    import("./furniture-reference-scene.client")
      .then(({ mountReferenceScene }) =>
        stage.current
          ? mountReferenceScene(stage.current, urlFor(model.key), {
              floorColor: FLOOR,
              view: wanted.current,
            })
          : null,
      )
      .then((mounted) => {
        if (!mounted) return;
        if (!stage.current) return mounted.dispose();
        scene.current = mounted;
        mounted.setView(wanted.current);
        setState("ready");
      })
      .catch(() => setState("failed"));
  }, [still, view, state, model.key]);
  useEffect(
    () => () => {
      scene.current?.dispose();
      scene.current = null;
    },
    [],
  );

  const views = stills ? CARD_VIEWS : ROW_VIEWS;

  return (
    <div className={stills ? undefined : "mt-4 max-w-2xl"}>
      <div
        ref={stage}
        className={cn(
          "relative aspect-[4/3] overflow-hidden rounded-(--radius-control) bg-[#E2E0DB]",
          !still && state === "ready"
            ? "cursor-grab touch-none active:cursor-grabbing"
            : "cursor-default",
        )}
      >
        {stills &&
          (["iso", "still-front"] as const).map((key) => (
            <img
              key={key}
              src={key === "iso" ? stills.iso : stills.front}
              alt={`${model.name}, ${key === "iso" ? "three-quarter" : "front"} view drawn from your 3D model`}
              width={1600}
              height={1200}
              loading="lazy"
              hidden={view !== key}
              className="absolute inset-0 z-10 h-full w-full object-cover"
            />
          ))}
        {!still && state !== "ready" && (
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
      {(stills || state === "ready") && (
        <ViewSwitch<CardView>
          label={`View of ${model.name}`}
          views={views}
          value={view}
          onChange={setView}
          caption={
            still
              ? "Drawn from your model, to scale"
              : "Your model, scaled. Drag to turn"
          }
        />
      )}
    </div>
  );
}

/** Where the scale came from, the listing, and where they disagree. */
function ScaleNotes({ model }: { model: Reference }) {
  return (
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
  );
}

/** Overall size in mm, W × D × H, from the record's inches (W, H, D). */
const mmLine = ([width, height, depth]: readonly number[]) =>
  `${[width, depth, height].map((value) => Math.round(value * 25.4)).join(" × ")} mm`;

function ReferenceCard({ model }: { model: Reference }) {
  const [width, height, depth] = model.size;
  return (
    <article className="flex min-w-0 flex-col">
      <ReferenceStage model={model} stills={stillsFor(model.key)} />
      <div className="mt-3 flex flex-col gap-x-6 gap-y-1 border-line-subtle border-t pt-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-medium font-sans text-[17px] leading-snug">
            {model.name}
          </h3>
          <p className="mt-1 text-body-subtle text-sm">
            Your 3D model, not a form yet
          </p>
        </div>
        <p className="shrink-0 text-[17px] tabular-nums leading-snug sm:text-right">
          {sizeLine(frac16(width), frac16(depth), frac16(height))}
          <span className="mt-1 block text-body-subtle text-sm">
            {mmLine(model.size)}
          </span>
        </p>
      </div>
      <ScaleNotes model={model} />
      <p className="mt-3">
        <a
          href={driveUrl(model.driveId)}
          target="_blank"
          rel="noreferrer"
          className={opsTextLinkClass}
        >
          Drive, {model.sourceMb} MB
        </a>
      </p>
    </article>
  );
}

/** Cards for the Models library: every reference model not yet a form. */
export function ReferenceModelCards() {
  return REFERENCE_MODELS.filter((model) => !model.form).map((model) => (
    <ReferenceCard key={model.key} model={model} />
  ));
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
            {mmLine(model.size)}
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
      <ScaleNotes model={model} />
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
          Your 3D models from Drive that are already forms, scaled to inches.
          The rest are cards in Models above. The files carry no unit, so each
          one’s notes say which dimension set its scale and where the model and
          its listing disagree.
        </p>
      </div>
      <ul className="border-line-subtle border-b">
        {REFERENCE_MODELS.filter((model) => model.form).map((model) => (
          <ReferenceRow key={model.key} model={model} onOpen={onOpen} />
        ))}
      </ul>
    </section>
  );
}
