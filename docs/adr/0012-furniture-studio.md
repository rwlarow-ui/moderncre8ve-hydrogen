# ADR-0012: Furniture Studio — one parametric model behind the Ops tab, a local MCP server and fal renders

**Status:** Accepted, retrospective. Built in stages 2026-11-20 to 2026-12-02 and live in production at `/ops/design`. This ADR records the decisions already made in code, the state on 2026-12-04, and what is open.
**Date:** 2026-12-04
**Decider:** Rob LaRow (owner)
**Builds on:** ADR-0008 (Ops sign-in, which gates `/ops/design`). Related: [`docs/ops-hub-prototype-retirement.md`](../ops-hub-prototype-retirement.md) (where the studio came from), [`docs/furniture-studio/README.md`](../furniture-studio/README.md) (sketches and per-form notes), the `fal-render` skill (`.claude/skills/fal-render/`).

## Context

The owner designs new pieces from hand sketches and needs to get from a sketch to something a maker can quote and a shop can cut: proportions, a cut list, a rough cost, a drawing, and a picture good enough to judge the idea.

The first version was a `/design` tab that Codex added to the ChatGPT-hosted prototype Ops Hub on 2026-11-13 (`lib/furniture.ts` there, one form: an oak and rattan cabinet vanity). That hub is being retired, and its D1 tables (saved concepts, Adobe render jobs) go with it. The model was ported into this repo on 2026-11-20 so the repo owns it.

Constraints that shaped the design:

- The storefront runs on Oxygen (Workers). No Python, no filesystem, no long jobs there.
- Image generation costs money per call and does not respect geometry.
- The shop works in inches; CAD tools and the model are easier in mm.
- Output is a concept study. Nothing here is engineered: joinery, loads, wood movement and tolerances are unresolved, and every export says so.

## Decision

1. **One pure model, two front ends.** `app/utils/furniture-studio.js` is plain JS with no runtime imports: parameters, validation, design checks, parts, materials, cost, render prompt and the CSV / DXF / OpenSCAD / CadQuery exports. The `/ops/design` tab (`app/components/ops/furniture-studio.tsx`) and the local stdio MCP server (`scripts/furniture-studio-mcp.mjs`) both import it, so the page and an agent always compute the same numbers.
2. **Forms, not a general CAD.** A concept has a `form` and a fixed parameter list for that form (`FORMS`, each with its own fields, seed and layout function). Adding a piece means adding a form. Saves from before `form` existed load as `cabinet` (`upgradeConcept`).
3. **Storage stays out of the databases.**
   - The page keeps one draft in the browser (`localStorage`) and moves concepts by **Export JSON / Import JSON**. Nothing is written to Supabase or Shopify, and the route has no action.
   - The MCP server writes immutable revisions to local files: `$FURNITURE_STUDIO_DIR` (default `~/.moderncre8ve/furniture-studio`) → `concepts/<id>/r<N>.json`, `exports/<id>/r<N>/…`. It has no network access.
   - The JSON export is the one interchange format between the two (`toJsonExport`, `import_concept`). Importing clears the review checks.
4. **Design checks block; review gates only record.** `designIssues` returns blocking errors (colliding or impossible geometry) and advisories. A blocked concept gets no build pack and should not be rendered. The ten prototype-readiness gates (`GATES`: mockup, samples, drawer test … pilot) are checkboxes that record an owner decision; nothing approves automatically.
5. **Model and CAD exports in mm; everything shop-facing in inches** (owner rule, 2026-12-02). Build packs, cut sheets, drawings and render prompts are in inches to the nearest 1/16 (prompts to 1/2), with mm alongside in summaries: `63 1/8 in (1604 mm)`. The page's length inputs accept `2 3/16`, `2-3/16`, `2.1875` or `55 mm` and store exact mm, so saved concepts and MCP parameters did not change.
6. **Build packs are a second layer, per form.** `app/utils/furniture-build-pack.js` and `furniture-build-pack-sheets.js` turn a concept into a lettered inch cut list, drawer-box and slide fit (side-mount by default; an apron concept with `undermount` = 1 is sized to Blum TANDEM 563H from the `UNDERMOUNT` table in the model), parts nested on 3/4 in ply (96 × 48) and 1/4 in luan (48 × 24), a CNC DXF per sheet, a printable HTML cut sheet and a GLB assembly. Shop standards live in one place (`BUILD_PACK_SPEC`). Only forms listed in `PACK_FORMS` have one.
7. **Heavy CAD runs locally, never on Oxygen.** STEP and STL go through `scripts/furniture-studio-export-step.py`, which needs CadQuery; the MCP server calls the interpreter named by `FURNITURE_STUDIO_PYTHON`. Without it the tools say so and the rest still works.
8. **Renders are prompts first, images second, and never automatic.** The model writes the prompt (`renderPrompt`, MCP `build_render_prompt`); nothing in the app or the MCP server calls an image service. An agent sends the prompt to **fal** (`https://mcp.fal.ai/mcp`, a remote MCP server in `.mcp.json`, OAuth per user, no key in the repo or `.env`) following the `fal-render` skill: pick the model through fal's own tools, state the model, image count and price, wait for a yes for each batch, save outputs under `renders/<concept-id>/r<revision>/` with a `prompt.txt`, then check the image against the cut list. A render with the wrong drawer count is a failed render. Renders are concept visualization only and never go to Shopify or marketing without the owner saying so. Only the design prompt (and a reference image the owner supplies) goes to fal, never ops or customer data. fal replaced the prototype's in-page Adobe generation.
9. **Access.** `/ops/design` sits behind the Ops sign-in (`requireOpsAccess`), is `noindex`, and is linked from the Ops nav as **Design**.
10. **Tests in CI.** `npm run test:furniture` (model, MCP server over stdio, build pack) runs in `.github/workflows/typecheck.yml`.

## Status on 2026-12-04

### Forms

| Form key | Piece | Source | Build pack |
|---|---|---|---|
| `cabinet` | Asymmetric cabinet vanity / desk (oak, rattan, leather pulls, sled bases) | Ported from the prototype | No |
| `apron` | Slab-side apron desk / vanity | Added 2026-11-28 (#228, #229) | Yes (#232, #234) |
| `bed` | Platform bed, wall headboard, floating nightstands, splayed tapered legs | Sketches 12 / 13 (#238, #244) | Yes, with a leg page (#240) |
| `faceted` | Faceted-front tall cabinet, 64 in | Sketch 16 (#250) | No |
| `credenza` | Credenza on a splayed leg base (the Haven, 72 x 20 x 36 in) | Product listing, owner's dimension sheet and photo; added 2026-12-05 | No |
| `slatbed` | Slat-headboard platform bed (the Warwick, queen 64 x 86 x 37 in) | Sizes from the product listing, construction from the owner's 3D model (The Warwick.glb); added 2026-12-05 | No |
| `panelbed` | Panel-headboard bed with freestanding nightstands (the Bosco with its side tables, queen bed 64 in wide, 36 in tall) | Width and height from the product listing, construction from the owner's 3D model (Bosco Bed with Side Tables.glb); added 2026-12-05. Open points in `docs/furniture-studio/README.md` | No |
| `framebed` | Frame-top bed with a floating headboard (the Mansfield, king 85 in wide, 42 in tall) | Width and height from the product listing, construction from the owner's 3D model (The Mansfield.glb); added 2026-12-08. Open points in `docs/furniture-studio/README.md` | No |

### Surfaces

- **`/ops/design`**: live. Since 2026-12-07 the page opens with a **Models** gallery (`app/components/ops/furniture-models.tsx`): one entry per form from its seed, with saved fal concept renders for the 3/4 and Front views (`app/assets/furniture-studio/`, downsized from `docs/furniture-studio/renders/`) and a three.js orbit drawing of the live part list for Side, Top and 3D (`furniture-model-scene.client.ts`, loaded on demand, browser only). Since 2026-12-09 the whole page follows the "Less, but better" brand: pictures with nothing printed over them, view switches as text beneath, the reference models as a ledger whose 3D view and notes open per row, and a workbench set in hairlines rather than boxed panels, with one parameter per line (mm beside it, the allowed range while the field has focus) and downloads as text links. Signal Orange appears only as the primary button's hover. The workbench's panel, field and button styles are local to `furniture-studio.tsx`; the other Ops tabs keep the shared ones in `ops-shell.tsx`. **Open in workbench** loads that seed into the workbench below. Workbench tabs: Design (iso / front / side / plan drawing, parameters in inches), Materials and cost, Render prompt, Build pack, Release (review gates and exports). `https://moderncre8ve.com/ops/design` answers 302 to the Ops login when signed out, as intended.
- **`furniture-studio` MCP server**, 12 tools: `get_design_template`, `list_concepts`, `get_concept`, `save_concept`, `evaluate_concept`, `get_cut_list`, `export_concept`, `build_render_prompt`, `import_concept`, `get_build_pack`, `export_cnc_dxf`, `export_3d`.
- **fal**: configured in `.mcp.json`; the endpoint is reachable and answers 401 until a user signs in.
- **Tests**: 45 tests, 44 pass and 1 is skipped where Python has no CadQuery (the STEP / STL export test). Checked in a cloud session on 2026-12-04.

### Rollout so far

| Date | Change |
|---|---|
| 2026-11-13 | Codex builds the `/design` tab in the ChatGPT-hosted prototype hub |
| 2026-11-20 | Ported: model, `/ops/design`, MCP server, `fal-render` skill, tests |
| 2026-11-28 | `apron` form; 3/4 in sheet stock allowed on its top and sides |
| 2026-12-02 | Apron build pack; ply grouped by exact thickness; cost allowances reset on form switch; `bed` form and owner sketches saved; bed build pack; splayed, tapered legs; imperial shop output; inch inputs on the page; `faceted` form |
| 2026-12-05 | Apron: front overhang split from the end overhang (`frontOverhang`; older saves keep one value for both); undermount runners (`undermount`) sized from Blum's 563H planning data in the model and the build pack, with an advisory when the inside depth clears the minimum by under 3 mm |
| 2026-12-07 | Apron: lift-out divider trays (`trayRows` × `trayCols`, 0 = none; older saves have none) in the model, the build pack (1/4 in ply on 24 × 48 panels, half-lapped grid) and the 3D assembly. The slab-side vanity revision 4 has a 2 × 3 tray in both drawers |

### Where it runs

| | Owner's Mac | Cloud session (claude.ai/code) |
|---|---|---|
| Concept store | `~/.moderncre8ve/furniture-studio`, persistent | Same path inside the container: **empty at start and lost when the session ends** |
| furniture-studio MCP | Works | Works (needs nothing but Node) |
| STEP / STL | Works when `FURNITURE_STUDIO_PYTHON` points at a venv with CadQuery | Not available: CadQuery is not installed |
| fal | Sign in once with `/mcp` → fal → Authenticate | Not signed in. A cloud session cannot run that OAuth flow for a server from `.mcp.json`; see Open items 1 |

## Consequences

- A draft on the page exists in one browser. Clearing site data, or switching machine, loses it unless it was exported. Two people cannot see the same concept without passing a JSON file.
- The page and the MCP store are separate. A concept made on the page reaches an agent only through Export JSON → `import_concept`, and back through `export_concept` → Import JSON.
- No saved concepts are in the repo. A new cloud session starts from the seeds (`get_design_template`) or from a JSON file the owner supplies.
- Each new form is real work in three places: the model (fields, seed, layout, checks, parts, prompt), the drawing in the page, and, if wanted, the build pack. The files are already large (model 2,125 lines, build pack 1,976 + 1,417, page 1,082, MCP 1,031).
- Renders cost fal credits and are not reproducible from the repo; only the prompt is. Render files live outside the repo.
- Everything is labelled CONCEPT STUDY — NOT FOR MANUFACTURE. A build pack is a shop aid for a prototype, not a released drawing.

## Open items

In rough priority order for continuing development:

1. **fal in cloud sessions.** fal is in `.mcp.json`, so it loads in every session, but it needs an OAuth sign-in that a cloud session cannot start. To use it from the cloud, the owner adds fal as a custom connector at `https://claude.ai/customize/connectors` (URL `https://mcp.fal.ai/mcp`), signs in there, and starts a new session; connectors are read at session start. Not yet tested. Do not solve this by putting a fal key in the repo or `.env` (standing rule).
2. **Concepts that survive a cloud session.** *Settled by ADR-0013 (2026-12-06): commit them under `docs/furniture-studio/concepts/<slug>-<date>/`; private or large files go to Drive.* Original text: decide whether exported concept JSON is committed (for example under `docs/furniture-studio/concepts/`; the repo is public, so only designs the owner is happy to publish) or kept in Drive and imported per session. Until then a cloud session's saved revisions and renders are lost when the container is reclaimed, unless they are sent to the owner or committed first.
3. **Build pack for `faceted`**: door blank glue-up, facet toolpath, case cut list, hinge boring, shelf-pin spacing, grain direction on the carved faces.
4. **Build pack for `cabinet`**, the original form, which still has none.
5. **Bed**: the tilted headboard and turned legs of sketch 09, compound leg splay toward head and foot, and the leg-to-rail fixing are not modelled.
6. **Next forms from the sketches** (`docs/furniture-studio/README.md` → Status): angular desk (01, 03, 04), dresser / vanity (06–08), atomic credenza (02), wing-back dining chair (17, 19, 20), plywood lounge chair (18), Y-end bench base (15, 10), bar cart (05). `Atomic_table` has no JPG yet. Only sketch 16 carries a dimension, so each needs sizes from the owner first.
7. **Not ported from the prototype**: server-saved revisions, generating images from the page, the print plan sheet, and the live read of the ChatGPT design Page (`DESIGN_PAGE_URL`). Before the prototype is switched off, export any concepts still in it (retirement doc § 2).
8. **Shared drafts.** If a second person needs to work on concepts, the page needs server storage (the Ops Supabase is the obvious place). Not needed while the owner is the only designer.
9. **CadQuery in the cloud.** Add it to the environment's setup script only if STEP / STL from cloud sessions is wanted; it is a large install.
10. **Release path.** No link exists yet from a concept to a production PO (ADR-0001) or a product listing. The review gates are the only record that a design is ready to quote.

## Alternatives considered

- **Keep the studio in the ChatGPT-hosted hub.** Rejected: that hub is being retired and only the owner's ChatGPT account can reach it.
- **A general CAD tool as the source of truth (Fusion, SketchUp, Onshape).** Rejected for the concept stage: no cost or cut list tied to the same parameters, and an agent cannot drive it. The studio exports STEP / DXF / OpenSCAD so a concept can move into CAD when it is worth engineering.
- **Save concepts in the Ops Supabase from day one.** Deferred (Open items 8): one designer, and browser draft plus JSON kept the port small with no schema to migrate.
- **Generate images from the page or inside the MCP server.** Rejected: it would put a fal key on Oxygen or on disk and make spending a side effect of a button or a tool call. Keeping generation in the agent, with a yes per batch, keeps the cost decision with the owner.
- **Adobe Firefly for renders** (what the prototype used). Replaced by fal; the MCP tool text still names both as examples of image tools that spend credits.
- **One unit system everywhere.** Rejected: the shop reads inches, CAD exchange is cleaner in mm. Converting at the output edge keeps stored concepts stable.

## How to pick this up

1. Read `docs/furniture-studio/README.md` (sketch index, what each form models and leaves out).
2. Run `npm run test:furniture`.
3. In an agent session: `get_design_template` for a form's fields, ranges and seed → `save_concept` → `evaluate_concept` → `get_cut_list` / `get_build_pack`. Quote results to the owner in inches.
4. To add a form, follow the `faceted` change (#250) for a form without a build pack, or `bed` (#238, #240, #244) for one with: fields and seed in `FORMS`, a layout function, checks in `designIssues`, parts in `conceptParts`, the prompt in `renderPrompt`, the drawing in the page, tests, then the README status table and the `fal-render` review list.
5. For renders, use the `fal-render` skill and ask before every batch.
6. For the whole path from a new idea to a merged PR (intake, concept folder, PR, CI, deploy), follow [`docs/furniture-studio/workflow.md`](../furniture-studio/workflow.md) (ADR-0013).
