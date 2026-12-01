import {
  MAX_EXTRA_ROUNDS,
  CANNOT_VERIFY_REPLY,
  verifyReply,
  type ToolResult,
} from './verify-reply.ts';

export class ReplyNotVerified extends Error {
  constructor(readonly feedback: string) {
    super(feedback);
    this.name = 'ReplyNotVerified';
  }
}

export const RECORD_LIMIT_CHARS = 65_536;

export function createReplyGate(maxExtraRounds = MAX_EXTRA_ROUNDS) {
  const results: ToolResult[] = [];
  let rounds = 0;
  return {
    record(tool: string, output: unknown) {
      if (output instanceof Uint8Array)
        output = new TextDecoder('utf-8', { fatal: false }).decode(
          output.subarray(0, RECORD_LIMIT_CHARS),
        );
      if (typeof output === 'string' && output.length > RECORD_LIMIT_CHARS)
        output = output.slice(0, RECORD_LIMIT_CHARS);
      results.push({ tool, output });
    },
    check(text: string, plain: boolean, retryable = false): string {
      if (!plain || !text.trim()) return text;
      const result = verifyReply({
        toolResults: results,
        draft: text,
        extraRoundsUsed: retryable ? rounds : maxExtraRounds,
        maxExtraRounds,
      });
      if (result.action === 'send') return text;
      if (result.action === 'retry' && retryable) {
        rounds++;
        throw new ReplyNotVerified(result.feedback ?? 'The reply does not match the tool result.');
      }
      return result.replacementReply ?? CANNOT_VERIFY_REPLY;
    },
    get rounds() {
      return rounds;
    },
  };
}
