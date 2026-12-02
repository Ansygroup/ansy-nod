import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, test } from 'node:test';
import pg from 'pg';
import { createLanes } from '../src/server/lanes.ts';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('capped lanes', { skip: !process.env.TEST_DATABASE_URL, timeout: 60_000 }, () => {
  async function fixture() {
    const schema = `test_lanes_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(process.env.TEST_DATABASE_URL!);
    url.searchParams.set('options', `-c search_path=${schema}`);
    const pool = new pg.Pool({ connectionString: url.toString(), max: 8 });
    return {
      pool,
      async close() {
        await pool.end();
        await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await admin.end();
      },
    };
  }

  const caps = { browser: 2, live_call: 1, model: 3 };

  test('parallel acquires never go over the cap', async (t) => {
    const db = await fixture();
    const lanes = createLanes(db.pool, 'owner-lanes', { caps });
    t.after(async () => {
      await lanes.dispose();
      await db.close();
    });
    const browser = await Promise.all(
      Array.from({ length: 6 }, (_, index) => lanes.tryAcquire('browser', `turn-${index}`)),
    );
    assert.equal(browser.filter(Boolean).length, 2);
    assert.deepEqual(
      browser.flatMap((lease) => (lease ? [lease.slot] : [])).sort((a, b) => a - b),
      [0, 1],
    );
    const calls = await Promise.all(
      Array.from({ length: 4 }, (_, index) => lanes.tryAcquire('live_call', `call-${index}`)),
    );
    assert.equal(calls.filter(Boolean).length, 1);
    assert.equal(await lanes.held('browser'), 2);
    assert.equal(await lanes.held('live_call'), 1);
    assert.equal(await lanes.held('model'), 0);
    await browser.find(Boolean)!.release();
    assert.equal(await lanes.held('browser'), 1);
    assert.ok(await lanes.tryAcquire('browser', 'turn-again'));
    assert.equal(await lanes.tryAcquire('browser', 'turn-over'), undefined);
  });

  test('releasing twice frees the slot once', async (t) => {
    const db = await fixture();
    const lanes = createLanes(db.pool, 'owner-lanes', { caps });
    t.after(async () => {
      await lanes.dispose();
      await db.close();
    });
    const first = await lanes.tryAcquire('live_call', 'call-a');
    assert.ok(first);
    await first.release();
    const second = await lanes.tryAcquire('live_call', 'call-b');
    assert.ok(second);
    await first.release();
    assert.equal(await lanes.held('live_call'), 1);
    assert.equal(await lanes.tryAcquire('live_call', 'call-c'), undefined);
  });

  test('a lease left by a stopped process expires and the slot is reused', async (t) => {
    const db = await fixture();
    const crashed = createLanes(db.pool, 'owner-lanes', { caps, leaseMs: 400 });
    const next = createLanes(db.pool, 'owner-lanes', { caps, leaseMs: 400 });
    t.after(async () => {
      await next.dispose();
      await db.close();
    });
    assert.ok(await crashed.tryAcquire('live_call', 'call-lost'));
    await crashed.dispose();
    assert.equal(await next.tryAcquire('live_call', 'call-waiting'), undefined);
    await wait(700);
    assert.equal(await next.held('live_call'), 0);
    assert.ok(await next.tryAcquire('live_call', 'call-waiting'));
  });

  test('a held lease is renewed while it is in use', async (t) => {
    const db = await fixture();
    const lanes = createLanes(db.pool, 'owner-lanes', { caps, leaseMs: 300 });
    t.after(async () => {
      await lanes.dispose();
      await db.close();
    });
    const lease = await lanes.tryAcquire('model', 'turn-long');
    assert.ok(lease);
    await wait(900);
    assert.equal(await lanes.held('model'), 1);
    await lease.release();
    assert.equal(await lanes.held('model'), 0);
  });

  test('a waiter wakes on release through NOTIFY, not by polling', async (t) => {
    const db = await fixture();
    const holder = createLanes(db.pool, 'owner-lanes', { caps, pollMs: 60_000 });
    const waiter = createLanes(db.pool, 'owner-lanes', { caps, pollMs: 60_000 });
    t.after(async () => {
      await holder.dispose();
      await waiter.dispose();
      await db.close();
    });
    const lease = await holder.tryAcquire('live_call', 'call-first');
    assert.ok(lease);
    const started = Date.now();
    const pending = waiter.acquire('live_call', 'call-second');
    await wait(300);
    await lease.release();
    const second = await pending;
    assert.equal(second.slot, 0);
    assert.ok(Date.now() - started < 10_000);
    await second.release();
  });

  test('an aborted waiter stops waiting and takes no slot', async (t) => {
    const db = await fixture();
    const lanes = createLanes(db.pool, 'owner-lanes', { caps, pollMs: 60_000 });
    t.after(async () => {
      await lanes.dispose();
      await db.close();
    });
    const lease = await lanes.tryAcquire('live_call', 'call-first');
    assert.ok(lease);
    const controller = new AbortController();
    const pending = lanes.acquire('live_call', 'call-second', controller.signal);
    await wait(100);
    controller.abort(new Error('turn stopped'));
    await assert.rejects(pending, /turn stopped/);
    await lease.release();
    assert.equal(await lanes.held('live_call'), 0);
  });

  test('withLane releases the slot when the work fails', async (t) => {
    const db = await fixture();
    const lanes = createLanes(db.pool, 'owner-lanes', { caps });
    t.after(async () => {
      await lanes.dispose();
      await db.close();
    });
    await assert.rejects(
      lanes.withLane('browser', 'turn-fail', undefined, async () => {
        assert.equal(await lanes.held('browser'), 1);
        throw new Error('synthetic failure');
      }),
      /synthetic failure/,
    );
    assert.equal(await lanes.held('browser'), 0);
  });
});
