#!/usr/bin/env node
// Summarize a web page: fetch, strip markup, extract title and key sentences. Offline-capable via --fixture.
// Usage: summarize-url.mjs URL [--sentences N] [--fixture FILE] [--json]
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
let url = null, count = 3, fixture = null, json = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--sentences") count = Number(args[++i]);
  else if (args[i] === "--fixture") fixture = args[++i];
  else if (args[i] === "--json") json = true;
  else url = args[i];
}
if (!url && !fixture) { console.error("usage: summarize-url.mjs URL [--sentences N]"); process.exit(1); }

let html;
if (fixture) {
  html = readFileSync(fixture, "utf8");
} else {
  const res = await fetch(url, { headers: { "user-agent": "nod-summarizer/1.0" } });
  if (!res.ok) { console.error(`fetch failed: HTTP ${res.status}`); process.exit(1); }
  html = await res.text();
}
const title = (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? "").trim();
const text = html
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&quot;/g, "'")
  .replace(/\s+/g, " ")
  .trim();
const sentences = text.match(/[^.!?؟]{20,}[.!?؟]/g)?.slice(0, count) ?? [text.slice(0, 300)];
if (json) { console.log(JSON.stringify({ url, title, summary: sentences }, null, 2)); process.exit(0); }
if (title) console.log(title);
console.log("");
for (const s of sentences) console.log(`- ${s.trim()}`);
