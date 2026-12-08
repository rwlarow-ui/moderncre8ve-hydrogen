import { useRef, useState } from "react";
import { FurnitureModels } from "~/components/ops/furniture-models";
import { FurnitureReferenceModels } from "~/components/ops/furniture-reference-models";
import { FurnitureStudio } from "~/components/ops/furniture-studio";
import { OpsPageHeader } from "~/components/ops/ops-shell";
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
        eyebrow={
          <p className="text-body-subtle text-xs tracking-widest">
            DESIGN DEVELOPMENT
          </p>
        }
        title="Furniture Studio"
        description="The studio's models at a glance, and the workbench to shape one into a prototype concept: proportions, materials, cost allowances and CAD study exports for your maker."
      />
      <FurnitureModels onOpen={openForm} />
      <FurnitureReferenceModels onOpen={openForm} />
      <section
        ref={workbench}
        aria-labelledby="studio-workbench"
        className="mt-12 scroll-mt-24 space-y-5 border-line-subtle border-t pt-10 md:scroll-mt-28"
      >
        <div className="max-w-3xl space-y-1">
          <h2 id="studio-workbench" className="font-sans text-xl tracking-wide">
            Workbench
          </h2>
          <p className="text-body-subtle text-sm">
            Start from any model above or import a JSON export, then change its
            parameters, materials and costs, write the render prompt, and take
            the build pack and CAD study exports to your maker.
          </p>
        </div>
        <FurnitureStudio open={open} />
      </section>
    </>
  );
}
