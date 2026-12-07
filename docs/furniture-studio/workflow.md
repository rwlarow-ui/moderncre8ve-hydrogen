# Furniture Studio workflow: from idea to production

The living checklist behind [ADR-0013](../adr/0013-design-idea-intake-and-pr-lifecycle.md). Update it when a tool, a check or a step changes, and add a line to the change log at the bottom.

**Units (owner rule):** everything you quote to the owner, and everything shop-facing, is in inches (nearest 1/16; prompts 1/2), with mm alongside in summaries: `63 1/8 in (1604 mm)`. MCP parameters and the CAD exports stay in mm.

```mermaid
flowchart TD
  A[Idea arrives] --> B{Shape?}
  B -->|photo / sketch| C[Read proportions, ask for key sizes]
  B -->|catalog product| D[Listing + photos: Shopify / ops-dashboard]
  B -->|owner 3D model| E[Google Drive download, measure, scale]
  B -->|/ops/design JSON| F[import_concept]
  B -->|revise existing| G[import_concept from docs/furniture-studio/concepts]
  C & D & E --> H[get_design_template: pick form or add a form]
  H --> I[save_concept]
  F & G --> I
  I --> J[evaluate_concept: no blocking issues]
  J --> K[get_cut_list / get_build_pack]
  K --> L{Renders wanted?}
  L -->|owner says yes per batch| M[build_render_prompt, fal, review vs cut list]
  L -->|no| N
  M --> N[Concept folder: export_concept, README with Source table]
  N --> O[Branch claude/*, tests, push, draft PR]
  O --> P[Oxygen preview + Typecheck + reviews]
  P --> Q[Session fixes CI and review findings]
  Q --> R[Owner checks preview, merges]
  R --> S[main deploys to production]
```

## 1. Intake: what arrives, and which tools read it

| Idea arrives as | Read it with | Keep it where |
|---|---|---|
| Photo pasted into chat (e.g. the arched-mirror vanity) | The image itself; ask the owner for the two or three sizes that matter | Not committed unless the owner wants it. Note it in the Source table |
| Hand sketches (JPG) | The images | `docs/furniture-studio/sketches/NN-<name>.jpg`, indexed in `README.md` → Status. Raster `.leo` files are not kept (thumbnails only) |
| An existing catalog product | Listing and photos: claude.ai **Shopify** connector (`graphql_query`) or **ops-dashboard** MCP (`get_product_detail`, `list_products`); the live page on moderncre8ve.com | The listing is the source. Photos may be used as fal reference images |
| The owner's 3D model (GLB, Rhino) in Google Drive | **Google Drive** connector (`search_files`, `download_file_content`), then a scratch script to read the meshes and set the scale from parts that should be stock sizes (#277) | Drive only. Never commit it (public repo, size). If a file can't be read in the session, say so in the PR (#270) |
| Concept JSON exported from `/ops/design` | **furniture-studio** `import_concept` | The concept folder (step 4) |
| "Change the vanity to …" (a revision) | `import_concept` on the committed `concept-r<N>.json` (keeps its id and revision), then `save_concept` with that `id` | The same concept folder, as revision N+1 |

Before modelling, check whether the idea already exists: `ls docs/furniture-studio/concepts/`, and `list_concepts` for this session's store.

## 2. Model it (furniture-studio MCP, local, no network)

1. `get_design_template`: fields, ranges and the seed for each form. Pick the closest form.
2. If no form fits, adding one is a code change. Follow ADR-0012 → How to pick this up (`FORMS`, layout, `designIssues`, `conceptParts`, `renderPrompt`, the page drawing, tests, the README status table and the `fal-render` review list).
3. A new idea: `save_concept` without an `id`. An existing idea: `import_concept` on its latest committed `concept-r<N>.json`, which restores the export's own id at revision N (checks included), then `save_concept` with that `id` (and `expectedRevision: N`) to write N+1. **Don't `save_concept` without an `id` for an idea that already has a folder**, and don't pass `as_new: true` to continue one: both mint a second id (ADR-0013 F1). `as_new` is only for deliberately forking a copy. If the id is already in this session's store, `import_concept` refuses; continue with `save_concept` instead.
4. `evaluate_concept`. Blocking issues stop everything after this step. Advisories go to the owner.
5. `get_cut_list`, plus `get_build_pack` for forms with a pack (`apron`, `bed`).

## 3. Renders (optional, and they cost money)

Follow the `fal-render` skill. In short: `build_render_prompt` → fal `recommend_model` → state the model, image count and price → **wait for a yes** → `submit_jobs` → `wait_for_jobs` → `show_media` → download to `renders-r<N>/` with the prompt and job id in its README → check against the cut list (drawer count, proportions). A wrong render is a failed render; retry only with another yes. Product photos as reference images (`request_upload` / `upload_file`) fix what a text prompt can't (#280).

## 4. Concept folder (what makes the idea survive the session)

`docs/furniture-studio/concepts/<slug>-<yyyy-mm-dd>/`:

- `concept-r<N>.json`: from `export_concept`. Keep the earlier revisions.
- `README.md` with:
  - a **Source** table: each value, and whether it was read off a source, derived or assumed; files that could not be read
  - the current revision and what changed from the last one (a before / after table in inches with mm)
  - open points for the owner
  - "Concept study, not for manufacture."
- `build-pack-r<N>/`: `cut-sheet.html`, `cut-list.csv`, the DXF nests, `assembly.glb` / `.json` (`get_build_pack`, `export_cnc_dxf`, `export_3d`). STEP / STL need CadQuery (`scripts/furniture-studio-export-step.py`), which cloud sessions don't have.
- `renders-r<N>/`: images and their README.
- Link the folder from `docs/furniture-studio/README.md`.

**Private or large files** (the owner's models, build-pack zips, anything over about 5 MB): upload to the owner's Google Drive (Drive connector `create_file`), shared with the owner only, never "anyone with the link". Link them from the concept README or from `SAVED_BUILD_PACKS` in `app/components/ops/furniture-studio.tsx` (#289). That list holds the **current** pack per idea, as a repo folder or a Drive zip. When a concept is superseded, replace its row and say so in both concept READMEs.

## 5. Branch, push and draft PR

| Step | Command / tool |
|---|---|
| Branch | `claude/<topic>` from `origin/main` |
| Checks before pushing | `npm run test:furniture` and `npm run biome` (also catches concept JSON and docs formatting); plus `npm run typecheck` (run `npx react-router typegen` first in a fresh checkout) when code changed |
| Push | `git push -u origin claude/<topic>`. **This alone builds an Oxygen preview** |
| PR | Draft, via `gh api repos/rwlarow-ui/moderncre8ve-hydrogen/pulls`. The body has: what changed, the Source table, the open points, the checks run (and what was **not** checked, e.g. "not seen in a browser"), "Docs only; no code changes" where true |
| Watch | The session calls `subscribe_pr_activity`, so CI results, reviews and comments come back to it |

## 6. What runs on the PR

| Runs | When | What it does |
|---|---|---|
| **Storefront 1000097972** (`oxygen-deployment-1000097972.yml`) | Every push to any branch | `npx shopify hydrogen deploy` → Oxygen preview. `shopify[bot]` comments the preview link. One deploy per branch at a time |
| **Typecheck** (`typecheck.yml`) | PRs to `main` | typegen, `npm run typecheck`, `npm run biome` (errors only), `test:trust`, `test:ops-hub`, `test:furniture`, `test:held-products` |
| **Claude Code Review** (`claude-code-review.yml`) | PRs touching `app/`, `scripts/`, `tests/`, build config or workflows. **Not** docs-, render- or concept-only PRs | `/code-review` plugin |
| **Codex review** (`chatgpt-codex-connector[bot]`) | Every PR | Review summary comment |
| **Claude Code** (`claude.yml`) | An `@claude` mention in an issue, PR comment or review | Acts on the comment |

Biome runs in the Typecheck workflow at error level (ADR-0013 Open items 1): a formatting miss such as a missing trailing newline fails the PR; warnings don't. Run `npm run biome` before pushing, `npm run biome:fix` to fix.

**Required on `main`** (owner decision 2026-12-07, ADR-0013 Open items 3). The target state is `scripts/branch-protection.json`, managed by `scripts/branch-protection.sh`, not by clicks in Settings → Branches:

| Rule | Setting |
|---|---|
| Required status check | `npm run typecheck` (the job in `typecheck.yml`), from GitHub Actions (app_id 15368). A red Typecheck run blocks the merge button |
| Up to date with `main` before merging | Off (`strict: false`) |
| Pull request | Required, 0 approving reviews |
| Admins | May bypass (`enforce_admins: false`): the owner can still make an emergency merge |
| Force pushes / deletions | Not allowed |
| Linear history / conversation resolution | Not required |

The other jobs in § 6 (Oxygen preview, Claude and Codex reviews) are not required.

## 7. Fixing, merging and deploying

1. The session fixes CI failures and actionable review findings on the same branch. It never skips a test, force-pushes, approves or merges.
2. The owner opens the Oxygen preview when `/ops/design` or other pages changed (`/ops/*` needs the Ops sign-in), then merges, usually as a squash. The branch is deleted on merge.
3. The push to `main` deploys to production. Concurrency keeps the newest `main` commit live. To redeploy, re-run the **newest** run.
4. After the merge, a session that keeps working restarts its branch from the new `origin/main`.
5. Check production if the page changed: `curl -sI https://moderncre8ve.com/ops/design` answers 302 to the Ops login when signed out.
6. **Checking and changing branch protection.** Run `npm run branch-protection:check` (or `scripts/branch-protection.sh check`): it reads `main`'s protection, compares it with `scripts/branch-protection.json` and prints any difference. It changes nothing, so a session can run it any time. To change a rule, edit the JSON in a PR, merge it, then run `scripts/branch-protection.sh apply` **from the owner's Mac** (`gh` logged in as an admin of the repo). A cloud session's GitHub proxy refuses branch-protection writes (HTTP 403), so `apply` fails there; `check` works. Rename the `typecheck` job only together with the JSON, or every PR waits for a check that never reports.

## Tools and MCP servers at a glance

| Server / tool | Where it's configured | Used for | Needs a yes? |
|---|---|---|---|
| **furniture-studio** MCP (12 tools) | `.mcp.json`, local stdio, no network | Model, checks, cut list, build pack, exports, render prompt | No |
| **fal** MCP | `.mcp.json` (OAuth per user) or a claude.ai connector in cloud sessions | Concept renders | **Yes, every batch** |
| **Google Drive** connector | claude.ai connectors | Read the owner's models; store private zips | Yes, to share or upload |
| **Shopify** connector / **ops-dashboard** MCP | claude.ai connectors / `.mcp.json` | Read product listings and photos | Reads: no. Writes: yes |
| `gh api` (REST) | Session GitHub access | PRs, check runs, comments | Comments: only when asked |
| `subscribe_pr_activity` | claude-code-remote | CI and review events back into the session | No |
| `scripts/furniture-studio-export-step.py` | Local, CadQuery | STEP / STL | No |
| `npm run test:furniture`, `typecheck`, `biome` | `package.json` | Pre-push and CI checks | No |

## Change log

| Date | Change |
|---|---|
| 2026-12-06 | First version, from the review in ADR-0013 (#238–#289) |
| 2026-12-06 | Biome (`npm run biome`, error level) added to the Typecheck workflow; § 6 and the pre-push checks updated |
| 2026-12-06 | `import_concept` now restores an export's id and revision (`as_new: true` for a separate copy), so § 2 step 3 is import, then `save_concept` with the `id`. Fixes the lineage split behind ADR-0013 F1 |
| 2026-12-06 | Vanity lineages settled: Blum r3 current, side-mount r4 retired; `SAVED_BUILD_PACKS` rows can be repo folders |
| 2026-12-07 | `npm run typecheck` is a required check on `main` (owner decision); branch protection is managed by `scripts/branch-protection.sh` (`check` / `apply`) and `scripts/branch-protection.json`. § 6 and § 7 updated |
