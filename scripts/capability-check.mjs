#!/usr/bin/env node
// Every capability needs a spec, a test and a measured number.
// Fails when docs/capabilities/<name>.md has no tests/<name>.test.ts, when the spec is missing one
// Of its five headings, or when the Measurement section carries no number.
import { readdirSync, readFileSync } from 'node:fs';

const HEADINGS = ['## Inputs', '## Outputs', '## Rules', '## Rejections', '## Measurement'];
const dir = new URL('../docs/capabilities/', import.meta.url);
const tests = new URL('../tests/', import.meta.url);

const specs = readdirSync(dir)
  .filter((name) => name.endsWith('.md') && name !== 'README.md')
  .sort();
const testFiles = new Set(readdirSync(tests));
const problems = [];

for (const spec of specs) {
  const name = spec.replace(/\.md$/, '');
  const body = readFileSync(new URL(spec, dir), 'utf8');
  for (const heading of HEADINGS)
    if (!body.includes(heading)) problems.push(`${spec}: missing "${heading}"`);
  const measurement = body.split('## Measurement')[1] ?? '';
  if (!/\d/.test(measurement)) problems.push(`${spec}: Measurement carries no number`);
  const matches = [...testFiles].filter(
    (file) => file.startsWith(`${name}`) && file.endsWith('.test.ts'),
  );
  if (!matches.length) problems.push(`${spec}: no tests/${name}*.test.ts`);
}

if (problems.length) {
  console.error(`capability-check: ${problems.length} problem(s)`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log(`capability-check: ${specs.length} capabilities have a spec, a test and a measurement`);
