#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const textWindow = 5;
const shapeWindow = 8;
const defaultWinnow = 12;
const hashChars = 12;
const minText = 12;
const minShapeTokens = 4;
const minShapeChars = 140;
const maxLine = 400;
const maxFileBytes = 300_000;
const sourceTypes = new Set([
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.sh',
  '.md',
  '.mdx',
]);
const skippedDirectories = new Set(['node_modules', '.git', 'dist', 'build', 'vendor', 'locales']);
const proseTypes = new Set(['.md', '.mdx']);
const importLine = /^(import|export\s+\*|export\s+\{[^}]*\}\s+from|from\s+\S+\s+import|const\s+\S+\s*=\s*require\()/;
const keywords = new Set(
  (
    'abstract as async await break case catch class const continue def default del delete do elif ' +
    'else enum except export extends false finally for from function global if import in instanceof ' +
    'interface is lambda let new none nonlocal not null or and pass private protected public raise ' +
    'readonly return self static super switch this throw true try type typeof undefined var void ' +
    'while with yield'
  ).split(' '),
);

export function textLine(line) {
  const text = line.trim().replace(/\s+/g, ' ');
  if (text.length < minText || text.length > maxLine) return '';
  if (!/[\p{L}\p{N}]/u.test(text)) return '';
  return text;
}

export function shapeLine(line) {
  const text = line.trim();
  if (!text || text.length > maxLine || importLine.test(text)) return '';
  const tokens =
    text
      .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, ' S ')
      .match(/[\p{L}_$][\p{L}\p{N}_$]*|\d[\d_.]*|\S/gu) ?? [];
  const shape = tokens.map((token) => {
    if (token === 'S') return 'S';
    if (/^\d/.test(token)) return 'N';
    if (/^[\p{L}_$]/u.test(token)) return keywords.has(token.toLowerCase()) ? token : 'I';
    return token;
  });
  return shape.length >= minShapeTokens ? shape.join(' ') : '';
}

const digest = (value) => createHash('sha1').update(value).digest('hex').slice(0, hashChars);

function windows(lines, size, minChars = 0, minDistinct = 1) {
  const result = [];
  for (let index = 0; index + size <= lines.length; index++) {
    const slice = lines.slice(index, index + size);
    const joined = slice.join('\n');
    if (joined.length >= minChars && new Set(slice).size >= minDistinct) result.push(digest(joined));
  }
  return result;
}

export function fingerprints(content, path = '') {
  const lines = content.split(/\r?\n/);
  const prose = proseTypes.has(extname(path).toLowerCase());
  return {
    text: windows(lines.map(textLine).filter(Boolean), textWindow),
    shape: prose
      ? []
      : windows(lines.map(shapeLine).filter(Boolean), shapeWindow, minShapeChars, 4),
  };
}

function winnowed(hashes, winnow) {
  const kept = new Set();
  if (hashes.length <= winnow) {
    if (hashes.length) kept.add(hashes.reduce((low, hash) => (hash < low ? hash : low)));
    return kept;
  }
  for (let index = 0; index + winnow <= hashes.length; index++) {
    let low = hashes[index];
    for (let step = 1; step < winnow; step++)
      if (hashes[index + step] < low) low = hashes[index + step];
    kept.add(low);
  }
  return kept;
}

function sourceFiles(root, excluded = []) {
  const found = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        const path = join(directory, entry.name);
        const inside = relative(root, path);
        if (!skippedDirectories.has(entry.name) && !excluded.includes(inside)) walk(path);
      } else if (entry.isFile() && sourceTypes.has(extname(entry.name).toLowerCase())) {
        const path = join(directory, entry.name);
        if (statSync(path).size <= maxFileBytes) found.push(path);
      }
    }
  };
  walk(root);
  return found.toSorted();
}

export function buildSet(
  root,
  { common = { text: new Set(), shape: new Set() }, winnow = defaultWinnow, excluded = [] } = {},
) {
  const text = new Set();
  const shape = new Set();
  for (const path of sourceFiles(root, excluded)) {
    const prints = fingerprints(readFileSync(path, 'utf8'), path);
    for (const hash of winnowed(prints.text, winnow)) if (!common.text.has(hash)) text.add(hash);
    for (const hash of winnowed(prints.shape, winnow)) if (!common.shape.has(hash)) shape.add(hash);
  }
  return { text: [...text].toSorted().join(''), shape: [...shape].toSorted().join('') };
}

export function commonSet(root) {
  const text = new Set();
  const shape = new Set();
  for (const path of sourceFiles(root)) {
    const prints = fingerprints(readFileSync(path, 'utf8'), path);
    for (const hash of prints.text) text.add(hash);
    for (const hash of prints.shape) shape.add(hash);
  }
  return { text, shape };
}

const split = (packed) => {
  const result = new Set();
  for (let index = 0; index < packed.length; index += hashChars)
    result.add(packed.slice(index, index + hashChars));
  return result;
};

export function readPrints(path) {
  const prints = { text: new Set(), shape: new Set() };
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const [kind, packed = ''] = line.split(' ');
    if (kind === 'text' || kind === 'shape') prints[kind] = split(packed);
  }
  return prints;
}

export function loadSources(path) {
  const data = JSON.parse(readFileSync(path, 'utf8'));
  return {
    allow: new Set(data.allow ?? []),
    sources: data.sources
      .filter((source) => source.fingerprints)
      .map((source) => ({
        ...source,
        ...readPrints(resolve(dirname(path), source.fingerprints)),
      })),
  };
}

export function checkContent(content, sources, path = '') {
  const prints = fingerprints(content, path);
  const matches = [];
  for (const source of sources) {
    const text = prints.text.filter((hash) => source.text.has(hash)).length;
    const shape = prints.shape.filter((hash) => source.shape.has(hash)).length;
    if (text || shape) matches.push({ source: source.name, license: source.license, text, shape });
  }
  return matches;
}

function changedFiles(base) {
  return execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', `${base}...HEAD`], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean);
}

function option(argv, name) {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
}

const valued = new Set([
  '--base',
  '--sources',
  '--common',
  '--name',
  '--license',
  '--url',
  '--winnow',
  '--exclude',
]);

function positional(argv) {
  const result = [];
  for (let index = 0; index < argv.length; index++) {
    if (valued.has(argv[index])) index++;
    else if (!argv[index].startsWith('--')) result.push(argv[index]);
  }
  return result;
}

function runCheck(argv) {
  const sourcesPath = resolve(option(argv, '--sources') ?? join(here, 'provenance-sources.json'));
  const base = option(argv, '--base');
  const files = [...positional(argv), ...(base ? changedFiles(base) : [])].filter((file) =>
    sourceTypes.has(extname(file).toLowerCase()),
  );
  const { allow, sources } = loadSources(sourcesPath);
  const findings = [];
  let checked = 0;
  for (const file of files) {
    if (allow.has(file)) continue;
    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    checked++;
    for (const match of checkContent(content, sources, file)) findings.push({ file, ...match });
  }
  const report = { ok: findings.length === 0, checked, sources: sources.length, findings };
  if (argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else if (report.ok)
    console.log(`provenance-check: OK, ${checked} file(s), no match in ${sources.length} source(s)`);
  else
    for (const finding of findings)
      console.log(
        `provenance-check: MATCH ${finding.file} ~ ${finding.source} (${finding.license}): ${finding.text} text window(s), ${finding.shape} structure window(s)`,
      );
  return report.ok ? 0 : 1;
}

function runBuild(argv) {
  const [root, output] = positional(argv);
  const name = option(argv, '--name');
  if (!root || !output || !name) {
    console.error(
      'usage: build <source-dir> <sources.json> --name <owner/repo> --license <spdx> --url <url> [--common <own-dir>] [--winnow <n>] [--exclude <dir,dir>]',
    );
    return 2;
  }
  const commonRoot = option(argv, '--common');
  const winnow = Number(option(argv, '--winnow') ?? defaultWinnow);
  const excluded = (option(argv, '--exclude') ?? '').split(',').filter(Boolean);
  const set = buildSet(resolve(root), {
    ...(commonRoot ? { common: commonSet(resolve(commonRoot)) } : {}),
    winnow,
    excluded,
  });
  let data = { allow: [], sources: [] };
  try {
    data = JSON.parse(readFileSync(output, 'utf8'));
  } catch {}
  const file = `provenance-fingerprints/${name.replace(/[^\w.-]+/g, '_')}.txt`;
  mkdirSync(resolve(dirname(output), 'provenance-fingerprints'), { recursive: true });
  writeFileSync(
    resolve(dirname(output), file),
    `text ${set.text}\nshape ${set.shape}\n`,
  );
  const entry = {
    ...data.sources.find((source) => source.name === name),
    name,
    url: option(argv, '--url') ?? '',
    license: option(argv, '--license') ?? 'unknown',
    winnow,
    excluded,
    fingerprints: file,
  };
  const sources = [...data.sources.filter((source) => source.name !== name), entry].toSorted(
    (left, right) => left.name.localeCompare(right.name),
  );
  writeFileSync(output, `${JSON.stringify({ ...data, sources }, null, 2)}\n`);
  console.log(
    `provenance-check: built ${name}: ${set.text.length / hashChars} text, ${set.shape.length / hashChars} structure`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...rest] = process.argv.slice(2);
  if (command === 'check') process.exitCode = runCheck(rest);
  else if (command === 'build') process.exitCode = runBuild(rest);
  else {
    console.error('commands: check [files...] [--base <ref>] [--sources <json>] [--json] | build');
    process.exitCode = 2;
  }
}
