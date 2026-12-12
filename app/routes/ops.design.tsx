import { useRef, useState } from "react";
import { FurnitureModels } from "~/components/ops/furniture-models";
import {
  FurnitureReferenceModels,
  ReferenceModelCards,
} from "~/components/ops/furniture-reference-models";
import { FurnitureStudio } from "~/components/ops/furniture-studio";
import { OpsPageHeader, opsTextLinkClass } from "~/components/ops/ops-shell";
import { requireOpsAccess } from "~/utils/ops-auth.server";
import { privateHeaders } from "~/utils/ops-store.server";
import type { Route } from "./+types/ops.design";

export const headers = () => privateHeaders;

// The /ops layout gates the first load; this re-checks the session on
// client-side navigation into the tab.
export async function loader({ request, context }: Route.LoaderArgs) {
  await requireOpsAccess(request, context);
  return null;
}

export const meta = () => [
  { title: "Furniture Studio · ModernCre8ve Ops" },
  { name: "robots", content: "noindex, nofollow" },
];

type Open = NonNullable<Parameters<typeof FurnitureStudio>[0]>["open"];

export default function OpsDesign() {
  const [open, setOpen] = useState<Open>(null);
  const workbench = useRef<HTMLElement>(null);
  const openForm = (form: NonNullable<Open>["form"]) => {
    setOpen({ form, at: Date.now() });
    workbench.current?.scrollIntoView({ block: "start" });
  };
  return (
    <>
      <OpsPageHeader
        title="Furniture Studio"
        aside={
          <nav
            aria-label="On this page"
            className="flex flex-wrap gap-x-6 gap-y-1"
          >
            {(
              [
                ["#studio-models", "Models"],
                ["#studio-reference", "Reference models"],
                ["#studio-workbench", "Workbench"],
              ] as const
            ).map(([href, label]) => (
              <a key={href} href={href} className={opsTextLinkClass}>
                {label}
              </a>
            ))}
          </nav>
        }
      />
      <FurnitureModels onOpen={openForm}>
        <ReferenceModelCards />
      </FurnitureModels>
      <FurnitureReferenceModels onOpen={openForm} />
      <section
        ref={workbench}
        aria-labelledby="studio-workbench"
        className="mt-16 scroll-mt-24 space-y-5 border-line-subtle border-t pt-10 md:scroll-mt-28"
      >
        <div className="max-w-2xl space-y-1">
          <h2
            id="studio-workbench"
            className="scroll-mt-32 font-sans text-xl tracking-wide md:scroll-mt-36"
          >
            Workbench
          </h2>
          <p className="text-body-subtle text-sm">
            Change a model’s parameters, materials and costs, then take the
            render prompt, build pack and CAD exports to your maker.
          </p>
        </div>
        <FurnitureStudio open={open} />
      </section>
    </>
  );
}
