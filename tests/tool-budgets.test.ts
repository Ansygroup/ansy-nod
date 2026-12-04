import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  defaultToolBudgets,
  judgeToolBudget,
  toolBudgetClass,
  toolBudgetClasses,
  toolBudgetConfig,
} from '../src/server/tool-budgets.ts';

test('the default limits are 30 s for reads, 120 s for writes and network, 180 s for heavy tools', () => {
  assert.deepEqual(defaultToolBudgets, { read: 30_000, write: 120_000, heavy: 180_000, tools: {} });
  assert.deepEqual(toolBudgetConfig({}), defaultToolBudgets);
});

test('every tool the runtime defines has an explicit budget class', async () => {
  const source = await readFile(new URL('../src/runtime/tools.ts', import.meta.url), 'utf8');
  const names = [...source.matchAll(/defineTool\(\s*'([a-z_]+)'/g)].map((match) => match[1]!);
  assert.ok(names.length >= 20, `found ${names.length} tools`);
  assert.deepEqual(
    names.filter((name) => !(name in toolBudgetClasses)),
    [],
  );
});

test('a tool within its limit passes and one over it fails with the overrun', () => {
  assert.deepEqual(judgeToolBudget('memory', 29_999), {
    tool: 'memory',
    budgetClass: 'read',
    durationMs: 29_999,
    limitMs: 30_000,
    pass: true,
    overByMs: 0,
  });
  assert.equal(judgeToolBudget('memory', 30_000).pass, true);
  assert.deepEqual(judgeToolBudget('memory', 31_250.4), {
    tool: 'memory',
    budgetClass: 'read',
    durationMs: 31_250.4,
    limitMs: 30_000,
    pass: false,
    overByMs: 1250,
  });
  assert.equal(judgeToolBudget('browser', 119_000).pass, true);
  assert.equal(judgeToolBudget('browser', 121_000).pass, false);
  assert.equal(judgeToolBudget('bash', 179_000).pass, true);
  assert.equal(judgeToolBudget('delegate', 181_000).overByMs, 1000);
});

test('tools that wait for the owner are timed but not judged', () => {
  for (const tool of ['ask_user', 'pay', 'sign_in']) {
    const result = judgeToolBudget(tool, 3_600_000);
    assert.equal(result.budgetClass, 'waits');
    assert.equal(result.limitMs, null);
    assert.equal(result.pass, null);
    assert.equal(result.overByMs, 0);
  }
});

test('an unknown tool, such as a connected app action, counts as write or network', () => {
  assert.equal(toolBudgetClass('synthetic_mcp_tool'), 'write');
  assert.equal(judgeToolBudget('synthetic_mcp_tool', 60_000).limitMs, 120_000);
});

test('limits come from configuration in seconds and bad values fall back to the defaults', () => {
  const config = toolBudgetConfig({
    NOD_TOOL_BUDGET_READ_S: '5',
    NOD_TOOL_BUDGET_WRITE_S: '0',
    NOD_TOOL_BUDGET_HEAVY_S: 'soon',
    NOD_TOOL_BUDGET_TOOLS: 'bash=600, browser=2.5, Bad-Name=4, memory=-1, ask_user=10',
  });
  assert.deepEqual(config, {
    read: 5000,
    write: 120_000,
    heavy: 180_000,
    tools: { bash: 600_000, browser: 2500, ask_user: 10_000 },
  });
  assert.equal(judgeToolBudget('memory', 6000, config).pass, false);
  assert.equal(judgeToolBudget('bash', 500_000, config).pass, true);
  assert.equal(judgeToolBudget('browser', 3000, config).overByMs, 500);
  assert.equal(judgeToolBudget('ask_user', 11_000, config).pass, false);
});
