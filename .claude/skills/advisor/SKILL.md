---
name: advisor
description: Read-only project advisor for the ModernCre8ve repo. Produces a short brief of loose ends — what needs the owner, what an agent can do now, what is stale or contradictory, and up to three workflow suggestions — from the registers in docs/vocabulary.md and the Ops Hub. Use when asked "what's still open", "what should I do next", "any loose ends", for an advisor or status brief, before closing a long session, or to check what a change leaves open.
---

# Advisor (ADR-0014 option B)

Looks across the project's registers and says what is still open. It **reads and recommends**.
It never merges, never writes to Shopify, never publishes over a hub source, never spends fal
credits, and does not start the work it recommends. If the owner picks an item, that is a new task.

Words and homes: `docs/vocabulary.md`. Use its terms (Held is not Draft, a wave is not a batch)
and its four item states: needs the owner, agent can do, mitigated, resolved.

## 1. Gather (in this order)

1. `npm run loose-ends -- --github`. This is the skeleton: Proposed ADRs and their age, open tech
   debt by score, rollout register counts and lag, each register's last change, doc paths that no
   longer exist, open PRs. If `gh` fails the PR section says "Not checked"; carry that through.
2. Read the homes behind anything you will report. Start with `docs/tech-debt-2026-10.md`
   (scoping notes and numbered remediation steps) and the status line of each Proposed ADR.
   Don't report a row you have only seen in the summary table.
3. The Ops Hub, if the connector is present: `list_context`. Note each source's revision, date
   and status, and read `rob-todos`, `catalog-todos` and `debt-register`. No connector: say the
   hub was not read.
4. Only if the question needs it: live Shopify (`get_catalog_rollout_status`, `list_products`)
   or the live site (`curl -sI https://moderncre8ve.com/`). Otherwise say these were not checked.

## 2. Check before you report

- **Re-check against the code.** A register says an item is open; confirm it still is (grep the
  file, read the workflow). Registers lag. Drop what is already fixed and say so under Stale.
- **Find the home.** If the same item appears in two places, report it once, under its home from
  `docs/vocabulary.md`, and list the copy under Stale if the two disagree.
- **Owner or agent?** An item needs the owner if it takes a decision, a sign-in, a secret, a
  Shopify Admin action, money, or anything customer-facing that is not already approved. The tech
  debt register's "What needs the owner" and "What an agent can do without a decision" lists are
  the starting point, not the answer.
- **Parallel work.** If an open PR already touches an item, name the PR and do not list the item
  as something an agent can pick up (tech debt #22).

## 3. The brief

Lead with one sentence: how many items in each of the first two sections, and the single most
valuable next step. Then four sections, in this order. Leave a section out when it is empty.

1. **Needs the owner.** Each item: what it is, the one question to answer or action to take, and
   what it unblocks. Highest register score first. At most seven; say how many more there are.
2. **An agent can do now.** Each item: what it is, the files it touches, the checks to run, and
   its register number. Ranked by the register's own score. At most five.
3. **Stale or contradictory.** Each item: both sources quoted with their dates, and which one is
   the home. Include registers whose home has not changed in over 30 days while items in them are
   open, and hub copies older than the repo file they summarise.
4. **Workflow suggestions.** At most three. Each: what to change, what it saves, what it costs,
   and the evidence (a PR number, a repeated correction, a count from the report). No suggestion
   without evidence from this repo.

End with **Not checked**: every source from § 1 that was skipped or failed.

Rules for the writing:

- Every item names its source (`docs/tech-debt-2026-10.md` #19, ADR-0002, hub `catalog-todos` r14).
- Dates are absolute. Counts come from the report or a read, never from memory or `CLAUDE.md`.
- Plain sentences the owner can act on. Inches-first and the other owner rules in `CLAUDE.md` apply.
- Reply in chat. Don't write the brief to a file or publish it unless asked. If asked to publish
  it to the hub, that needs a registered source first (ADR-0014 option D), which is a code change.

## 4. Narrow uses

- **"What does this change leave open?"** Run § 1 step 1, then read the PR's diff. Report only
  items the diff touches, makes stale, or should have updated (a register row, a hub copy, a
  term in `docs/vocabulary.md`, a count in `CLAUDE.md`).
- **"What can you do right now?"** Sections 2 and Not checked only.
- **One register.** Sections 1–3 for that register only.

## 5. Keeping this skill current

When a register is added, moved or retired, change `docs/vocabulary.md` § 2 first;
`npm run test:loose-ends` fails if a path named there does not exist. Change this file only when
the steps or the shape of the brief change.
