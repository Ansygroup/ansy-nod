import assert from 'node:assert/strict';
import test from 'node:test';
import { connectedCliArgv } from '../src/server/cli-argv-policy.ts';

const run = (argv: string[], command = 'api-anything') => connectedCliArgv(command, argv);

test('api-anything calls are forced to plain HTTP', () => {
  assert.deepEqual(run(['call', 'hacker-news', 'search', 'query=sqlite', '--fields', 'title']), {
    allowed: true,
    argv: ['call', 'hacker-news', 'search', 'query=sqlite', '--fields', 'title', '--max-tier', '1'],
  });
  assert.deepEqual(run(['call', 'wikipedia', 'summary', 'title=Rosetta', '--max-tier', '1']), {
    allowed: true,
    argv: ['call', 'wikipedia', 'summary', 'title=Rosetta', '--max-tier', '1'],
  });
  for (const tier of ['2', '3'])
    assert.equal(run(['call', 'wikipedia', 'summary', '--max-tier', tier]).allowed, false);
  assert.equal(run(['call', 'wikipedia', 'summary', '--max-tier=3']).allowed, false);
});

test('api-anything writes, sign-in and catalog commands are refused', () => {
  for (const argv of [
    ['call', 'wikipedia', 'edit', '--allow-writes'],
    ['call', 'wikipedia', 'summary', '--force'],
    ['call', 'wikipedia', 'summary', '--again'],
    ['call', 'wikipedia', 'summary', '--json', '-'],
    ['call', 'wikipedia', 'summary', '--max-tier'],
    ['call', 'wikipedia', 'summary', '-x'],
    ['call', 'https://example.com', 'summary'],
    ['call', 'Wikipedia', 'summary'],
    ['call', 'wikipedia'],
    ['sites', '--json'],
    ['ops', 'wikipedia', 'summary', '--write'],
    ['login', 'wikipedia'],
    ['logout', 'wikipedia'],
    ['learn', 'https://example.com/{q}'],
    ['setup', '--yes'],
    ['search', 'weather'],
    ['pull', 'wikipedia'],
    ['publish', 'wikipedia', '--yes'],
    ['heal', 'wikipedia', 'summary'],
    ['verify'],
    ['mcp'],
    ['serve'],
    ['batch'],
    ['add', 'wikipedia', 'x', '--write'],
    ['capture', 'https://example.com'],
  ]) {
    const decision = run(argv);
    assert.equal(decision.allowed, false, argv.join(' '));
    if (!decision.allowed) assert.match(decision.reason, /Nothing was run\.$/);
  }
  assert.equal(run(['login', 'amazon'], 'API-Anything').allowed, false);
});

test('api-anything high-risk sites are blocked before anything runs', () => {
  for (const site of [
    'amazon',
    'linkedin',
    'instagram',
    'x',
    'google-flights',
    'google-maps',
    'youtube',
  ]) {
    const decision = run(['call', site, 'search', 'query=anything']);
    assert.equal(decision.allowed, false, site);
    if (!decision.allowed) assert.match(decision.reason, /blocked in Mute/);
  }
});

test('api-anything local reads stay available', () => {
  for (const argv of [['sites'], ['ops', 'ecb'], ['ops', 'ecb', 'rates', '--schema']])
    assert.deepEqual(run(argv), { allowed: true, argv });
});

test('other CLI apps keep their arguments', () => {
  const argv = ['account', 'view', '--json'];
  assert.deepEqual(run(argv, 'providercli'), { allowed: true, argv });
});
