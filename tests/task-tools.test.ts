import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import type { Agent, AgentEvent, AgentSessionOptions, RuntimeContext } from '../src/ports/agent.ts';
import { createAgentRuntime } from '../src/runtime/index.ts';
import { fakeComputer, fakeWorkspace } from './runtime-fixtures.ts';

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
