import assert from 'node:assert/strict';
import test from 'node:test';
import { createTaskBudget, taskBudgetLimits } from '../src/runtime/task-budget.ts';

test('a task budget defaults to 200 tool calls and 60 minutes', () => {
  assert.deepEqual(taskBudgetLimits({}), { toolCalls: 200, minutes: 60 });
});

test('task budget limits come from the environment', () => {
  assert.deepEqual(taskBudgetLimits({ NOD_TASK_MAX_TOOL_CALLS: '5', NOD_TASK_MAX_MINUTES: '2' }), {
    toolCalls: 5,
    minutes: 2,
  });
});

test('a bad task budget limit is refused', () => {
  for (const env of [
    { NOD_TASK_MAX_TOOL_CALLS: '0' },
    { NOD_TASK_MAX_TOOL_CALLS: '2.5' },
    { NOD_TASK_MAX_TOOL_CALLS: 'many' },
    { NOD_TASK_MAX_TOOL_CALLS: '10001' },
    { NOD_TASK_MAX_MINUTES: '-1' },
    { NOD_TASK_MAX_MINUTES: '1441' },
  ])
    assert.throws(() => taskBudgetLimits(env), /must be a whole number/);
});

test('the budget stops the task at its tool call limit', () => {
  const clock = 0;
  const budget = createTaskBudget({ toolCalls: 2, minutes: 60 }, () => clock);
  assert.equal(budget.exceeded(), undefined);
  budget.spend();
  assert.equal(budget.exceeded(), undefined);
  budget.spend();
  assert.match(budget.exceeded() ?? '', /used its 2 tool calls/);
});

test('the budget stops a task that runs past its minutes', () => {
  let clock = 0;
  const budget = createTaskBudget({ toolCalls: 100, minutes: 5 }, () => clock);
  clock = 5 * 60_000 - 1;
  assert.equal(budget.exceeded(), undefined);
  clock = 5 * 60_000;
  assert.match(budget.exceeded() ?? '', /run for 5 minutes/);
});
