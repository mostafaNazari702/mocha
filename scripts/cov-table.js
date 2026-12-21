import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";

const dir = process.argv[2] ?? "out";
const tools = [
  ["node", "node"],
  ["nyc", "nyc"],
  ["c8", "c8 + mcr 2"],
  ["mcr", "mcr 3"],
];
const files = ["lib/runner.js", "lib/suite.js", "bin/mocha.js"];

const toKey = (file) =>
  (isAbsolute(file) ? relative(process.cwd(), file) : file).replaceAll(
    "\\",
    "/",
  );

function tests(tool) {
  const logFile = join(dir, `${tool}.log`);
  if (!existsSync(logFile)) return "-";
  const log = readFileSync(logFile, "utf8");
  const passing = log.match(/^\s+(\d+) passing/m);
  if (!passing) {
    const err = log.match(/^\w*Error\b.*$/m);
    return `crashed${err ? `: \`${err[0].slice(0, 80)}\`` : ""}`;
  }
  const failing = log.match(/^\s+(\d+) failing/m);
  return `${passing[1]} passing${failing ? `, **${failing[1]} failing**` : ""}`;
}

function coverage(tool) {
  const file = join(dir, tool, "coverage-summary.json");
  if (!existsSync(file)) return null;
  const summary = JSON.parse(readFileSync(file, "utf8"));
  const lines = new Map();
  for (const [name, entry] of Object.entries(summary)) {
    const key = toKey(name);
    if (/^(lib|bin)\//.test(key) && !key.startsWith("lib/browser/")) {
      lines.set(key, entry.lines);
    }
  }
  return lines;
}

const pct = (covered, total) =>
  `${total ? Math.round((covered / total) * 100) : 100}% (${covered}/${total})`;

const reports = tools.map(([tool]) => coverage(tool));
const row = (label, cell) =>
  `| ${label} | ${reports.map((lines, i) => (lines ? cell(lines) : i === 0 ? "" : "-")).join(" | ")} |`;

const out = [
  `### Node ${process.version}`,
  "",
  `| | ${tools.map(([, label]) => label).join(" | ")} |`,
  `|--|${tools.map(() => "--").join("|")}|`,
  `| tests | ${tools.map(([tool]) => tests(tool)).join(" | ")} |`,
];
for (const file of files) {
  out.push(
    row(file, (lines) => {
      const entry = lines.get(file);
      return entry ? pct(entry.covered, entry.total) : "-";
    }),
  );
}
out.push(
  row(
    "files at 0%",
    (lines) =>
      [...lines.values()].filter((l) => l.total > 0 && l.covered === 0).length,
  ),
  row("all lines", (lines) => {
    let covered = 0;
    let total = 0;
    for (const entry of lines.values()) {
      covered += entry.covered;
      total += entry.total;
    }
    return pct(covered, total);
  }),
  "",
  "Unit tests, lines in lib/ and bin/.",
);

console.log(out.join("\n"));
