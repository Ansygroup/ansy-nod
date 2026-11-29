#!/usr/bin/env node
// Lead Opportunity Score (0-100) for prospect businesses, with classification.
// Scoring model from the owner's NEXORA spec; outreach idea inspired by
// Sellbird (AGPL-3.0, ideas only — no code copied). Dependency-free.
// Usage:
//   Score: lead-score.mjs score --outdated 1 --mobile 0.5 --seo 1 --services 1 --conversion 0.8 --contact 1 [--json]
//   Each factor is 0..1; weights: outdated 20, mobile 15, seo 20, services 15, conversion 20, contact 10.
const argv = process.argv.slice(2);
const opts = {};
const args = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith("--")) opts[argv[i]] = argv[++i];
  else args.push(argv[i]);
}

const WEIGHTS = [
  ["outdated", 20, "موقع قديم أو تصميم ضعيف"],
  ["mobile", 15, "تجربة هاتف سيئة"],
  ["seo", 20, "ضعف SEO والظهور المحلي"],
  ["services", 15, "خدمات مربحة ومناسبة للبيع"],
  ["conversion", 20, "غياب الموقع أو ضعف التحويل"],
  ["contact", 10, "بيانات تواصل متاحة"],
];
const classify = (s) => s >= 80 ? "فرصة عالية" : s >= 60 ? "فرصة متوسطة" : s >= 40 ? "يحتاج رعاية" : "أولوية منخفضة";

if (args[0] !== "score") { console.error("usage: score --outdated 0..1 --mobile 0..1 --seo 0..1 --services 0..1 --conversion 0..1 --contact 0..1 [--json]"); process.exit(1); }
const breakdown = WEIGHTS.map(([key, weight, ar]) => {
  const v = Math.max(0, Math.min(1, Number(opts[`--${key}`]) || 0));
  return { factor: key, ar, weight, value: v, points: Math.round(v * weight) };
});
const total = breakdown.reduce((n, b) => n + b.points, 0);
const result = { score: total, class: classify(total), breakdown };
if (argv.includes("--json")) { console.log(JSON.stringify(result, null, 2)); process.exit(0); }
console.log(`النتيجة: ${total}/100 — ${result.class}`);
for (const b of breakdown) console.log(`- ${b.ar}: ${b.points}/${b.weight}`);
console.log("ملاحظة: ضعف الموقع لا يعني استعدادًا للشراء — النتيجة للترتيب فقط.");
