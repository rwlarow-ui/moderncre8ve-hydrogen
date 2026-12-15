import assert from "node:assert/strict";
import test from "node:test";
import {
  ageDays,
  collect,
  countUnticked,
  extractPaths,
  parseAdr,
  parseDebtRegister,
  parseRegisters,
  problems,
  render,
  rolloutSummary,
  summarise,
} from "../scripts/loose-ends.mjs";

test("ageDays counts whole days and rejects bad dates", () => {
  assert.equal(ageDays("2026-12-01", "2026-12-15"), 14);
  assert.equal(ageDays("2026-12-15", "2026-12-15"), 0);
  assert.equal(ageDays("soon", "2026-12-15"), null);
});

test("parseAdr reads number, title, date and state", () => {
  const adr = parseAdr(
    "# ADR-0014: An advisor\n\n**Status:** Proposed. Nothing built.\n**Date:** 2026-12-14\n",
    "0014-an-advisor.md",
  );
  assert.deepEqual(
    [adr.number, adr.title, adr.state, adr.date],
    [14, "An advisor", "proposed", "2026-12-14"],
  );
  assert.equal(
    parseAdr("# T\n**Status:** Accepted — shipped\n", "0003-x.md").state,
    "accepted",
  );
  assert.equal(
    parseAdr("# T\n**Status:** Implemented and deployed\n", "0008-x.md").state,
    "implemented",
  );
  assert.equal(parseAdr("# T\n", "0009-x.md").state, "other");
});

test("parseDebtRegister classifies rows by their marker", () => {
  const rows = parseDebtRegister(
    [
      "| # | Item | Type | I | R | E | Score | Why |",
      "|---|---|---|---|---|---|---|---|",
      "| 1 | **✅ Resolved 2026-11-22:** the clone was removed | Infra | 5 | 5 | 1 | **50** | x |",
      "| 2 | Project docs are a stale snapshot and the knowledge base is full | Docs | 5 | 4 | 1 | **45** | y |",
      "| 14 | **🟡 Mitigated (#195):** held handles serve a 404 | SEO | 4 | 4 | 2 | **32** | z |",
      "| 1 | a step row with too few cells |",
    ].join("\n"),
  );
  assert.deepEqual(
    rows.map((r) => [r.id, r.state, r.score]),
    [
      [1, "resolved", 50],
      [2, "open", 45],
      [14, "mitigated", 32],
    ],
  );
  assert.equal(
    rows[1].item,
    "Project docs are a stale snapshot and the knowledge base is full",
  );
});

test("summarise strips emphasis and caps the length", () => {
  assert.equal(summarise("**Bold** and `code`"), "Bold and code");
  assert.ok(summarise("x".repeat(300)).length <= 110);
});

test("extractPaths keeps repo paths and skips placeholders", () => {
  assert.deepEqual(
    extractPaths(
      "See `docs/adr/`, `app/utils/seo.server.ts:12`, `CLAUDE.md`, `npm run x`, `docs/<slug>/README.md`, `docs/seo-snapshot-*.md` and `~/Developer/x`.",
    ),
    ["CLAUDE.md", "app/utils/seo.server.ts", "docs/adr/"],
  );
});

test("parseRegisters reads the vocabulary table", () => {
  const rows = parseRegisters(
    [
      "## 2. Registers",
      "",
      "| Register | Tracks | Home | Hub copy | Updated |",
      "|---|---|---|---|---|",
      "| Tech debt | Items | `docs/tech-debt-2026-10.md` | `debt-register` | Often |",
      "| Code changes | PRs | GitHub | none | Always |",
      "",
      "### Gaps",
      "| not | a | register | row | here |",
    ].join("\n"),
  );
  assert.deepEqual(
    rows.map((r) => r.register),
    ["Tech debt", "Code changes"],
  );
  assert.deepEqual(rows[0].paths, ["docs/tech-debt-2026-10.md"]);
  assert.deepEqual(rows[0].hubCopies, ["debt-register"]);
  assert.deepEqual(rows[1].paths, []);
});

test("rolloutSummary finds lag and overdue reviews", () => {
  const summary = rolloutSummary(
    {
      protectedProducts: ["a"],
      batches: [{ id: "b1", handles: ["x"] }],
      entries: [
        {
          disposition: "held",
          wave: 1,
          reviewDate: "2026-11-09",
          release: { status: "ACTIVE" },
        },
        { disposition: "held", wave: 2, reviewDate: "2026-11-09" },
        { disposition: "held", wave: 2, reviewDate: "2027-01-01" },
        { disposition: "ready", wave: 3, reviewDate: "2026-11-09" },
      ],
    },
    "2026-12-15",
  );
  assert.equal(summary.entries, 4);
  assert.equal(summary.liveButHeld, 1);
  assert.equal(summary.heldPastReview, 1);
  assert.deepEqual(summary.byWave, { 1: 1, 2: 2, 3: 1 });
  assert.deepEqual(summary.batches, [{ id: "b1", products: 1 }]);
});

test("countUnticked counts only empty checkboxes", () => {
  assert.equal(countUnticked("- [ ] a\n- [x] b\n  * [ ] c\ntext [ ] d"), 2);
});

test("the repo's own registers resolve", () => {
  const data = collect({ today: "2026-12-15" });
  assert.ok(data.adrs.length >= 14);
  assert.ok(data.debt.length >= 25);
  assert.equal(data.rollout.entries, 60);
  assert.ok(data.registers.length >= 10);
  // Every path named in the vocabulary and in CLAUDE.md must exist.
  assert.deepEqual(problems(data), []);
  assert.equal(data.pullRequests, undefined);
  const report = render(data);
  assert.match(report, /^# Loose ends — 2026-12-15/);
  assert.match(report, /## Tech debt/);
});
