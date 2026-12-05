import {
  isRouteErrorResponse,
  Outlet,
  useLocation,
  useRouteError,
} from "react-router";
import {
  OpsNotice,
  OpsPageHeader,
  OpsShell,
  opsTextLinkClass,
} from "~/components/ops/ops-shell";
import { requireOpsAccess } from "~/utils/ops-auth.server";
import { privateHeaders } from "~/utils/ops-store.server";
import type { Route } from "./+types/ops";

export const headers = () => privateHeaders;

export const meta = () => [{ name: "robots", content: "noindex, nofollow" }];

export async function loader({ request, context }: Route.LoaderArgs) {
  const user = await requireOpsAccess(request, context);
  return { user: user || null };
}

export default function OpsLayout() {
  return (
    <OpsShell>
      <Outlet />
    </OpsShell>
  );
}

/**
 * Catches a failed loader, action or render in any /ops page, so the hub keeps
 * its header and tabs instead of falling through to the storefront error page.
 * Production strips the message from unexpected errors, so the detail is only
 * shown for route responses (404 etc.) and in development.
 */
export function ErrorBoundary() {
  const error = useRouteError();
  const { pathname, search } = useLocation();
  const isResponse = isRouteErrorResponse(error);
  const notFound = isResponse && error.status === 404;

  let detail = "";
  if (isResponse) {
    const data = typeof error.data === "string" ? error.data : "";
    detail = [error.status, data || error.statusText].filter(Boolean).join(" ");
  } else if (import.meta.env.DEV && error instanceof Error) {
    detail = error.message;
  }

  return (
    <OpsShell>
      <OpsPageHeader
        title={notFound ? "Page not found" : "This page couldn't load"}
        description={
          notFound
            ? "There is no Ops page at this address."
            : "Something failed while loading this page. The other tabs are separate and may still work."
        }
      />
      {notFound ? null : (
        <div className="max-w-2xl space-y-4">
          <OpsNotice ok={false}>
            <p>
              The usual cause is a failed read from Shopify or the Ops database,
              for example an expired or revoked ops Admin token.
            </p>
            {detail ? <p className="mt-2 font-mono text-xs">{detail}</p> : null}
          </OpsNotice>
          <p className="flex flex-wrap gap-6 text-sm">
            <a href="/ops/status" className={opsTextLinkClass}>
              Check Status
            </a>
            <a href={pathname + search} className={opsTextLinkClass}>
              Try again
            </a>
          </p>
        </div>
      )}
    </OpsShell>
  );
}
