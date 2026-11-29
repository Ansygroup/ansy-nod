#!/usr/bin/env node
// Check a prompt file against the prompt-engineering playbook structure
// (role, task, constraints, format, example). Idea adapted from the
// MIT-licensed Prompt-Engineering-Guide (https://github.com/dair-ai/Prompt-Engineering-Guide,
// 80k+ stars); the checks are a small dependency-free implementation.
// Usage:
//   Check: prompt-check.mjs check --file prompt.md [--json]
//   Rules: prompt-check.mjs rules [--json]
import { readFileSync } from "node:fs";

const argv = process.argv.slice(2);
const opts = {};
const args = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith("--")) opts[argv[i]] = argv[++i];
  else args.push(argv[i]);
}
const cmd = args[0];

const RULES = [
  { id: "role", ar: "فيه دور محدد", test: (t) => /### الدور ###|أنت (محلل|محرر|كاتب|مترجم|خبير|مساعد)/.test(t) },
  { id: "task", ar: "فيه مهمة بفعل واضح", test: (t) => /### المهمة ###|^(اكتب|لخّص|ترجم|صنّف|راجع|استخرج)/m.test(t) },
  { id: "constraints", ar: "فيه قيود (طول، نبرة، لغة)", test: (t) => /### القيود ###|الطول:|النبرة:/.test(t) },
  { id: "format", ar: "فيه شكل مخرجات محدد", test: (t) => /### الشكل ###|JSON|قائمة|جدول|عناوين/.test(t) },
  { id: "example", ar: "فيه مثال على المطلوب", test: (t) => /### مثال ###|مثال:/.test(t) },
  { id: "no-vague", ar: "بدون عبارات مبهمة", test: (t) => !/بشكل جيد|بطريقة مناسبة|إلخ\./.test(t) },
];

if (cmd === "rules") {
  const list = RULES.map(({ id, ar }) => ({ id, ar }));
  if (argv.includes("--json")) { console.log(JSON.stringify(list, null, 2)); process.exit(0); }
  for (const r of list) console.log(`- ${r.ar}`);
} else if (cmd === "check") {
  const file = opts["--file"];
  if (!file) { console.error('usage: check --file prompt.md [--json]'); process.exit(1); }
  const text = readFileSync(file, "utf8");
  const results = RULES.map((r) => ({ id: r.id, ar: r.ar, pass: r.test(text) }));
  const failed = results.filter((r) => !r.pass);
  if (argv.includes("--json")) { console.log(JSON.stringify({ ok: failed.length === 0, results }, null, 2)); process.exit(0); }
  if (failed.length === 0) { console.log("البرومبت عدّى كل القواعد ✓"); process.exit(0); }
  console.log("ينقصه:");
  for (const f of failed) console.log(`- ${f.ar}`);
  process.exit(1);
} else {
  console.error("commands: check | rules");
  process.exit(1);
}
