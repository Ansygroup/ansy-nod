import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { RuntimeContext } from '../src/ports/agent.ts';
import { createAgentRuntime } from '../src/runtime/index.ts';
import { readReceipt, receiptInstruction, refusedAnswer } from '../src/runtime/subagent-receipt.ts';
import { fakeComputer, fakeWorkspace } from './runtime-fixtures.ts';

const roots = ['/fixture/workspace/.nod/runs/run-1', '/fixture/workspace'];
const block = (value: unknown) =>
  `Synthetic answer.\n\`\`\`receipt\n${JSON.stringify(value)}\n\`\`\``;
const valid = {
  status: 'done',
  files: ['/fixture/workspace/.nod/runs/run-1/notes.md', 'summary.txt'],
  commands: ['node check.mjs'],
  tests: [{ name: 'synthetic check', passed: true }],
  result: 'Synthetic part finished.',
};

test('a complete receipt backed by the commands the subagent ran is accepted', () => {
  const checked = readReceipt(block(valid), { roots, commands: ['node check.mjs'] });
  assert.equal(checked.accepted, true);
  assert.deepEqual(checked.accepted && checked.receipt, valid);
});

test('the last receipt block in the answer is the one that counts', () => {
  const text = `${block({ ...valid, status: 'nope' })}\n${block({ ...valid, commands: [], tests: [] })}`;
  assert.equal(readReceipt(text, { roots, commands: [] }).accepted, true);
});

test('receipts that cannot be verified are refused with a reason', () => {
  for (const [text, commands, reason] of [
    ['Synthetic answer without a receipt.', [], /no receipt block/],
    ['```receipt\nnot json\n```', [], /not valid JSON/],
    ['```receipt\n[1,2]\n```', [], /not a JSON object/],
    [block({ ...valid, extra: true }), ['node check.mjs'], /unknown receipt field extra/],
    [block({ ...valid, status: 'finished' }), ['node check.mjs'], /status must be/],
    [block({ ...valid, files: 'notes.md' }), ['node check.mjs'], /files must be/],
    [block({ ...valid, files: [''] }), ['node check.mjs'], /files must be/],
    [block({ ...valid, commands: [3] }), ['node check.mjs'], /commands must be/],
    [block({ ...valid, tests: [{ name: 'x' }] }), ['node check.mjs'], /tests must be/],
    [
      block({ ...valid, tests: [{ name: 'x', passed: 'yes' }] }),
      ['node check.mjs'],
      /tests must be/,
    ],
    [block({ ...valid, result: '  ' }), ['node check.mjs'], /result must be/],
    [
      block({ ...valid, files: ['/etc/passwd'] }),
      ['node check.mjs'],
      /outside the subagent folders/,
    ],
    [
      block({ ...valid, files: ['../../escape.txt'] }),
      ['node check.mjs'],
      /outside the subagent folders/,
    ],
    [block(valid), [], /command node check\.mjs was not run/],
    [block({ ...valid, commands: [] }), [], /no command ran them/],
    [
      block({ ...valid, tests: [{ name: 'synthetic check', passed: false }] }),
      ['node check.mjs'],
      /status is done but a test failed/,
    ],
  ] as const) {
    const checked = readReceipt(text, { roots, commands });
    assert.equal(checked.accepted, false, text);
    assert.match(checked.accepted ? '' : checked.reason, reason);
  }
});

test('a partial or failed part may report failing tests', () => {
  for (const status of ['partial', 'failed'])
    assert.equal(
      readReceipt(
        block({ ...valid, status, tests: [{ name: 'synthetic check', passed: false }] }),
        { roots, commands: ['node check.mjs'] },
      ).accepted,
      true,
    );
});

test('the receipt instruction names both folders and the refusal keeps the answer', () => {
  const instruction = receiptInstruction(roots[0]!, roots[1]!);
  assert.ok(instruction.includes('```receipt'));
  assert.ok(instruction.includes(roots[0]!) && instruction.includes(roots[1]!));
  const refused = refusedAnswer('no receipt block', 'Synthetic findings.');
  assert.match(refused, /^Receipt refused: no receipt block\./);
  assert.match(refused, /Synthetic findings\.$/);
});

function context(directory: string, events: Array<[string, string]>): RuntimeContext {
  return {
    threadId: 'receipt-fixture',
    sessionId: 'receipt-fixture',
    turnId: 'receipt-fixture',
    workspacePath: directory,
    prompt: 'Run one synthetic part',
    history: [],
    attachments: [],
    signal: new AbortController().signal,
    emit: async (type, summary) => {
      events.push([type, summary]);
    },
    delta: () => {},
    reply: async () => {},
    publish: async (path) => ({
      id: 'fixture',
      name: path,
      mimeType: 'text/plain',
      size: 1,
      url: '/api/artifacts/fixture',
    }),
    requestCredential: async () => ({ filled: true }),
    integration: async () => ({}),
    manage: async () => ({}),
  };
}

async function delegateOnce(answer: (childPath: string) => string) {
  const directory = await mkdtemp(join(tmpdir(), 'nod-receipt-'));
  const events: Array<[string, string]> = [];
  let delegated = '';
  let childPrompt = '';
  const runtime = createAgentRuntime({
    agent: {
      open: async (input) => ({
        resumed: false,
        abort() {},
        dispose() {},
        prompt: async (text) => {
          if (!input.ephemeral) {
            const delegate = input.tools.find((tool) => tool.name === 'delegate')!;
            const result = await delegate.execute({
              title: 'Synthetic part',
              instruction: 'Write the synthetic notes.',
            });
            delegated = result.content.find((part) => part.type === 'text')!.text;
            return;
          }
          childPrompt = text;
          const childPath = /Your working directory is (\S+)\. Write/.exec(text)![1]!;
          input.onEvent({ type: 'final', text: answer(childPath) });
        },
      }),
      dispose() {},
    },
    computer: fakeComputer(),
    workspace: fakeWorkspace(),
  });
  try {
    const result = await runtime.runTurn({
      ...context(directory, events),
      turnId: 'receipt-fixture',
    });
    assert.equal(result.status, 'succeeded');
  } finally {
    await runtime.dispose();
    await rm(directory, { recursive: true, force: true });
  }
  return { delegated, childPrompt, events };
}

test('the delegate path closes a part whose receipt checks out', async () => {
  const run = await delegateOnce((childPath) =>
    block({
      status: 'done',
      files: [`${childPath}/notes.md`],
      commands: [],
      tests: [],
      result: 'Synthetic notes written.',
    }),
  );
  assert.match(run.childPrompt, /```receipt/);
  assert.match(run.delegated, /Synthetic answer\./);
  assert.ok(!run.delegated.includes('Receipt refused'));
  assert.ok(!run.events.some(([type]) => type === 'receipt_refused'));
  assert.ok(run.events.some(([type]) => type === 'agent_complete'));
});

test('the delegate path refuses and logs a part without a receipt', async () => {
  const run = await delegateOnce(() => 'Synthetic notes, no receipt.');
  assert.match(run.delegated, /Receipt refused: no receipt block\./);
  // The delegate result sits inside the untrusted wrapper, so the refusal is not at position 0.
  assert.ok(
    run.delegated.indexOf('Receipt refused') <
      run.delegated.indexOf('Synthetic notes, no receipt.'),
  );
  assert.match(run.delegated, /Synthetic notes, no receipt\./);
  assert.deepEqual(
    run.events.filter(([type]) => type === 'receipt_refused'),
    [['receipt_refused', 'Synthetic part: no receipt block']],
  );
});

test('the delegate path refuses a receipt that claims a command the subagent never ran', async () => {
  const run = await delegateOnce((childPath) =>
    block({
      status: 'done',
      files: [`${childPath}/notes.md`],
      commands: ['pnpm test'],
      tests: [{ name: 'synthetic suite', passed: true }],
      result: 'Synthetic notes written.',
    }),
  );
  assert.match(run.delegated, /Receipt refused: command pnpm test was not run by this subagent\./);
  assert.ok(run.delegated.indexOf('Receipt refused') < run.delegated.indexOf('Synthetic answer.'));
  assert.equal(run.events.filter(([type]) => type === 'receipt_refused').length, 1);
});
