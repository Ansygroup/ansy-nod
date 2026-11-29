#!/usr/bin/env node
// Scaffold and check spec-driven-development folders: spec, plan, tasks.
// Idea adapted from github/spec-kit (MIT, https://github.com/github/spec-kit,
// 153k+ stars); the templates here are small dependency-free originals.
// Usage:
//   New:   spec-init.mjs new "feature-name" [--dir specs]
//   Check: spec-init.mjs check --dir specs/feature-name [--json]
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const argv = process.argv.slice(2);
const opts = {};
const args = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith("--")) opts[argv[i]] = argv[++i];
  else args.push(argv[i]);
}
const cmd = args[0];

const TEMPLATES = {
  "spec.md": (name) => `# المواصفة: ${name}\n\n## الهدف\n[جملة واحدة: ماذا تفعل الميزة ولمن]\n\n## القصة\n[المستخدم يفعل ماذا ويحصل على ماذا]\n\n## معايير القبول\n- [ ] المعيار الأول\n- [ ] المعيار الثاني\n\n## خارج النطاق\n[ما لا تفعله الميزة]\n`,
  "plan.md": () => `# الخطة\n\n## الخطوات\n1. [خطوة]\n2. [خطوة]\n\n## الملفات المتأثرة\n- \n\n## المخاطر\n- \n`,
  "tasks.md": () => `# المهام\n\n- [ ] مهمة 1\n- [ ] مهمة 2\n- [ ] تيست\n`,
};

if (cmd === "new") {
  const name = args[1];
  if (!name) { console.error('usage: new "feature-name" [--dir specs]'); process.exit(1); }
  const dir = join(opts["--dir"] || "specs", name);
  mkdirSync(dir, { recursive: true });
  for (const [file, tpl] of Object.entries(TEMPLATES)) writeFileSync(join(dir, file), tpl(name));
  console.log(`اتعملت المواصفة في ${dir}: spec.md، plan.md، tasks.md`);
} else if (cmd === "check") {
  const dir = opts["--dir"];
  if (!dir || !existsSync(dir)) { console.error('usage: check --dir specs/feature-name'); process.exit(1); }
  const results = [];
  for (const file of Object.keys(TEMPLATES)) results.push({ id: `has-${file}`, ar: `فيه ${file}`, pass: existsSync(join(dir, file)) });
  if (existsSync(join(dir, "tasks.md"))) {
    const tasks = readFileSync(join(dir, "tasks.md"), "utf8");
    results.push({ id: "tasks-checkboxes", ar: "المهام على شكل checkboxes", pass: /- \[ \]/.test(tasks) });
  }
  if (existsSync(join(dir, "spec.md"))) {
    const spec = readFileSync(join(dir, "spec.md"), "utf8");
    results.push({ id: "spec-goal", ar: "المواصفة فيها هدف", pass: /## الهدف\n\[?[^\]\n]{5,}/.test(spec) });
  }
  const failed = results.filter((r) => !r.pass);
  if (argv.includes("--json")) { console.log(JSON.stringify({ ok: failed.length === 0, results }, null, 2)); process.exit(0); }
  if (failed.length === 0) { console.log("المواصفة عدّت كل الفحوص ✓"); process.exit(0); }
  console.log("ينقصها:");
  for (const f of failed) console.log(`- ${f.ar}`);
  process.exit(1);
} else {
  console.error("commands: new | check");
  process.exit(1);
}
