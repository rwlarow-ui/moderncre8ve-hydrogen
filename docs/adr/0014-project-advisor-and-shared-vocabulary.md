# ADR-0014: A project advisor for loose ends, workflow fixes and a shared vocabulary

**Status:** Proposed. Options E, A and B were built at the owner's request: the vocabulary and register table on 2026-12-14 ([`docs/vocabulary.md`](../vocabulary.md)) and the loose-ends script on 2026-12-15 (`npm run loose-ends`, `scripts/loose-ends.mjs`) and the `advisor` skill the same day (`.claude/skills/advisor/`). Options C, D and F are not built; D waits on the owner judging two manual briefs. It lays out the options and a recommended order so the owner can pick.
**Date:** 2026-12-14
**Decider:** Rob LaRow (owner)
**Builds on:** ADR-0008 (Ops Hub context publisher), ADR-0013 (idea intake and PR lifecycle). Related: `docs/tech-debt-2026-10.md`, `docs/session-handoff-2026-12-07.md`, the `healthcheck` skill.

## Context

The project runs on many short agent sessions. Each one finishes its task and leaves a record, but nothing looks across the records and says what is still open, what is stale, or what would make the next session cheaper. On 2026-12-14 that looks like this:

| # | Finding | Evidence |
|---|---|---|
| F1 | Open work is tracked in at least five places that are kept in step by hand: the tech debt register, the catalog rollout folder, ADR status lines, dated handoff docs, and the Ops Hub copies of each. | `docs/tech-debt-2026-10.md`; hub sources `debt-register` (rev 2) and `catalog-todos` (rev 14) are hand-written summaries of repo files |
| F2 | Four of thirteen ADRs are still Proposed (0001, 0002, 0005, 0006), some since October, with no date by which they are decided or dropped. | `docs/adr/` status lines |
| F3 | The debt register's Dec 10 hub copy lists 21 open or mitigated items. Nine wait on the owner and five are marked as doable by an agent without a decision; all five were still open in that copy (not re-checked against the code on Dec 14). | hub source `debt-register`, "What an agent can do without a decision" |
| F4 | Seven of the thirteen Ops Hub sources have a seed summary and no published document. Four of them are owner dailies last dated Nov 12. | `list_context`, 2026-12-14 |
| F5 | The owner's to-do list had no settled home when this was written: a To-dos tab was built and reverted. **Update 2026-12-15:** the tab was reapplied in #332 as the owner-only `rob-todos` hub source, republished twice a day by a scheduled Claude task. That task already does part of option D for owner items. | #324, reverted in #326, reapplied in #332 |
| F6 | The same thing has several names, and one name means several things. "Held", "Draft", "Unlisted", "being refreshed" and `request-only` overlap. "Wave", "batch" and "release" overlap. "Ops Hub" means the `/ops` app, the "OPS HUB MCP" Shopify app, the Ops Hub MCP connector and the local `ops-dashboard` server. Sessions re-derive these each time, and one hub revision reported channel facts wrongly before correcting itself. | `CLAUDE.md`; hub source `catalog-todos`, "Channels (corrected later on Dec 11)" |
| F7 | Parallel sessions can open and merge their own PRs with no roster (tech debt #22), so two sessions can pick up the same loose end. | `docs/tech-debt-2026-10.md` #22 |
| F8 | `CLAUDE.md` carries state (counts, dates, token details) alongside rules, so it goes stale and every session pays to read it. | `CLAUDE.md` Store, Admin API Access |

## Options

Each option is small on its own. They stack.

### A. A loose-ends script (no model)

`npm run loose-ends`: a read-only Node script that prints one table from sources already in the repo and on GitHub: ADRs by status and age, open debt-register rows, open PRs and their age, unstruck items in dated docs, docs whose "verified" date is older than a threshold, and `CLAUDE.md` claims that can be checked mechanically (ADR count, skill list, scripts named in the file).

- For: deterministic, free to run, testable, usable in CI and by every other option.
- Against: it lists; it does not judge or rank.

### B. An `advisor` skill

`.claude/skills/advisor/`: instructions for a session to run A, read the registers and the hub with `list_context`, and return a short brief in a fixed shape:

1. **Needs the owner** (a decision, a login, an Admin action), each with the one question to answer.
2. **An agent can do now**, ranked by the register's own score, each with the files it touches.
3. **Stale or contradictory**, each with both sources quoted.
4. **Workflow suggestions**, at most three, each with what it saves and what it costs.

The skill is read-only: it does not edit Shopify, merge, or start the work it recommends.

- For: on demand, uses what is already here, follows the pattern of the seven existing skills.
- Against: only runs when someone asks.

### C. An `advisor` subagent

`.claude/agents/advisor.md` with read-only tools (Read, Grep, Glob, the read-only MCP tools). Any session can ask it "what else does this change leave open?" before closing a PR.

- For: an independent read that is not anchored on the session's own work; keeps the long file reads out of the main session's context.
- Against: one more thing to keep current; overlaps B unless B stays the brief and C stays the per-PR check.

### D. A scheduled advisor brief

A weekly scheduled cloud session that runs B and publishes the brief to a new Ops Hub source (`advisor-brief`) with `publish_context`. It publishes to the hub and does not commit, because every push builds an Oxygen deployment.

- For: the brief arrives without being asked for, in the place the owner already reads.
- Against: spends tokens weekly whether or not anything changed; a brief nobody reads is another stale document (see F4). Needs the cloud environment gaps in tech debt #21 closed for the parts that read Shopify.

### E. A shared vocabulary (the ontology)

One file, `docs/vocabulary.md`, in two parts:

1. **Terms.** One line each, with the system of record: product states (Active, Draft, Unlisted, Archived, held, `request-only`), rollout terms (scope, wave, batch, release, protected), studio terms (form, concept, revision, lineage, build pack), hub terms (source, revision, seed, visibility), and the several things called "Ops Hub".
2. **Registers.** A table of every list of open work: what it tracks, the file or hub source of record, who updates it and when. Each hub copy names the repo file it summarises.

One rule goes with it: a fact has one home, and other places link to it. State moves out of `CLAUDE.md` into the register that owns it (F8), leaving rules and pointers.

- For: cheapest fix for F1, F6 and F8; makes A and B simpler because they read a known list of registers.
- Against: a glossary nobody enforces drifts. A can check that every register in the table exists and was touched within its stated interval.

### F. Guardrails in the harness

Small additions to `.claude/settings.json` and CI (Biome is already in CI, in the Typecheck workflow, so ADR-0013 F3 is closed): a `paths-ignore` rule on the deploy workflow for docs-only pushes (tech debt #4; ADR-0013 F6 accepted the cost, so this reopens that), and a session-end reminder to update the register a session touched.

- For: removes whole classes of loose end at the source.
- Against: each is its own decision; the deploy rule changes how the owner previews `/ops/design`.

## Recommendation

Build in this order, stopping wherever the value runs out:

1. **E, the vocabulary and register table.** A day's work, docs only.
2. **A, the script,** with tests, reading the register table from E.
3. **B, the skill.** Run it by hand twice and judge the briefs.
4. **D, weekly to the hub,** only if the two manual briefs were worth reading.
5. **C and F** as separate, later decisions.

Limits that apply to every option: the advisor reads and recommends. It never merges, never writes to Shopify, never publishes over a hub source other than its own, and never spends fal credits. Every item it reports names its source, and anything it could not check is listed as unchecked.

## Consequences

- One more skill and one more script to maintain. The script's tests keep it honest; the skill needs a review whenever a register is added or retired.
- The hub gains a source (`advisor-brief`) if D is taken. F4 says to retire unused sources at the same time.
- Moving state out of `CLAUDE.md` shortens it, and means a session must open a register to get a current count.
- This does not solve tech debt #22 (parallel sessions). The brief can show two open PRs touching the same item; it cannot stop them.

## Open questions for the owner

1. Where should the brief land: chat only, the Ops Hub, or both?
2. Weekly, or only when asked?
3. The owner's to-do list now has its own scheduled task and hub source (`rob-todos`, F5). Should the advisor brief feed that list, or stay separate?
4. Which of the seven empty hub sources (F4) should be withdrawn?
5. Is `docs/vocabulary.md` the right home, or should the terms live in `CLAUDE.md`?
