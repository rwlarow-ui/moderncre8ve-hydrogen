import { opsTokenKeepAlive } from "~/utils/ops-admin-token.server";
import { jobSecretMatches, runCareTick } from "~/utils/ops-care.server";
import { privateHeaders } from "~/utils/ops-store.server";
import type { Route } from "./+types/ops_.jobs.care-tick";

/**
 * The scheduled due worker for logistics emails (ADR-0010). Called hourly by
 * .github/workflows/care-tick.yml with `Authorization: Bearer OPS_JOB_SECRET`.
 * It reads no request body: it can only process emails the hub has already
 * queued for its own eligible orders, and it returns counts, never customer
 * data. Without the secret configured it refuses every call.
 */
export async function action({ request, context }: Route.ActionArgs) {
  if (
    !(await jobSecretMatches(context.env, request.headers.get("Authorization")))
  ) {
    return new Response("Unauthorized", {
      status: 401,
      headers: privateHeaders,
    });
  }
  // Keep-alive for the stored expiring ops token (ADR-0011): refreshes it
  // when due, so quiet weeks never let the 90-day refresh token lapse. Only
  // labels are returned, never the token. The care run goes ahead either
  // way, and a token failure answers 503 so care-tick.yml (curl
  // --fail-with-body) goes red instead of passing quietly.
  const opsToken = await opsTokenKeepAlive(context.env);
  const result = await runCareTick(context.env);
  return Response.json(
    {
      ok: result.errors.length === 0,
      sent: result.sent,
      held: result.held,
      suppressed: result.suppressed,
      failed: result.failed,
      uncertain: result.uncertain,
      reconciled: result.reconciled,
      intake: result.intake,
      planned: result.planned,
      waiting: result.waiting,
      problems: result.errors.length,
      opsToken: opsToken.source,
      opsTokenOk: opsToken.ok,
      opsTokenProblem: opsToken.problem,
    },
    { status: opsToken.ok ? 200 : 503, headers: privateHeaders },
  );
}

export function loader() {
  return new Response("Method Not Allowed", {
    status: 405,
    headers: { ...privateHeaders, Allow: "POST" },
  });
}
