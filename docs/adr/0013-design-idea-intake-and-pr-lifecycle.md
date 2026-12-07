# ADR-0013: How a design idea enters the repo, and what happens to it once it is a pull request

**Status:** Accepted, retrospective review. It records how Furniture Studio ideas have actually been handled from #238 (2026-12-02) to #289 (2026-12-06), names the tools and MCP servers each step calls, and sets the workflow to follow from now on. The step-by-step checklist is the living document [`docs/furniture-studio/workflow.md`](../furniture-studio/workflow.md). Update it when a tool, a check or a step changes.
**Date:** 2026-12-06
**Decider:** Rob LaRow (owner)
**Builds on:** ADR-0012 (Furniture Studio: the model, the `/ops/design` tab, the `furniture-studio` MCP server and fal renders). Related: the `fal-render` skill, `docs/cloud-environment.md`, the Deploy note in `CLAUDE.md`.

## Context

ADR-0012 describes the studio itself. It does not say how an idea gets into it, where the idea's files go, or what happens between "an agent opened a PR" and "it is live". Between 2026-12-02 and 2026-12-06, about 25 PRs went through that path. They show a consistent pattern, plus some gaps:

- Ideas arrive in six shapes: a photo pasted into chat, hand sketches, an existing catalog product (its listing and photos), the owner's 3D model (GLB or Rhino) in Google Drive, a concept JSON exported from `/ops/design`, and a plain request to revise a concept that already exists.
- Most of the work happens in cloud sessions. Their concept store (`~/.moderncre8ve/furniture-studio`) is empty at the start and lost when the container is reclaimed. In practice, concepts that mattered were committed under `docs/furniture-studio/concepts/` (#281, #286). That settles ADR-0012 Open items 2 without a separate decision.
- The repo is **public**. Large or private source files (a 59 MB GLB, the Rhino model, the build-pack zip) are kept in the owner's Google Drive and linked, not committed (#277, #289).
- Every push to any branch builds an Oxygen deployment. `main` has branch protection with no required status checks and no required reviews, so merging is the owner's call.

### What was found (review, 2026-12-06)

| # | Finding | Evidence |
|---|---|---|
| F1 | The same idea can split into two lineages with different concept ids. The slab-side vanity exists as `arched-mirror-oak-vanity-idea-fbad2d96` r4 (42 × 17 in, side-mount slides, Drive zip) and as `slab-side-vanity-42x20-5-blum-2026-12-05` r1–r3 (42 × 20 5/8 in, Blum undermounts, in the repo). Each session's `save_concept` minted a new id, because the earlier store had gone with its container. | #281, #286, #289 |
| F2 | Nothing records where an idea came from unless the PR body says so. The best PRs had a source table (#270, #277), and one said what could not be read ("the Rhino model was not measured"). | #270, #276, #277 |
| F3 | Biome is not in CI. A formatting miss reached `main` and needed its own PR. | #274 |
| F4 | `claude-code-review.yml` runs only on code paths. Docs-, render- and concept-only PRs get the Codex bot review and no Claude review. That is intended, since they change no runtime behaviour, but it is nowhere written down. | workflow `paths:` filter |
| F5 | The `fal-render` skill named fal tools that no longer exist (`submit_job`, `check_job`, `get_job_result`, `prepare_upload`). The current server has `submit_jobs`, `wait_for_jobs`, `show_media`, `request_upload` / `upload_file` and `library_create` (`save_job_outputs`). | fal MCP tool list, 2026-12-06 |
| F6 | A docs-only push still builds an Oxygen preview, about 3 minutes of runner time. This is accepted: the preview is how the owner checks `/ops/design`, and a skip rule would also skip PRs that need the preview. | `oxygen-deployment-1000097972.yml` `on: [push]` |
| F7 | Renders were redone after a review found them wrong (#278 → #280, #284 → #286). The review step in the `fal-render` skill works. Reference photos of the real product fixed the Bosco renders where text alone had not. | #280 |

## Decision

1. **One path from idea to `main`**, written down in `docs/furniture-studio/workflow.md`: intake → model → concept folder → renders (optional, needs a yes) → build pack (optional) → branch and draft PR → CI and review → owner merges → production deploy. Each step names the tools it calls.
2. **Every idea that survives the session gets a concept folder in the repo:** `docs/furniture-studio/concepts/<slug>-<yyyy-mm-dd>/`. It holds `concept-r<N>.json` (from `export_concept`), a `README.md` with a **Source** table (what came from where, and what was assumed) and the revision history, and, when made, `build-pack-r<N>/` and `renders-r<N>/`. A form's seed renders stay under `docs/furniture-studio/renders/<form>-seed-<date>/` as today.
3. **Continuing an idea means importing its committed JSON** with `import_concept`. Starting again with `save_concept` would mint a new id (F1). The README names the current revision. If an idea already has two lineages, the README of the one being continued says which id it supersedes.
4. **The source table is required in the concept README and repeated in the PR body.** It says what was read off a source, what was derived, what was assumed, and which files could not be read.
5. **What stays out of the public repo:** the owner's 3D models, Rhino files, build-pack zips and anything over about 5 MB, and any customer or order data. These go in the owner's Google Drive, shared with the owner only (never "anyone with the link"), and are linked from the concept README or from `SAVED_BUILD_PACKS` in `app/components/ops/furniture-studio.tsx`. Hand sketches and committed renders are published on purpose.
6. **PR rules for this work:**
   - Branch `claude/<topic>` and open a draft PR.
   - Run `npm run test:furniture`, and `npm run typecheck` when code changed. Run `npm run biome` on changed files until CI does (F3).
   - Docs- and concept-only PRs say so in their summary ("Docs only; no code changes").
   - The session subscribes to the PR's activity and fixes CI failures and review findings. It does not merge.
   - The owner checks the Oxygen preview where `/ops/design` changed, then merges. Squash is the usual merge.
7. **Spending and outward actions still need a yes:** every fal batch (ADR-0012 § 8), every Drive upload that shares a file, and anything sent to Shopify. Renders never go to Shopify or marketing without the owner saying so.

## Consequences

- A cloud session can pick up any committed idea from the repo alone. Ideas that were never committed are gone with their session; this is accepted for throwaway explorations.
- The public repo carries concept JSON, sketches, low-resolution renders, cut sheets and DXFs for designs the owner has chosen to publish. The owner's own models stay private.
- Concept READMEs get longer, because they carry the provenance that used to sit only in PR bodies.
- Two follow-ups were left open: Biome in CI (F3, done in #291) and the two vanity lineages (F1, settled 2026-12-06).

## Alternatives considered

- **Keep concepts in the Ops Supabase** (ADR-0012 Open items 8). Deferred again. There is still one designer, and committed JSON gives history, review and diffs at no cost.
- **Keep concepts only in Google Drive and import them each session.** Rejected as the default: a session would depend on the Drive connector being enabled, and PRs could not show the concept. Drive stays for large or private files.
- **Require a Claude review on every PR.** Rejected for docs- and concept-only PRs: the Typecheck workflow already runs the furniture tests, and the Codex bot reviews every PR.
- **Skip Oxygen deploys for docs-only pushes** (`paths-ignore`). Rejected (F6): the preview is how the owner checks the page, and a wrong filter would ship a page the owner had not seen.

## Open items

1. **Biome in CI.** Done: `typecheck.yml` runs `npm run biome` (`biome check --diagnostic-level=error`) on the whole repo (F3). `main` had no errors when it was added, so no file filter is needed; warnings are reported locally but don't fail the job.
2. **Vanity lineages (F1).** *Settled 2026-12-06 (owner):* the 42 × 20 5/8 in Blum r3 in the repo is current. The 42 × 17 in side-mount r4 (`arched-mirror-oak-vanity-idea-fbad2d96`) is retired. Its Drive zip was unlinked from `/ops/design` and moved to the Drive trash.
3. **Required status checks.** *Settled 2026-12-07 (owner):* `npm run typecheck` (the job in `typecheck.yml`, GitHub Actions) is a required check on `main`, with the up-to-date rule off. A PR is required, with 0 approving reviews. Admins can still bypass (`enforce_admins` off), which keeps emergency merges possible. Force pushes and deletions are blocked; linear history and conversation resolution are not required. The settings live in `scripts/branch-protection.json` and are checked with `npm run branch-protection:check` and applied with `scripts/branch-protection.sh apply` from the owner's Mac (a cloud session's GitHub proxy refuses the write). See `docs/furniture-studio/workflow.md` § 6 and § 7.
