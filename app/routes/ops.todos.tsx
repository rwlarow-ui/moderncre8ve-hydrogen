import { useLoaderData } from "react-router";
import { OpsWorkspace } from "~/components/ops/workspace";
import { privateHeaders } from "~/utils/ops-store.server";
import { loadWorkspace } from "~/utils/ops-workspace.server";
import type { Route } from "./+types/ops.todos";

/**
 * Rob's to-dos: the owner checklist Claude keeps in a Claude Doc and
 * republishes here twice a day through the Ops connector (`rob-todos`).
 * Owner-only; it has no hub task list, so there is no action.
 */
export const headers = () => privateHeaders;
export async function loader({ request, context }: Route.LoaderArgs) {
  return { info: await loadWorkspace(request, context, "todos") };
}
export default function Todos() {
  const { info } = useLoaderData<typeof loader>();
  return <OpsWorkspace info={info} />;
}
