#!/usr/bin/env node
// One-command perf report for Nod: dependency weight, lazy-load violations,
// and a node baseline startup median. Usage: perf-report.mjs [--runs N]
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const runs = process.argv.includes("--runs") ? Number(process.argv[process.argv.indexOf("--runs") + 1]) : 3;

const run = (args) => {
  const r = spawnSync(process.execPath, args, { encoding: "utf8" });
  return { code: r.status, out: (r.stdout + r.stderr).trim() };
};

console.log("== dep-audit");
const dep = run([join(root, "scripts/dep-audit.mjs"), "--root", root]);
console.log(dep.out);

console.log("== lazy-load");
const lazy = run([join(root, "scripts/lazy-load-check.mjs"), "--root", root]);
console.log(lazy.out);

console.log("== startup baseline (node)");
const bench = run([join(root, "scripts/bench-startup.mjs"), "--runs", String(runs), "--", process.execPath, "-e", "0"]);
console.log(bench.out);

const failed = dep.code || lazy.code || bench.code;
console.log(failed ? "perf-report: FAIL" : "perf-report: OK");
process.exit(failed ? 1 : 0);
