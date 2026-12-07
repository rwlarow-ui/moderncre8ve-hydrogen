#!/usr/bin/env bash
# Branch protection for `main`, managed from the command line instead of
# GitHub Settings → Branches. The target state lives in one file,
# scripts/branch-protection.json, which is also the body of the PUT request.
# Owner decision 2026-12-07 (ADR-0013 Open items 3).
set -euo pipefail

REPO="rwlarow-ui/moderncre8ve-hydrogen"
BRANCH="main"
ENDPOINT="repos/${REPO}/branches/${BRANCH}/protection"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="${SCRIPT_DIR}/branch-protection.json"
WORKFLOW="${SCRIPT_DIR}/../.github/workflows/typecheck.yml"

usage() {
  cat <<USAGE
Usage: scripts/branch-protection.sh <check|apply>

  check   Read the protection on ${REPO}@${BRANCH}, compare it with
          scripts/branch-protection.json and print the differences.
          Changes nothing. Exit 0 = matches, 1 = differences, 2 = error.
          Also: npm run branch-protection:check
  apply   Set the target state with
          gh api -X PUT ${ENDPOINT} --input scripts/branch-protection.json
          then run check again.

Needs gh (logged in with admin rights on the repo for apply) and node.

Cloud sessions (claude.ai/code): the GitHub proxy refuses writes to branch
protection (HTTP 403), so run 'apply' from the owner's Mac. 'check' works
in a cloud session.
USAGE
}

# Prints the differences between the live protection (JSON on stdin) and the
# target file. Exit 0 if none, 1 otherwise.
compare() {
  TARGET="$TARGET" WORKFLOW="$WORKFLOW" node -e '
    const fs = require("node:fs");
    const target = JSON.parse(fs.readFileSync(process.env.TARGET, "utf8"));
    const live = JSON.parse(fs.readFileSync(0, "utf8"));
    const enabled = (v) => (v && typeof v === "object" ? Boolean(v.enabled) : Boolean(v));

    // The GET response, put in the shape of the PUT body.
    const rsc = live.required_status_checks;
    const rpr = live.required_pull_request_reviews;
    const actual = {
      required_status_checks: rsc
        ? {
            strict: Boolean(rsc.strict),
            checks: (rsc.checks ?? (rsc.contexts ?? []).map((context) => ({ context, app_id: null })))
              .map(({ context, app_id }) => ({ context, app_id: app_id ?? null })),
          }
        : null,
      enforce_admins: enabled(live.enforce_admins),
      required_pull_request_reviews: rpr
        ? {
            dismiss_stale_reviews: Boolean(rpr.dismiss_stale_reviews),
            require_code_owner_reviews: Boolean(rpr.require_code_owner_reviews),
            require_last_push_approval: Boolean(rpr.require_last_push_approval),
            required_approving_review_count: rpr.required_approving_review_count ?? 0,
          }
        : null,
      restrictions: live.restrictions ?? null,
    };
    for (const key of [
      "required_linear_history", "allow_force_pushes", "allow_deletions", "block_creations",
      "required_conversation_resolution", "lock_branch", "allow_fork_syncing",
    ]) actual[key] = enabled(live[key]);

    const fmt = (v) => JSON.stringify(v);
    const sortChecks = (c) => [...c].sort((a, b) => fmt(a).localeCompare(fmt(b)));
    const diffs = [];
    for (const key of Object.keys(target)) {
      const want = target[key];
      const have = actual[key];
      if (key === "required_status_checks" && want && have) {
        if (want.strict !== have.strict) diffs.push(`${key}.strict: is ${have.strict}, want ${want.strict}`);
        const w = fmt(sortChecks(want.checks)), h = fmt(sortChecks(have.checks));
        if (w !== h) diffs.push(`${key}.checks: is ${h}, want ${w}`);
      } else if (want && typeof want === "object" && have && typeof have === "object") {
        for (const sub of Object.keys(want))
          if (fmt(want[sub]) !== fmt(have[sub])) diffs.push(`${key}.${sub}: is ${fmt(have[sub])}, want ${fmt(want[sub])}`);
      } else if (fmt(want) !== fmt(have)) {
        diffs.push(`${key}: is ${fmt(have)}, want ${fmt(want)}`);
      }
    }

    // A required check whose name no job reports would block every PR.
    const yml = fs.existsSync(process.env.WORKFLOW) ? fs.readFileSync(process.env.WORKFLOW, "utf8") : "";
    for (const { context } of target.required_status_checks?.checks ?? []) {
      if (!new RegExp(`^\\s+name:\\s*["\u0027]?${context.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["\u0027]?\\s*$`, "m").test(yml))
        console.log(`warning: no job named "${context}" in .github/workflows/typecheck.yml`);
    }

    if (diffs.length === 0) {
      console.log("main branch protection matches scripts/branch-protection.json. No differences.");
      process.exit(0);
    }
    console.log(`main branch protection differs from scripts/branch-protection.json (${diffs.length}):`);
    for (const d of diffs) console.log(`  - ${d}`);
    process.exit(1);
  '
}

fetch() {
  local out
  if ! out="$(gh api "$ENDPOINT" 2>&1)"; then
    if grep -q "Branch not protected" <<<"$out"; then
      # Unprotected: compare an empty protection so every rule shows up.
      echo '{}'
      return 0
    fi
    echo "error: gh api ${ENDPOINT} failed:" >&2
    echo "$out" >&2
    return 2
  fi
  printf '%s\n' "$out"
}

cmd_check() {
  local live
  live="$(fetch)" || exit 2
  compare <<<"$live"
}

cmd_apply() {
  echo "Applying scripts/branch-protection.json to ${REPO}@${BRANCH}…"
  local out
  if ! out="$(gh api -X PUT "$ENDPOINT" --input "$TARGET" 2>&1)"; then
    echo "error: PUT ${ENDPOINT} failed:" >&2
    echo "$out" >&2
    if grep -q "403" <<<"$out"; then
      echo "A cloud session's GitHub proxy refuses branch-protection writes (403). Run apply from the owner's Mac." >&2
    fi
    exit 2
  fi
  echo "Applied. Checking again:"
  cmd_check
}

case "${1:-}" in
  check) cmd_check ;;
  apply) cmd_apply ;;
  -h | --help | help) usage ;;
  *) usage >&2; exit 2 ;;
esac
