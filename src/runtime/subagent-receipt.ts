import { isAbsolute, relative, resolve } from 'node:path';

export interface SubagentReceipt {
  status: 'done' | 'partial' | 'failed';
  files: string[];
  commands: string[];
  tests: Array<{ name: string; passed: boolean }>;
  result: string;
}

export type ReceiptCheck =
  | { accepted: true; receipt: SubagentReceipt }
  | { accepted: false; reason: string };

const statuses = new Set(['done', 'partial', 'failed']);
const maxItems = 50;
const maxTests = 100;
const maxResult = 4000;

export function receiptInstruction(childPath: string, sharedPath: string) {
  return `End your final answer with a receipt block, exactly in this form:\n\`\`\`receipt\n{"status":"done","files":[],"commands":[],"tests":[{"name":"test name","passed":true}],"result":"one line"}\n\`\`\`\nstatus is done, partial or failed. files lists only files you wrote, under ${childPath} or ${sharedPath}. commands lists only commands you ran, exactly as you ran them. tests lists only tests you ran, each with passed true or false. Use empty lists when you did none. Without a valid receipt the parent agent treats this part as not done.`;
}

function lastBlock(text: string) {
  let found: string | undefined;
  for (const match of text.matchAll(/```receipt[ \t]*\r?\n([\s\S]*?)\r?\n```/g)) found = match[1];
  return found;
}

const strings = (value: unknown, limit: number) =>
  Array.isArray(value) &&
  value.length <= limit &&
  value.every((item) => typeof item === 'string' && item.trim() !== '' && item.length <= 4000);

function inside(path: string, roots: readonly string[]) {
  return roots.some((root) => {
    const target = isAbsolute(path) ? resolve(path) : resolve(root, path);
    const offset = relative(resolve(root), target);
    return offset !== '' && !offset.startsWith('..') && !isAbsolute(offset);
  });
}

export function readReceipt(
  text: string,
  evidence: { roots: readonly string[]; commands: readonly string[] },
): ReceiptCheck {
  const raw = lastBlock(text);
  if (raw === undefined) return { accepted: false, reason: 'no receipt block' };
  let value: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return { accepted: false, reason: 'the receipt is not a JSON object' };
    value = parsed as Record<string, unknown>;
  } catch {
    return { accepted: false, reason: 'the receipt is not valid JSON' };
  }
  const extra = Object.keys(value).filter(
    (key) => !['status', 'files', 'commands', 'tests', 'result'].includes(key),
  );
  if (extra.length) return { accepted: false, reason: `unknown receipt field ${extra[0]}` };
  if (typeof value.status !== 'string' || !statuses.has(value.status))
    return { accepted: false, reason: 'status must be done, partial or failed' };
  if (!strings(value.files, maxItems))
    return { accepted: false, reason: 'files must be a list of paths' };
  if (!strings(value.commands, maxItems))
    return { accepted: false, reason: 'commands must be a list of commands' };
  if (
    !Array.isArray(value.tests) ||
    value.tests.length > maxTests ||
    !value.tests.every(
      (test: unknown) =>
        !!test &&
        typeof test === 'object' &&
        typeof (test as { name?: unknown }).name === 'string' &&
        (test as { name: string }).name.trim() !== '' &&
        typeof (test as { passed?: unknown }).passed === 'boolean' &&
        Object.keys(test).every((key) => key === 'name' || key === 'passed'),
    )
  )
    return { accepted: false, reason: 'tests must be a list of {name, passed}' };
  if (typeof value.result !== 'string' || !value.result.trim() || value.result.length > maxResult)
    return { accepted: false, reason: 'result must be a short non-empty text' };
  const receipt = value as unknown as SubagentReceipt;
  const outside = receipt.files.find((file) => !inside(file, evidence.roots));
  if (outside !== undefined)
    return { accepted: false, reason: `file ${outside} is outside the subagent folders` };
  const ran = new Set(evidence.commands.map((command) => command.trim()));
  const unrun = receipt.commands.find((command) => !ran.has(command.trim()));
  if (unrun !== undefined)
    return { accepted: false, reason: `command ${unrun} was not run by this subagent` };
  if (receipt.tests.length && !receipt.commands.length)
    return { accepted: false, reason: 'tests are listed but no command ran them' };
  if (receipt.status === 'done' && receipt.tests.some((test) => !test.passed))
    return { accepted: false, reason: 'status is done but a test failed' };
  return { accepted: true, receipt };
}

export function refusedAnswer(reason: string, answer: string) {
  return `Receipt refused: ${reason}. This part is not closed; treat what follows as unverified.\n\n${answer}`;
}
