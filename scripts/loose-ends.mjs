#!/usr/bin/env node
/**
 * Loose ends: one read-only table of what is still open across the repo's
 * registers (ADR-0014 option A). It reads files and git history only; with
 * `--github` it also lists open pull requests through the `gh` CLI.
 *
 *   npm run loose-ends                 # Markdown report
 *   npm run loose-ends -- --json       # the same data as JSON
 *   npm run loose-ends -- --github     # add open pull requests
 *   npm run loose-ends -- --check      # exit 1 when a named path is missing
 *
 * It lists; it does not judge, rank or change anything. The registers it reads
 * are the ones named in docs/vocabulary.md § 2.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const ADR_DIR = "docs/adr";
const DEBT_REGISTER = "docs/tech-debt-2026-10.md";
const ROLLOUT_REGISTER = "docs/catalog-rollout-2026-11/register.json";
const VOCABULARY = "docs/vocabulary.md";
const INSTRUCTIONS = "CLAUDE.md";

/** Top-level folders a backticked token must start with to count as a repo path. */
const PATH_ROOTS = [
  "app/",
  "docs/",
  "scripts/",
  "tests/",
  "public/",
  "design-system/",
  ".claude/",
  ".github/",
];

/** Root-level files that count as repo paths when named in a document. */
const ROOT_FILES = ["CLAUDE.md", "package.json", ".mcp.json"];

const DAY_MS = 86400000;

/** Whole days from an ISO date (`2026-12-14`) to `today`; null when unparseable. */
export function ageDays(isoDate, today) {
  const then = Date.parse(`${String(isoDate).slice(0, 10)}T00:00:00Z`);
  const now = Date.parse(`${String(today).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(then) || Number.isNaN(now)) return null;
  return Math.floor((now - then) / DAY_MS);
}

/**
 * Read an ADR's number, title, date and the first word of its status line.
 * `state` is normalised to proposed / accepted / implemented / other.
 */
export function parseAdr(text, file) {
  const number = Number((file.match(/(\d{4})-/) || [])[1]);
  const title = (text.match(/^#\s+(?:ADR-\d+:\s*)?(.+)$/m) || [])[1] || file;
  const statusLine = (text.match(/^\*\*Status:\*\*\s*(.+)$/m) || [])[1] || "";
  const date = (text.match(/^\*\*Date:\*\*\s*(\d{4}-\d{2}-\d{2})/m) || [])[1];
  const word = (statusLine.match(/[A-Za-z]+/) || [""])[0].toLowerCase();
  const state = ["proposed", "accepted", "implemented"].includes(word)
    ? word
    : "other";
  return {
    number,
    file,
    title: title.trim(),
    state,
    status: statusLine.trim(),
    date: date || null,
  };
}

/** Split one Markdown table row into trimmed cells. */
function cells(line) {
  return line
    .replace(/^\s*\|/, "")
    .replace(/\|\s*$/, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim());
}

/**
 * Rows of the tech debt register's prioritised list. A row is `resolved` when
 * its item cell carries the ✅ marker, `mitigated` with 🟡, otherwise `open`.
 */
export function parseDebtRegister(text) {
  const rows = [];
  for (const line of text.split("\n")) {
    if (!/^\|\s*\d+\s*\|/.test(line)) continue;
    const c = cells(line);
    if (c.length < 7) continue;
    const item = c[1];
    const state = item.includes("✅")
      ? "resolved"
      : item.includes("🟡")
        ? "mitigated"
        : "open";
    rows.push({
      id: Number(c[0]),
      state,
      type: c[2],
      score: Number(c[6].replace(/\*/g, "")) || null,
      item: summarise(item),
    });
  }
  return rows;
}

/** First sentence of a register cell, without Markdown emphasis, capped. */
export function summarise(cell, max = 110) {
  const plain = cell
    .replace(/[✅🟡]/gu, "")
    .replace(/\*\*|~~/g, "")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const first = plain.split(/(?<=\.)\s/)[0];
  const text = (first.length >= 40 ? first : plain).replace(/[.:]$/, "");
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/**
 * Backticked tokens in `text` that name a path in this repo. Tokens with
 * placeholders or globs (`<slug>`, `*`) are skipped: they cannot be checked.
 */
export function extractPaths(text) {
  const found = new Set();
  for (const match of text.matchAll(/`([^`\n]+)`/g)) {
    let token = match[1].trim();
    if (/[<>*$~{}\s]/.test(token)) continue;
    token = token.replace(/[#:].*$/, "").replace(/[.,;]+$/, "");
    if (
      ROOT_FILES.includes(token) ||
      PATH_ROOTS.some((r) => token.startsWith(r))
    )
      found.add(token);
  }
  return [...found].sort();
}

/** The register table in docs/vocabulary.md § 2: name, home paths, hub copies. */
export function parseRegisters(text) {
  const section = text.split(/^## 2\. Registers$/m)[1] || "";
  const table = section.split(/^### /m)[0];
  const rows = [];
  for (const line of table.split("\n")) {
    if (!line.startsWith("|")) continue;
    const c = cells(line);
    if (c.length < 5 || c[0] === "Register" || /^-+$/.test(c[0])) continue;
    rows.push({
      register: c[0],
      tracks: c[1],
      home: c[2],
      paths: extractPaths(c[2]),
      hubCopies: [...c[3].matchAll(/`([^`]+)`/g)].map((m) => m[1]),
    });
  }
  return rows;
}

/** Counts from the catalog rollout register, plus held entries past review. */
export function rolloutSummary(register, today) {
  const entries = register.entries || [];
  const count = (pick) => {
    const out = {};
    for (const entry of entries) {
      const key = String(pick(entry) ?? "none");
      out[key] = (out[key] || 0) + 1;
    }
    return out;
  };
  const overdue = entries.filter(
    (e) =>
      e.disposition === "held" &&
      e.release?.status !== "ACTIVE" &&
      e.reviewDate &&
      ageDays(e.reviewDate, today) > 0,
  );
  return {
    entries: entries.length,
    protected: (register.protectedProducts || []).length,
    byDisposition: count((e) => e.disposition),
    byWave: count((e) => e.wave),
    byReleaseStatus: count((e) => e.release?.status),
    batches: (register.batches || []).map((b) => ({
      id: b.id,
      products: (b.handles || []).length,
    })),
    heldPastReview: overdue.length,
    // The register lags Shopify when an entry is live but still marked held.
    liveButHeld: entries.filter(
      (e) => e.disposition === "held" && e.release?.status === "ACTIVE",
    ).length,
  };
}

/** Unticked Markdown checkboxes in a document. */
export function countUnticked(text) {
  return (text.match(/^\s*[-*]\s+\[ \]/gm) || []).length;
}

const read = (root, file) => readFileSync(join(root, file), "utf8");

function lastChanged(root, path) {
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%cs", "--", path], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return out || null;
  } catch {
    return null;
  }
}

function openPullRequests(root) {
  try {
    const out = execFileSync(
      "gh",
      ["api", "repos/{owner}/{repo}/pulls?state=open&per_page=100"],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    return JSON.parse(out).map((pr) => ({
      number: pr.number,
      title: pr.title,
      draft: pr.draft,
      branch: pr.head?.ref,
      opened: pr.created_at.slice(0, 10),
    }));
  } catch {
    return null;
  }
}

function markdownFiles(root, dir) {
  const out = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...markdownFiles(root, path));
    else if (entry.name.endsWith(".md")) out.push(path);
  }
  return out;
}

/** Gather every section of the report. Nothing here writes. */
export function collect({
  root = ROOT,
  today = new Date().toISOString().slice(0, 10),
  github = false,
} = {}) {
  const adrs = readdirSync(join(root, ADR_DIR))
    .filter((f) => /^\d{4}-.+\.md$/.test(f))
    .sort()
    .map((f) => {
      const adr = parseAdr(read(root, `${ADR_DIR}/${f}`), f);
      return { ...adr, ageDays: adr.date ? ageDays(adr.date, today) : null };
    });

  const debt = parseDebtRegister(read(root, DEBT_REGISTER));
  const rollout = rolloutSummary(
    JSON.parse(read(root, ROLLOUT_REGISTER)),
    today,
  );

  const vocabulary = read(root, VOCABULARY);
  const registers = parseRegisters(vocabulary).map((row) => ({
    register: row.register,
    hubCopies: row.hubCopies,
    homes: row.paths.map((path) => {
      const exists = existsSync(join(root, path));
      const changed = exists ? lastChanged(root, path) : null;
      return {
        path,
        exists,
        lastChanged: changed,
        ageDays: changed ? ageDays(changed, today) : null,
      };
    }),
  }));

  const missing = (file) =>
    extractPaths(read(root, file)).filter((p) => !existsSync(join(root, p)));
  const missingPaths = {
    [INSTRUCTIONS]: missing(INSTRUCTIONS),
    [VOCABULARY]: missing(VOCABULARY),
  };

  const checkboxes = markdownFiles(root, "docs")
    .map((file) => ({ file, unticked: countUnticked(read(root, file)) }))
    .filter((row) => row.unticked > 0)
    .sort((a, b) => b.unticked - a.unticked);

  return {
    today,
    adrs,
    debt,
    rollout,
    registers,
    missingPaths,
    checkboxes,
    pullRequests: github ? openPullRequests(root) : undefined,
  };
}

const table = (head, rows) =>
  [
    `| ${head.join(" | ")} |`,
    `|${head.map(() => "---").join("|")}|`,
    ...rows.map((r) => `| ${r.join(" | ")} |`),
  ].join("\n");

const tally = (obj) =>
  Object.entries(obj)
    .map(([k, v]) => `${k} ${v}`)
    .join(", ") || "none";

/** The report as Markdown. */
export function render(data) {
  const out = [`# Loose ends — ${data.today}`, ""];

  const pending = data.adrs.filter((a) => a.state === "proposed");
  out.push(
    `## Decisions (${pending.length} of ${data.adrs.length} ADRs still Proposed)`,
    "",
  );
  out.push(
    pending.length
      ? table(
          ["ADR", "Title", "Dated", "Age (days)"],
          pending.map((a) => [
            String(a.number).padStart(4, "0"),
            a.title,
            a.date ?? "?",
            a.ageDays ?? "?",
          ]),
        )
      : "None.",
    "",
  );

  const live = data.debt
    .filter((d) => d.state !== "resolved")
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const resolved = data.debt.length - live.length;
  out.push(
    `## Tech debt (${live.length} open or mitigated, ${resolved} resolved)`,
    "",
    table(
      ["#", "Score", "State", "Item"],
      live.map((d) => [d.id, d.score ?? "?", d.state, d.item]),
    ),
    "",
  );

  const r = data.rollout;
  out.push(
    "## Catalog rollout register",
    "",
    `- ${r.entries} entries and ${r.protected} protected products.`,
    `- Disposition: ${tally(r.byDisposition)}.`,
    `- Recorded release status: ${tally(r.byReleaseStatus)}.`,
    `- Wave: ${tally(r.byWave)}.`,
    `- ${r.batches.length} batches: ${r.batches.map((b) => `${b.id} (${b.products})`).join(", ") || "none"}.`,
    `- ${r.liveButHeld} entries are recorded as released but still read \`held\`, so the register lags Shopify.`,
    `- ${r.heldPastReview} held, unreleased entries are past their review date.`,
    "",
  );

  out.push(
    "## Registers (from docs/vocabulary.md)",
    "",
    table(
      ["Register", "Home", "Last changed", "Age (days)", "Hub copy"],
      data.registers.flatMap((row) =>
        (row.homes.length ? row.homes : [null]).map((home) => [
          row.register,
          home ? `\`${home.path}\`` : "not a repo path",
          home ? (home.exists ? (home.lastChanged ?? "?") : "MISSING") : "",
          home?.ageDays ?? "",
          row.hubCopies.map((h) => `\`${h}\``).join(", ") || "none",
        ]),
      ),
    ),
    "",
  );

  out.push("## Paths named in docs that do not exist", "");
  const missing = Object.entries(data.missingPaths).filter(
    ([, paths]) => paths.length,
  );
  out.push(
    missing.length
      ? missing
          .map(
            ([file, paths]) =>
              `- \`${file}\`: ${paths.map((p) => `\`${p}\``).join(", ")}`,
          )
          .join("\n")
      : "None.",
    "",
  );

  out.push("## Unticked checkboxes in docs", "");
  out.push(
    data.checkboxes.length
      ? table(
          ["File", "Unticked"],
          data.checkboxes.map((c) => [`\`${c.file}\``, c.unticked]),
        )
      : "None.",
    "",
  );

  if (data.pullRequests !== undefined) {
    out.push("## Open pull requests", "");
    if (data.pullRequests === null) {
      out.push("Not checked: the `gh` call failed.", "");
    } else if (!data.pullRequests.length) {
      out.push("None.", "");
    } else {
      out.push(
        table(
          ["PR", "Title", "Branch", "Opened", "Draft"],
          data.pullRequests.map((pr) => [
            `#${pr.number}`,
            pr.title,
            `\`${pr.branch}\``,
            pr.opened,
            pr.draft ? "yes" : "no",
          ]),
        ),
        "",
      );
    }
  }

  out.push(
    "Not covered: Shopify, the live site, and Ops Hub documents (read those with `list_context`).",
  );
  return out.join("\n");
}

/** Paths that `--check` fails on: missing register homes and missing doc paths. */
export function problems(data) {
  return [
    ...data.registers.flatMap((row) =>
      row.homes.filter((h) => !h.exists).map((h) => h.path),
    ),
    ...Object.values(data.missingPaths).flat(),
  ];
}

function main(argv) {
  const flags = new Set(argv);
  const data = collect({ github: flags.has("--github") });
  process.stdout.write(
    flags.has("--json")
      ? `${JSON.stringify(data, null, 2)}\n`
      : `${render(data)}\n`,
  );
  if (flags.has("--check") && problems(data).length) process.exitCode = 1;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main(process.argv.slice(2));
}
