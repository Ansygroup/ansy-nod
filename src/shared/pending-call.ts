import { isExternal, type StepKind } from './resume-plan.ts';

// A tool call a turn had in flight when it stopped.
// The stored status is what the turn knew before it stopped.
// A resumed turn can therefore decide without guessing what happened on the wire.
export type CallStatus = 'pending' | 'started' | 'done' | 'refused';

export interface PendingCall {
  id: string;
  tool: string;
  kind: StepKind;
  status: CallStatus;
}

export type CallDecision =
  | { kind: 'run' }
  | { kind: 'skip' }
  | { kind: 'ask'; reason: string }
  | { kind: 'refuse'; reason: string };

export function resumeCall(call: PendingCall): CallDecision {
  if (call.status === 'done') return { kind: 'skip' };
  if (call.status === 'refused')
    return { kind: 'refuse', reason: 'This call was refused before it ran. Ask again first.' };
  if (call.status === 'pending') return { kind: 'run' };
  if (isExternal(call.kind))
    return {
      kind: 'ask',
      reason: 'This call started before the turn stopped, so its result is unknown.',
    };
  if (call.kind === 'read') return { kind: 'run' };
  return {
    kind: 'refuse',
    reason:
      'This write started before the turn stopped. Check what landed before running it again.',
  };
}
