import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { createAgentSession } from '@earendil-works/pi-coding-agent';
import type {
  Agent,
  AgentEvent,
  AgentSessionOptions,
  AgentTool,
  RuntimeContext,
} from '../src/ports/agent.ts';
import { createPiAgent } from '../src/providers/pi/index.ts';
import { createAgentRuntime } from '../src/runtime/index.ts';
import { alwaysTaskTools } from '../src/runtime/tools.ts';
import { fakeComputer, fakeExecution, fakeWorkspace } from './runtime-fixtures.ts';
import type { ProjectMemoryEntry } from '../src/server/project-memory.ts';
import {
  cancelledFallback,
  projectOfKey,
  recordHandoff,
  recordTaskHandoff,
  taskHandoff,
} from '../src/server/task-handoff.ts';

async function runtimeFixture(
  run: (options: AgentSessionOptions, emit: (event: AgentEvent) => void) => Promise<void>,
  overrides: Partial<RuntimeContext> = {},
) {
  const directory = await mkdtemp(join(tmpdir(), 'nod-task-tools-'));
  const context: RuntimeContext = {
    threadId: 'test-' + randomUUID(),
    sessionId: 'test-' + randomUUID(),
    turnId: randomUUID(),
    prompt: 'Work on the synthetic task',
    history: [],
    workspacePath: directory,
    signal: new AbortController().signal,
    attachments: [],
    emit: async () => {},
    reply: async () => {},
    delta: () => {},
    publish: async () => {
      throw new Error('Not used');
    },
    requestCredential: async () => ({ handoff: true }),
    integration: async () => ({}),
    manage: async () => ({}),
    ...overrides,
  };
  const agent: Agent = {
    open: async (options) => ({
      resumed: false,
      prompt: async () => {
        await run(options, options.onEvent);
      },
      abort: () => {},
      dispose: () => {},
    }),
    dispose: () => {},
  };
  const runtime = createAgentRuntime({
    agent,
    computer: fakeComputer(),
    workspace: fakeWorkspace(),
  });
  try {
    return await runtime.runTurn(context);
  } finally {
    await runtime.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}

function syntheticTask(tools?: string[]): Partial<RuntimeContext> {
  return {
    taskContext: {
      id: randomUUID(),
      title: 'Synthetic records check',
      brief: 'Read the synthetic records.',
      doneWhen: 'The synthetic records were read.',
      revision: 1,
      ...(tools ? { tools } : {}),
    },
  };
}

test('a task with a tool list runs only listed tools and its reporting tools', async () => {
  const ran: string[] = [];
  const result = await runtimeFixture(
    async (options, emit) => {
      const runTool = (name: string, nested = false) =>
        options.runTool(
          name,
          {},
          async () => {
            ran.push(name);
            return { content: [] };
          },
          { nested },
        );
      for (const nested of [false, true]) {
        for (const name of ['write', 'bash', 'mcp__mail__send', 'mcp__recordsx__read'])
          await assert.rejects(
            runTool(name, nested),
            /This task may use only these tools: read, mcp__records\./,
          );
        for (const name of ['read', 'mcp__records__read', 'mcp__records__list', 'share_file'])
          await runTool(name, nested);
      }
      emit({ type: 'final', text: 'The synthetic records were read.' });
    },
    syntheticTask(['read', 'mcp__records']),
  );
  assert.equal(result.status, 'succeeded');
  assert.deepEqual(ran, [
    'read',
    'mcp__records__read',
    'mcp__records__list',
    'share_file',
    'read',
    'mcp__records__read',
    'mcp__records__list',
    'share_file',
  ]);
});

test('a task without a tool list and the main chat keep their usual tools', async () => {
  for (const overrides of [syntheticTask(), {}]) {
    const ran: string[] = [];
    const result = await runtimeFixture(async (options, emit) => {
      for (const name of ['write', 'mcp__mail__send'])
        await options.runTool(name, {}, async () => {
          ran.push(name);
          return { content: [] };
        });
      emit({ type: 'final', text: 'Synthetic work is done.' });
    }, overrides);
    assert.equal(result.status, 'succeeded');
    assert.deepEqual(ran, ['write', 'mcp__mail__send']);
  }
});

const syntheticServers: RuntimeContext['mcpServers'] = ['records', 'recordsx', 'mail'].map(
  (service) => ({
    connectionId: `synthetic-${service}`,
    pathId: `synthetic-${service}`,
    service,
    name: `Synthetic ${service}`,
    accountName: 'Synthetic account',
    tools: (service === 'records' ? ['read', 'list'] : ['read', 'send']).map((name) => ({
      name,
      inputSchema: { type: 'object', properties: {} },
    })),
  }),
);

async function openedSession(overrides: Partial<RuntimeContext>) {
  let opened: AgentSessionOptions;
  const result = await runtimeFixture(
    async (options, emit) => {
      opened = options;
      emit({ type: 'final', text: 'Synthetic work is done.' });
    },
    { mcpServers: syntheticServers, ...overrides },
  );
  assert.equal(result.status, 'succeeded');
  return opened!;
}

test('a task with a tool list shows the model only listed and reporting tools', async () => {
  const usual = (await openedSession(syntheticTask())).tools.map((tool) => tool.name);
  const listed = usual.find(
    (name) => !name.startsWith('mcp__') && !alwaysTaskTools.includes(name),
  )!;
  assert.ok(listed);
  const limited = await openedSession(syntheticTask([listed, 'mcp__records']));
  const shown = limited.tools.map((tool) => tool.name);
  assert.deepEqual(
    shown.toSorted(),
    usual
      .filter(
        (name) =>
          name === listed || alwaysTaskTools.includes(name) || name.startsWith('mcp__records__'),
      )
      .toSorted(),
  );
  assert.ok(shown.includes('mcp__records__read') && shown.includes('mcp__records__list'));
  assert.ok(!shown.includes('mcp__recordsx__read') && !shown.includes('mcp__mail__send'));
  for (const name of ['bash', 'write', 'tool_search', 'codemode', 'mcp__recordsx__read'])
    assert.equal(limited.allowTool?.(name), false, name);
  for (const name of ['mcp__records__list', listed, 'share_file', 'task'])
    assert.equal(limited.allowTool?.(name), true, name);
  assert.ok(
    limited.systemPrompt.includes(
      `This task is limited to these tools: ${[listed, 'mcp__records', ...alwaysTaskTools].join(', ')}.`,
    ),
  );
});

test('a task without a tool list and the main chat see every tool and no limit line', async () => {
  for (const overrides of [syntheticTask(), {}]) {
    const opened = await openedSession(overrides);
    const shown = opened.tools.map((tool) => tool.name);
    assert.equal(opened.allowTool, undefined);
    for (const name of ['mcp__records__read', 'mcp__recordsx__read', 'mcp__mail__send'])
      assert.ok(shown.includes(name), name);
    assert.ok(!opened.systemPrompt.includes('This task is limited to these tools'));
  }
});

test('a Pi session with a tool list registers only allowed tools and shows them directly', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nod-task-tools-pi-'));
  let captured: Parameters<typeof createAgentSession>[0];
  const agent = createPiAgent({
    provider: 'openai',
    apiKey: 'synthetic-key',
    sessionRoot: directory,
    createSession: async (options) => {
      captured = options;
      return createAgentSession(options);
    },
  });
  const allowed = new Set(['read', 'mcp__records__read', 'share_file']);
  const tool = (name: string, deferred?: AgentTool['deferred']): AgentTool => ({
    name,
    description: 'Synthetic tool',
    parameters: { type: 'object', properties: {} },
    ...(deferred ? { deferred } : {}),
    execute: async () => ({ content: [] }),
  });
  try {
    const session = await agent.open({
      ...fakeExecution(randomUUID(), randomUUID()),
      workspace: {
        path: '/workspace/fixture',
        instructions: 'Fixture',
        exec: async () => ({ exitCode: 0 }),
      },
      runTool: (_name, _params, run) => run(),
      allowTool: (name) => allowed.has(name),
      systemPrompt: 'Fixture',
      tools: [
        tool('mcp__records__read', { namespace: 'records', description: 'Synthetic records' }),
        tool('share_file'),
      ],
      shouldStop: () => false,
      onEvent: () => {},
    });
    const names = captured!.customTools!.map((definition) => definition.name);
    assert.deepEqual(names.toSorted(), [...allowed].toSorted());
    assert.deepEqual(
      captured!
        .resourceLoader!.getExtensions()
        .extensions.flatMap((extension) => [...extension.tools.keys()]),
      [],
    );
    assert.deepEqual(captured!.tools!.toSorted(), names.map((name) => `+${name}`).toSorted());
    await session.dispose();
  } finally {
    await agent.dispose();
    await rm(directory, { recursive: true, force: true });
  }
});

test(
  'a tool list given at task start is saved with the task and reaches its turns',
  { skip: !process.env.TEST_DATABASE_URL, timeout: 120_000 },
  async (t) => {
    const fixtureRoot = await realpath(await mkdtemp(join(tmpdir(), 'nod-task-tools-db-')));
    const previousDirectory = process.cwd();
    process.chdir(fixtureRoot);
    const suffix = randomUUID().replaceAll('-', '').slice(0, 16);
    const schema = `test_task_tools_${suffix}`;
    const bossSchema = `test_task_tools_boss_${suffix}`;
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const databaseUrl = new URL(process.env.TEST_DATABASE_URL!);
    databaseUrl.searchParams.set('options', `-c search_path=${schema}`);
    process.env.DATABASE_URL = databaseUrl.href;
    process.env.PGBOSS_SCHEMA = bossSchema;
    const db = await import('../src/server/db.ts');
    const thread = await import('../src/server/thread.ts');
    const { createTasks } = await import('../src/server/tasks.ts');
    const { ownerId } = await import('../src/server/config.ts');
    const { createPersonalService } = await import('../src/server/personal.ts');
    t.after(async () => {
      await thread.stopThreadWorkers().catch(() => {});
      await db.pool.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${bossSchema} CASCADE`);
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
      process.chdir(previousDirectory);
      await rm(fixtureRoot, { recursive: true, force: true });
    });
    await db.initializeDatabase();
    await thread.initializeThreads();
    await createPersonalService({
      pool: db.pool,
      ownerId,
      scheduler: thread.boss,
      enqueueTurn: thread.enqueueTurn,
      refresh() {},
    }).initialize({ workers: false });
    const tasks = createTasks({ pool: db.pool, ownerId });
    await tasks.initialize();
    const start = async (text: string, tools?: string[]) => {
      const submitted = await thread.submitUserMessage(text, []);
      await db.pool.query("UPDATE turns SET status='running',started_at=now() WHERE id=$1", [
        submitted.turnId,
      ]);
      const turn = { threadId: (await thread.activeThread()).id, turnId: submitted.turnId };
      const request = {
        action: 'start',
        title: 'Synthetic records check',
        message: 'Checking the synthetic records.',
        doneWhen: 'The synthetic records were read.',
        ...(tools ? { tools } : {}),
      };
      const started = (await tasks.execute(turn, request, submitted.messageId ?? null)) as {
        id: string;
      };
      await db.pool.query(
        "UPDATE turns SET status='succeeded',finished_at=now() WHERE id=$1 AND owner_id=$2",
        [submitted.turnId, ownerId],
      );
      const child = (
        await db.pool.query<{ id: string }>(
          'SELECT id FROM turns WHERE owner_id=$1 AND task_id=$2 ORDER BY created_at LIMIT 1',
          [ownerId, started.id],
        )
      ).rows[0]!;
      return { turn, context: await tasks.context({ threadId: turn.threadId, turnId: child.id }) };
    };
    const limited = await start('Check the synthetic records with read only.', [
      'read',
      'mcp__records',
      'read',
    ]);
    assert.deepEqual(limited.context?.tools, ['read', 'mcp__records']);
    const usual = await start('Check the synthetic records.');
    assert.ok(usual.context);
    assert.equal('tools' in usual.context, false);
    await assert.rejects(
      tasks.execute(
        usual.turn,
        {
          action: 'start',
          title: 'Synthetic empty list',
          doneWhen: 'Never.',
          tools: [],
        },
        null,
      ),
    );
  },
);

function handoffMemory() {
  const rows: ProjectMemoryEntry[] = [];
  const at = '2026-01-01T00:00:00.000Z';
  const add = (project: string, input: Partial<ProjectMemoryEntry>): ProjectMemoryEntry => {
    const kind = input.kind ?? 'fact';
    const entry: ProjectMemoryEntry = {
      id: randomUUID(),
      project,
      kind,
      title: input.title ?? '',
      body: input.body ?? '',
      status: input.status ?? (kind === 'task' || kind === 'idea' ? 'open' : null),
      blockedBy: null,
      priority: input.priority ?? 0,
      source: input.source ?? null,
      refId: input.refId ?? null,
      createdAt: at,
      updatedAt: at,
    } as ProjectMemoryEntry;
    rows.push(entry);
    return entry;
  };
  return {
    rows,
    add,
    memory: {
      read: async (project: string, id: string) =>
        rows.find((row) => row.project === project && row.id === id),
      list: async (project: string) => rows.filter((row) => row.project === project),
      write: async (project: string, raw: unknown) =>
        add(project, raw as Partial<ProjectMemoryEntry>),
    },
  };
}

test('a handoff is short lines with known fields only', () => {
  assert.ok(
    taskHandoff.safeParse({
      goal: 'Synthetic goal',
      done: ['Read the records'],
      open: ['Compare the totals'],
      decisions: ['Use the newest export'],
      ids: ['record-7'],
    }).success,
  );
  assert.equal(taskHandoff.safeParse({ notes: ['x'] }).success, false);
  assert.equal(taskHandoff.safeParse({ open: ['x'.repeat(201)] }).success, false);
  assert.equal(
    taskHandoff.safeParse({ open: Array.from({ length: 21 }, () => 'x') }).success,
    false,
  );
  assert.equal(taskHandoff.safeParse({ done: [' '] }).success, false);
});

test('a project task handoff lands once in its project memory', async () => {
  const store = handoffMemory();
  const item = store.add('alpha', { kind: 'task', title: 'Synthetic item', priority: 4 });
  const key = `${randomUUID()}:project:alpha:${item.id}`;
  assert.deepEqual(projectOfKey(key), { project: 'alpha', id: item.id });
  assert.equal(projectOfKey(`${randomUUID()}:weekly-report`), undefined);
  assert.equal(projectOfKey(null), undefined);
  const handoff = {
    done: ['Read the synthetic records'],
    open: ['Compare the synthetic totals'],
    decisions: ['Use the newest synthetic export'],
    ids: ['record-7'],
  };
  assert.equal(await recordHandoff(store.memory, key, handoff), 2);
  const saved = store.rows.filter((row) => row.source === 'handoff');
  assert.deepEqual(
    saved.map((row) => [row.kind, row.title, row.status, row.priority, row.refId]),
    [
      ['decision', 'Use the newest synthetic export', null, 0, item.id],
      ['task', 'Compare the synthetic totals', 'open', 4, item.id],
    ],
  );
  assert.equal(await recordHandoff(store.memory, key, handoff), 0);
  assert.equal(await recordHandoff(store.memory, `${randomUUID()}:weekly-report`, handoff), 0);
  assert.equal(await recordHandoff(store.memory, `x:project:alpha:${randomUUID()}`, handoff), 0);
  assert.equal(await recordHandoff(store.memory, key, { open: 'not a list' }), 0);
  assert.equal(store.rows.filter((row) => row.source === 'handoff').length, 2);
});

test('a finished task without a handoff or project key leaves project memory alone', async () => {
  const store = handoffMemory();
  const item = store.add('alpha', { kind: 'task', title: 'Synthetic item' });
  const taskId = randomUUID();
  const rows: Record<string, { activity_key: string | null; handoff: unknown }> = {
    [taskId]: { activity_key: `${randomUUID()}:project:alpha:${item.id}`, handoff: null },
  };
  const pool = {
    query: async (_text: string, values: unknown[]) => {
      const row = rows[String(values[0])];
      return { rows: row && values[1] === 'owner-a' ? [row] : [] };
    },
  } as unknown as Parameters<typeof recordTaskHandoff>[0];
  assert.equal(await recordTaskHandoff(pool, 'owner-a', store.memory, taskId), 0);
  rows[taskId]!.handoff = { open: ['Next synthetic step'] };
  assert.equal(await recordTaskHandoff(pool, 'owner-b', store.memory, taskId), 0);
  assert.equal(await recordTaskHandoff(pool, 'owner-a', store.memory, randomUUID()), 0);
  assert.equal(await recordTaskHandoff(pool, 'owner-a', store.memory, taskId), 1);
  assert.equal(store.rows.length, 2);
});

test('a cancelled project task saves its handoff and one cancelled reflection once', async () => {
  const store = handoffMemory();
  const item = store.add('alpha', { kind: 'task', title: 'Synthetic item', priority: 2 });
  const key = `${randomUUID()}:project:alpha:${item.id}`;
  const handoff = {
    open: ['Try the older synthetic export', 'Skip the approval for the synthetic payment'],
    decisions: ['The newest synthetic export is empty'],
  };
  const reason = 'Blocked: failed the synthetic source was empty';
  assert.equal(await recordHandoff(store.memory, key, handoff, reason), 3);
  assert.deepEqual(
    store.rows
      .filter((row) => row.source === 'handoff')
      .map((row) => [row.kind, row.title, row.body, row.refId]),
    [
      ['decision', 'The newest synthetic export is empty', '', item.id],
      ['task', 'Try the older synthetic export', '', item.id],
      ['reflection', `cancelled: ${reason}`, reason, item.id],
    ],
  );
  assert.equal(await recordHandoff(store.memory, key, handoff, reason), 0);
  assert.equal(await recordHandoff(store.memory, key, null, reason), 0);
  assert.equal(store.rows.filter((row) => row.source === 'handoff').length, 3);
});

test('a cancelled project task without a handoff writes only the cancelled reflection', async () => {
  const store = handoffMemory();
  const stopped = store.add('alpha', { kind: 'task', title: 'Stopped synthetic item' });
  const guarded = store.add('alpha', { kind: 'idea', title: 'Guarded synthetic item' });
  const plain = store.add('alpha', { kind: 'task', title: 'Plain synthetic item' });
  const rows: Record<
    string,
    { activity_key: string | null; handoff: unknown; state: string; result: string }
  > = {
    stopped: {
      activity_key: `${randomUUID()}:project:alpha:${stopped.id}`,
      handoff: null,
      state: 'cancelled',
      result: '',
    },
    guarded: {
      activity_key: `${randomUUID()}:project:alpha:${guarded.id}`,
      handoff: { open: 'not a list' },
      state: 'cancelled',
      result: 'The money gate refused the synthetic step',
    },
    plain: {
      activity_key: `${randomUUID()}:project:alpha:${plain.id}`,
      handoff: null,
      state: 'done',
      result: 'Synthetic result',
    },
    outside: {
      activity_key: `${randomUUID()}:weekly-report`,
      handoff: { open: ['Synthetic follow-up'] },
      state: 'cancelled',
      result: 'Synthetic reason',
    },
  };
  const pool = {
    query: async (_text: string, values: unknown[]) => {
      const row = rows[String(values[0])];
      return { rows: row && values[1] === 'owner-a' ? [row] : [] };
    },
  } as unknown as Parameters<typeof recordTaskHandoff>[0];
  const before = store.rows.length;
  assert.equal(await recordTaskHandoff(pool, 'owner-a', store.memory, 'outside'), 0);
  assert.equal(await recordTaskHandoff(pool, 'owner-a', store.memory, 'plain'), 0);
  assert.equal(await recordTaskHandoff(pool, 'owner-b', store.memory, 'stopped'), 0);
  assert.equal(store.rows.length, before);
  assert.equal(await recordTaskHandoff(pool, 'owner-a', store.memory, 'stopped'), 1);
  assert.equal(await recordTaskHandoff(pool, 'owner-a', store.memory, 'guarded'), 1);
  assert.equal(await recordTaskHandoff(pool, 'owner-a', store.memory, 'stopped'), 0);
  assert.deepEqual(
    store.rows
      .filter((row) => row.source === 'handoff')
      .map((row) => [row.kind, row.title, row.body, row.refId]),
    [
      ['reflection', `cancelled: ${cancelledFallback}`, '', stopped.id],
      ['reflection', `cancelled: ${cancelledFallback}`, '', guarded.id],
    ],
  );
});
