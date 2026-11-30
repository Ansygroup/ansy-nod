#!/usr/bin/env node
// Explain a cron expression in Arabic and list the next run times, fully offline.
// Idea adapted from kelektiv/node-cron (MIT, https://github.com/kelektiv/node-cron,
// 9k stars): cron schedule parsing. This is a small dependency-free implementation.
// Usage:
//   Run: cron-explain.mjs "*/15 9-17 * * 1-5" [--next N] [--json]
const argv = process.argv.slice(2);
const expr = argv.find((a) => !a.startsWith("--"));
const getOpt = (name, dflt) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : dflt;
};
if (!expr) {
  console.error('Usage: cron-explain.mjs "MIN HOUR DOM MON DOW" [--next N] [--json]');
  process.exit(1);
}

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const DOW = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const MON_AR = ["", "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const DOW_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

// Expand one cron field into a sorted set of numbers.
function parseField(field, min, max, names) {
  const out = new Set();
  for (const part of field.toLowerCase().split(",")) {
    const m = part.match(/^(.+?)(?:\/(\d+))?$/);
    if (!m) throw new Error(`Bad field: ${part}`);
    let [, range, step] = m;
    step = step ? Number(step) : 1;
    let lo, hi;
    if (range === "*") [lo, hi] = [min, max];
    else if (range.includes("-")) {
      const [a, b] = range.split("-");
      lo = names?.[a] ?? Number(a);
      hi = names?.[b] ?? Number(b);
    } else {
      lo = hi = names?.[range] ?? Number(range);
    }
    if (lo === 7 && max === 7) lo = 0;
    if (hi === 7 && max === 7) hi = 0;
    if (Number.isNaN(lo) || Number.isNaN(hi)) throw new Error(`Bad value: ${part}`);
    if (lo <= hi) for (let v = lo; v <= hi; v += step) out.add(v === 7 && max === 7 ? 0 : v);
    else for (let v = lo; v <= max + 1; v += step) out.add(v % (max + 1));
  }
  return [...out].sort((a, b) => a - b);
}

const [fMin, fHour, fDom, fMon, fDow] = expr.trim().split(/\s+/);
if (fDow === undefined) {
  console.error("Cron expression needs 5 fields: MIN HOUR DOM MON DOW");
  process.exit(1);
}
const mins = parseField(fMin, 0, 59);
const hours = parseField(fHour, 0, 23);
const doms = parseField(fDom, 1, 31);
const mons = parseField(fMon, 1, 12, MON);
const dows = parseField(fDow, 0, 7, DOW);

const AR_NUM = (n) => String(n);
function descMinute() {
  if (fMin === "*") return "كل دقيقة";
  if (fMin.startsWith("*/")) return `كل ${AR_NUM(fMin.slice(2))} دقيقة`;
  if (fMin.includes(",")) return `في الدقائق ${mins.join("، ")}`;
  if (fMin.includes("-")) return `كل دقيقة من ${mins[0]} إلى ${mins[mins.length - 1]}`;
  return `في الدقيقة ${mins[0]}`;
}
function descHour() {
  if (fHour === "*") return "من كل ساعة";
  if (fHour.startsWith("*/")) return `كل ${AR_NUM(fHour.slice(2))} ساعة`;
  if (fHour.includes(",")) return `في الساعات ${hours.join("، ")}`;
  if (fHour.includes("-")) return `كل ساعة من ${hours[0]} إلى ${hours[hours.length - 1]}`;
  return `في الساعة ${hours[0]}`;
}
function descDom() {
  if (fDom === "*") return null;
  return `يوم ${doms.join(" و")} من الشهر`;
}
function descMon() {
  if (fMon === "*") return null;
  return `في ${mons.map((m) => MON_AR[m]).join(" و")}`;
}
function descDow() {
  if (fDow === "*") return null;
  return `أيام ${dows.map((d) => DOW_AR[d]).join(" و")}`;
}
const parts = [descMinute(), descHour(), descDom(), descMon(), descDow()].filter(Boolean);
const human = `يعمل ${parts.join("، ")}`;

// Find the next run times by stepping minute by minute (fast enough for years).
function nextRuns(n) {
  const runs = [];
  const t = new Date();
  t.setSeconds(0, 0);
  t.setMinutes(t.getMinutes() + 1);
  const limit = new Date(t);
  limit.setFullYear(limit.getFullYear() + 2);
  while (runs.length < n && t < limit) {
    if (
      mins.includes(t.getMinutes()) &&
      hours.includes(t.getHours()) &&
      mons.includes(t.getMonth() + 1) &&
      ((fDom === "*" || doms.includes(t.getDate())) && (fDow === "*" || dows.includes(t.getDay())))
    )
      runs.push(new Date(t));
    t.setMinutes(t.getMinutes() + 1);
  }
  return runs;
}

if (argv.includes("--json")) {
  const n = Number(getOpt("--next", "0"));
  console.log(JSON.stringify({ expression: expr, human, fields: { mins, hours, doms, mons, dows }, next: n ? nextRuns(n).map((d) => d.toISOString()) : [] }, null, 2));
  process.exit(0);
}
const out = [`## شرح الجدولة`, `- التعبير: ${expr}`, `- المعنى: ${human}`];
const n = Number(getOpt("--next", "0"));
if (n > 0) {
  out.push("", "## المواعيد القادمة");
  for (const d of nextRuns(n)) out.push(`- ${d.toISOString().replace("T", " ").slice(0, 16)} (${DOW_AR[d.getDay()]})`);
}
console.log(out.join("\n"));
