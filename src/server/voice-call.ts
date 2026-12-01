import { createHash } from 'node:crypto';
import { z } from 'zod';
import { callDisclosureLine, hardGates, type GateHit } from './gates.ts';

export const voiceCallRequest = z
  .object({
    to: z
      .string()
      .trim()
      .regex(/^\+[1-9]\d{6,14}$/),
    purpose: z.string().trim().min(1).max(500),
    script: z.string().trim().min(1).max(4000),
    language: z.enum(['en', 'ar']).default('en'),
    maxMinutes: z.number().int().min(1).max(30).default(5),
    record: z.boolean().default(false),
  })
  .strict();

export type VoiceCallRequest = z.infer<typeof voiceCallRequest>;

export interface VoiceCallPlan {
  to: string;
  purpose: string;
  opening: string;
  script: string;
  language: 'en' | 'ar';
  maxMinutes: number;
  record: boolean;
}

export interface VoiceCallProvider {
  start(plan: Readonly<VoiceCallPlan>, signal?: AbortSignal): Promise<{ callId: string }>;
}

export function voiceCallPlan(raw: unknown): VoiceCallPlan {
  const request = voiceCallRequest.parse(raw);
  return Object.freeze({
    to: request.to,
    purpose: request.purpose,
    opening: callDisclosureLine[request.language],
    script: request.script,
    language: request.language,
    maxMinutes: request.maxMinutes,
    record: request.record,
  });
}

export function voiceCallDigest(plan: VoiceCallPlan) {
  return createHash('sha256').update(JSON.stringify(plan)).digest('hex');
}

export function createVoiceCalls(options: {
  provider?: VoiceCallProvider;
  approved(digest: string, plan: Readonly<VoiceCallPlan>): Promise<boolean>;
}) {
  async function place(
    raw: unknown,
    signal?: AbortSignal,
  ): Promise<
    | { status: 'needs_approval'; digest: string; plan: VoiceCallPlan; gates: GateHit[] }
    | { status: 'unavailable'; plan: VoiceCallPlan }
    | { status: 'started'; callId: string; plan: VoiceCallPlan }
  > {
    const plan = voiceCallPlan(raw);
    const digest = voiceCallDigest(plan);
    const gates = hardGates('NOD_voice_call', { ...plan });
    if (!(await options.approved(digest, plan)))
      return { status: 'needs_approval', digest, plan, gates };
    if (!options.provider) return { status: 'unavailable', plan };
    if (plan.opening !== callDisclosureLine[plan.language])
      throw new Error('The call must open with the AI disclosure line.');
    const { callId } = await options.provider.start(plan, signal);
    return { status: 'started', callId, plan };
  }
  return { place };
}
