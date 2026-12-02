import assert from 'node:assert/strict';
import test from 'node:test';
import Fastify from 'fastify';
import { createLoopbackTelephony } from '../src/providers/telephony/loopback.ts';
import { outboundCallDecision } from '../src/server/calls.ts';
import type { ProviderUsageEvent } from '../src/ports/provider-usage.ts';
import { createVoiceCalls, voiceCallDigest, type VoiceCallPlan } from '../src/server/voice-call.ts';
import { callDisclosureLine } from '../src/server/gates.ts';
import { businessFactsSchema, receptionistReply } from '../src/server/receptionist.ts';
import { registerReceptionistDemo } from '../src/server/receptionist-demo.ts';

const facts = businessFactsSchema.parse({
  name: 'Sample Harbor Dental',
  hours: ['Monday to Friday 9:00 to 17:00'],
  services: [{ name: 'Cleaning', price: '$90' }],
  address: '200 Oak Avenue, Anytown',
  handoff: { contact: 'the front desk' },
});

const answering = (value: unknown) => async () => value;

test('receptionist answers only from cited business facts', async () => {
  const reply = await receptionistReply(
    facts,
    'How much is a cleaning?',
    answering({ topic: 'facts', answer: 'A cleaning is $90.', factKeys: ['services.0'] }),
  );
  assert.equal(reply.text, 'A cleaning is $90.');
  assert.equal(reply.handoff, undefined);
});

test('receptionist hands off instead of passing on invented details', async () => {
  const cases = [
    { topic: 'facts', answer: 'A cleaning is $75.', factKeys: ['services.0'] },
    { topic: 'facts', answer: 'We open at 8 on Saturdays.', factKeys: ['hours.0'] },
    { topic: 'facts', answer: 'Yes, we take walk-ins.', factKeys: [] },
    { topic: 'facts', answer: 'Parking is free.', factKeys: ['parking'] },
    { topic: 'unknown', answer: 'Probably yes.', factKeys: ['name'] },
    { answer: 'Not JSON the guard expects' },
  ];
  for (const value of cases) {
    const reply = await receptionistReply(facts, 'Question?', answering(value));
    assert.ok(reply.handoff, JSON.stringify(value));
    assert.ok(!reply.text.includes(String(value.answer)), JSON.stringify(value));
  }
});

test('receptionist refuses restricted topics and survives model failures', async () => {
  const restricted = await receptionistReply(
    facts,
    'Should I take antibiotics?',
    answering({ topic: 'restricted', answer: 'Yes, take them.', factKeys: ['name'] }),
  );
  assert.equal(restricted.handoff?.reason, 'restricted');
  assert.ok(!restricted.text.includes('take them'));
  const failed = await receptionistReply(facts, 'Are you open?', async () => {
    throw new Error('model offline');
  });
  assert.equal(failed.handoff?.reason, 'unavailable');
});

test('outbound calls reach real numbers only with an exact unused confirmation', () => {
  const policy = { enabled: true, allowlist: ['+1 202 555 0143'], testNumbers: ['+15555550199'] };
  const request = { to: '+12025550143', from: '+15555550100', purpose: 'Confirm booking' };
  assert.deepEqual(outboundCallDecision({ ...policy, enabled: false }, request), {
    allowed: false,
    reason: 'disabled',
  });
  assert.deepEqual(
    outboundCallDecision(policy, { ...request, to: '+12025550111' }, { ...request, used: false }),
    { allowed: false, reason: 'not_allowlisted' },
  );
  assert.deepEqual(outboundCallDecision(policy, request), {
    allowed: false,
    reason: 'needs_confirmation',
  });
  assert.deepEqual(
    outboundCallDecision(policy, request, { ...request, purpose: 'Sell upgrade', used: false }),
    { allowed: false, reason: 'confirmation_mismatch' },
  );
  assert.deepEqual(outboundCallDecision(policy, request, { ...request, used: true }), {
    allowed: false,
    reason: 'confirmation_used',
  });
  assert.deepEqual(outboundCallDecision(policy, request, { ...request, used: false }), {
    allowed: true,
    test: false,
    to: '+12025550143',
  });
  assert.deepEqual(outboundCallDecision(policy, { ...request, to: '+1 555 555 0199' }), {
    allowed: true,
    test: true,
    to: '+15555550199',
  });
});

test('loopback telephony reaches only its echo line and echoes audio until hangup', async () => {
  const telephony = createLoopbackTelephony();
  const [line] = await telephony.numbers();
  await assert.rejects(telephony.dial({ to: '+12025550143', from: line!.e164 }), /echo line/);
  const call = await telephony.dial({ to: '+15555550199', from: line!.e164 });
  call.send(new Uint8Array([1, 2]));
  call.send(new Uint8Array([3]));
  const received: number[] = [];
  const done = (async () => {
    for await (const frame of call.frames()) received.push(...frame);
  })();
  await new Promise((resolve) => setTimeout(resolve, 10));
  await call.hangup();
  await done;
  assert.deepEqual(received, [1, 2, 3]);
  assert.equal(call.state(), 'ended');
  assert.throws(() => call.send(new Uint8Array([4])), /ended/);
});

function loopbackCalls(policy?: Partial<{ enabled: boolean; allowlist: string[] }>) {
  const telephony = createLoopbackTelephony();
  const approvals = new Set<string>();
  const claimed = new Set<string>();
  const usage: ProviderUsageEvent[] = [];
  const calls = createVoiceCalls({
    telephony,
    policy: { enabled: true, allowlist: [], testNumbers: telephony.testNumbers, ...policy },
    from: '+15555550100',
    approved: async (digest) => approvals.has(digest),
    claim: async (digest) => !claimed.has(digest) && Boolean(claimed.add(digest)),
    report: (event) => usage.push(event),
    pricePerMinuteUsd: () => 0.01,
  });
  const approve = (plan: VoiceCallPlan) => approvals.add(voiceCallDigest(plan));
  return { calls, approve, usage };
}

const echoCall = {
  to: '+15555550199',
  purpose: 'Test the call path',
  script: 'Say hello and end the call.',
  maxMinutes: 2,
};

test('one call path: approval, policy, single use, then dial on loopback', async () => {
  const { calls, approve, usage } = loopbackCalls();
  const asked = await calls.place(echoCall);
  assert.equal(asked.status, 'needs_approval');
  approve(asked.plan);
  assert.equal(asked.plan.opening, callDisclosureLine.en);
  assert.equal(asked.plan.from, '+15555550100');
  const placed = await calls.place(echoCall);
  assert.equal(placed.status, 'started');
  if (placed.status !== 'started') return;
  placed.call.session.send(new Uint8Array([7]));
  const heard: number[] = [];
  const reading = (async () => {
    for await (const frame of placed.call.session.frames()) heard.push(...frame);
  })();
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(await placed.call.hangup(), 'completed');
  await reading;
  assert.deepEqual(heard, [7]);
  assert.deepEqual(await calls.place(echoCall), {
    status: 'refused',
    plan: asked.plan,
    reason: 'confirmation_used',
  });
  assert.equal(usage.length, 1);
  assert.equal(usage[0]!.operation, 'voice_call');
  assert.equal(usage[0]!.provider, 'loopback');
  assert.equal(usage[0]!.status, 'succeeded');
  assert.equal(usage[0]!.costUsd, 0);
  assert.equal(usage[0]!.pricing, 'reported');
  assert.equal(usage[0]!.estimateUsd, 0.02);
});

test('call policy refuses disabled calls and numbers off the allowlist before dialing', async () => {
  const off = loopbackCalls({ enabled: false });
  off.approve((await off.calls.place(echoCall)).plan);
  assert.equal(((await off.calls.place(echoCall)) as { reason?: string }).reason, 'disabled');
  const strict = loopbackCalls();
  const real = { ...echoCall, to: '+12025550143' };
  strict.approve((await strict.calls.place(real)).plan);
  assert.equal(((await strict.calls.place(real)) as { reason?: string }).reason, 'not_allowlisted');
  assert.equal(off.usage.length + strict.usage.length, 0);
});

test('a call hangs up at its time limit and logs its duration', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { calls, approve, usage } = loopbackCalls();
  approve((await calls.place(echoCall)).plan);
  const placed = await calls.place(echoCall);
  assert.equal(placed.status, 'started');
  if (placed.status !== 'started') return;
  t.mock.timers.tick(2 * 60_000 - 1);
  assert.equal(placed.call.session.state(), 'answered');
  t.mock.timers.tick(1);
  assert.equal(await placed.call.ended, 'time_limit');
  assert.equal(placed.call.session.state(), 'ended');
  assert.equal(usage.length, 1);
  assert.equal(usage[0]!.durationMs, 2 * 60_000);
});

test('a stopped call hangs up and is logged as cancelled', async () => {
  const { calls, approve, usage } = loopbackCalls();
  approve((await calls.place(echoCall)).plan);
  const stop = new AbortController();
  const placed = await calls.place(echoCall, stop.signal);
  assert.equal(placed.status, 'started');
  if (placed.status !== 'started') return;
  stop.abort();
  assert.equal(await placed.call.ended, 'cancelled');
  assert.equal(placed.call.session.state(), 'ended');
  assert.equal(usage[0]!.status, 'cancelled');
});

function demoApp(
  enabled: boolean,
  review = answering({ topic: 'unknown', answer: null, factKeys: [] }),
) {
  const spoken: string[] = [];
  const app = Fastify();
  registerReceptionistDemo(app, {
    enabled,
    review,
    facts,
    speech: {
      configured: true,
      transcriptionConfigured: false,
      transcribe: async () => '',
      synthesize: async (text) => {
        spoken.push(text);
        return { bytes: Buffer.from('RIFF'), mimeType: 'audio/wav', fileName: 'reply.wav' };
      },
    },
  });
  return { app, spoken };
}

test('receptionist demo stays off unless enabled', async () => {
  const { app, spoken } = await demoApp(false);
  const view = await app.inject({ method: 'GET', url: '/api/receptionist-demo' });
  assert.equal(view.json().enabled, false);
  for (const url of ['/api/receptionist-demo/ask', '/api/receptionist-demo/speak']) {
    const response = await app.inject({ method: 'POST', url, payload: { text: 'Hello' } });
    assert.equal(response.statusCode, 404);
  }
  assert.deepEqual(spoken, []);
});

test('receptionist demo speaks only replies it gave', async () => {
  const { app, spoken } = await demoApp(true);
  const asked = await app.inject({
    method: 'POST',
    url: '/api/receptionist-demo/ask',
    payload: { text: 'Do you do braces?' },
  });
  const answer = asked.json();
  assert.equal(answer.handoff, true);
  const refused = await app.inject({
    method: 'POST',
    url: '/api/receptionist-demo/speak',
    payload: { text: 'Your appointment is free today.' },
  });
  assert.equal(refused.statusCode, 400);
  const played = await app.inject({
    method: 'POST',
    url: '/api/receptionist-demo/speak',
    payload: { text: answer.text },
  });
  assert.equal(played.statusCode, 200);
  assert.deepEqual(spoken, [answer.text]);
});
