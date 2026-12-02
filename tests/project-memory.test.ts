import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, test } from 'node:test';
import pg from 'pg';
import { createProjectMemory } from '../src/server/project-memory.ts';

describe('project memory', { skip: !process.env.TEST_DATABASE_URL, timeout: 60_000 }, () => {
  async function fixture() {
    const schema = `test_project_memory_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(process.env.TEST_DATABASE_URL!);
    url.searchParams.set('options', `-c search_path=${schema}`);
    const connect = () => new pg.Pool({ connectionString: url.toString(), max: 4 });
    const pools: pg.Pool[] = [];
    return {
      pool() {
        const pool = connect();
        pools.push(pool);
        return pool;
      },
      async close() {
        await Promise.all(pools.map((pool) => pool.end().catch(() => {})));
        await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await admin.end();
      },
    };
  }

  test('writes, reads and lists entries of one project in priority order', async (t) => {
    const db = await fixture();
    t.after(() => db.close());
    const memory = createProjectMemory(db.pool(), 'owner-a');
    const fact = await memory.write('shop-site', { kind: 'fact', title: 'Uses a static build' });
    const low = await memory.write('shop-site', { kind: 'task', title: 'Fix footer', priority: 1 });
    const high = await memory.write('shop-site', {
      kind: 'task',
      title: 'Fix checkout copy',
      body: 'Synthetic body',
      priority: 5,
      source: 'task-1',
    });
    const reflection = await memory.write('shop-site', {
      kind: 'reflection',
      title: 'Footer went fine',
      refId: low.id,
    });
    assert.equal(fact.status, null);
    assert.equal(fact.blockedBy, null);
    assert.equal(low.status, 'open');
    assert.equal(high.source, 'task-1');
    assert.equal(reflection.refId, low.id);
    assert.ok(!Number.isNaN(Date.parse(fact.createdAt)));
    assert.deepEqual(await memory.read('shop-site', high.id), high);
    assert.deepEqual(
      (await memory.list('shop-site', { kind: 'task' })).map((entry) => entry.title),
      ['Fix checkout copy', 'Fix footer'],
    );
    assert.deepEqual(
      (await memory.list('shop-site')).map((entry) => entry.id),
      [high.id, low.id, fact.id, reflection.id],
    );
    assert.equal((await memory.list('shop-site', { limit: 1 })).length, 1);
    assert.equal(await memory.read('shop-site', 'not-a-uuid'), undefined);
  });

  test('keeps projects and owners apart', async (t) => {
    const db = await fixture();
    t.after(() => db.close());
    const pool = db.pool();
    const owner = createProjectMemory(pool, 'owner-a');
    const other = createProjectMemory(pool, 'owner-b');
    const entry = await owner.write('alpha', { kind: 'idea', title: 'Cache the index' });
    await owner.write('beta', { kind: 'decision', title: 'Keep Postgres' });
    await other.write('gamma', { kind: 'fact', title: 'Other owner fact' });
    assert.deepEqual(await owner.projects(), ['alpha', 'beta']);
    assert.deepEqual(await other.projects(), ['gamma']);
    assert.equal(await owner.read('beta', entry.id), undefined);
    assert.equal(await other.read('alpha', entry.id), undefined);
    assert.equal(await other.update('alpha', entry.id, { status: 'done' }), undefined);
    assert.deepEqual(await other.list('alpha'), []);
    assert.equal((await owner.read('alpha', entry.id))?.status, 'open');
  });

  test('refuses invalid input', async (t) => {
    const db = await fixture();
    t.after(() => db.close());
    const memory = createProjectMemory(db.pool(), 'owner-a');
    await assert.rejects(memory.write('Bad Key', { kind: 'fact', title: 'x' }));
    await assert.rejects(memory.write('-lead', { kind: 'fact', title: 'x' }));
    await assert.rejects(memory.write(`a${'b'.repeat(63)}`, { kind: 'fact', title: 'x' }));
    await assert.rejects(memory.write('ok', { kind: 'note', title: 'x' }));
    await assert.rejects(memory.write('ok', { kind: 'fact', title: ' ' }));
    await assert.rejects(memory.write('ok', { kind: 'fact', title: 'x'.repeat(201) }));
    await assert.rejects(
      memory.write('ok', { kind: 'fact', title: 'x', body: 'x'.repeat(20_001) }),
    );
    await assert.rejects(memory.write('ok', { kind: 'fact', title: 'x', priority: 1.5 }));
    await assert.rejects(memory.write('ok', { kind: 'fact', title: 'x', status: 'open' }));
    await assert.rejects(memory.write('ok', { kind: 'task', title: 'x', status: 'blocked' }));
    await assert.rejects(memory.write('ok', { kind: 'task', title: 'x', blockedBy: 'money' }));
    await assert.rejects(memory.write('ok', { kind: 'task', title: 'x', extra: true }));
    assert.deepEqual(await memory.projects(), []);
  });

  test('updates status and clears blockedBy when an item leaves blocked', async (t) => {
    const db = await fixture();
    t.after(() => db.close());
    const memory = createProjectMemory(db.pool(), 'owner-a');
    const task = await memory.write('alpha', { kind: 'task', title: 'Ship docs' });
    const fact = await memory.write('alpha', { kind: 'fact', title: 'Docs use Astro' });
    const blocked = await memory.update('alpha', task.id, {
      status: 'blocked',
      blockedBy: 'approval',
    });
    assert.equal(blocked?.status, 'blocked');
    assert.equal(blocked?.blockedBy, 'approval');
    assert.ok(Date.parse(blocked!.updatedAt) >= Date.parse(task.updatedAt));
    const resumed = await memory.update('alpha', task.id, { status: 'in_progress' });
    assert.equal(resumed?.status, 'in_progress');
    assert.equal(resumed?.blockedBy, null);
    await assert.rejects(memory.update('alpha', task.id, { status: 'blocked' }));
    await assert.rejects(memory.update('alpha', fact.id, { status: 'done' }));
    assert.equal((await memory.update('alpha', fact.id, { priority: 3 }))?.priority, 3);
    assert.deepEqual(
      (await memory.list('alpha', { status: 'in_progress' })).map((entry) => entry.id),
      [task.id],
    );
  });

  test('everything is still there after a restart with a new pool', async (t) => {
    const db = await fixture();
    t.after(() => db.close());
    const before = db.pool();
    const first = createProjectMemory(before, 'owner-a');
    const written = [
      await first.write('alpha', { kind: 'fact', title: 'Fact one' }),
      await first.write('alpha', { kind: 'decision', title: 'Decision one' }),
      await first.write('alpha', { kind: 'task', title: 'Task one', priority: 2 }),
      await first.write('beta', { kind: 'reflection', title: 'Reflection one' }),
      await first.write('beta', { kind: 'idea', title: 'Idea one' }),
    ];
    await first.update('alpha', written[2]!.id, { status: 'in_progress' });
    await before.end();
    const second = createProjectMemory(db.pool(), 'owner-a');
    assert.deepEqual(await second.projects(), ['alpha', 'beta']);
    assert.equal((await second.read('alpha', written[2]!.id))?.status, 'in_progress');
    assert.deepEqual(
      [...(await second.list('alpha')), ...(await second.list('beta'))].map((entry) => entry.title),
      ['Task one', 'Fact one', 'Decision one', 'Reflection one', 'Idea one'],
    );
  });
});
