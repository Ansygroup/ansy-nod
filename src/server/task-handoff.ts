import type { Pool } from 'pg';
import { z } from 'zod';
import { protectsGate } from './gates.ts';
import type { ProjectMemory } from './project-memory.ts';

const line = z.string().trim().min(1).max(200);
const lines = z.array(line).max(20);

export const taskHandoff = z
  .object({
    goal: z.string().trim().min(1).max(500).optional(),
    done: lines.optional(),
    open: lines.optional(),
    decisions: lines.optional(),
    ids: lines.optional(),
  })
  .strict();

export type TaskHandoffInput = z.infer<typeof taskHandoff>;

export function projectOfKey(key: string | null | undefined) {
  const match = /(?:^|:)project:([a-z0-9][a-z0-9-]{0,62}):([0-9a-f-]{36})$/.exec(key ?? '');
  return match ? { project: match[1]!, id: match[2]! } : undefined;
}

export async function recordHandoff(
  memory: Pick<ProjectMemory, 'read' | 'list' | 'write'>,
  activityKey: string | null | undefined,
  raw: unknown,
) {
  const target = projectOfKey(activityKey);
  const parsed = taskHandoff.safeParse(raw);
  if (!target || !parsed.success) return 0;
  const handoff = parsed.data;
  const item = await memory.read(target.project, target.id);
  if (!item) return 0;
  const existing = await memory.list(target.project, { limit: 1000 });
  if (existing.some((entry) => entry.source === 'handoff' && entry.refId === item.id)) return 0;
  const writes = [
    ...(handoff.decisions ?? []).map((title) => ({ kind: 'decision' as const, title })),
    ...(handoff.open ?? []).map((title) => ({
      kind: 'task' as const,
      title,
      priority: item.priority,
    })),
  ];
  let written = 0;
  for (const write of writes) {
    if (protectsGate(`project-memory/${target.project}`, write.title)) continue;
    await memory.write(target.project, { ...write, source: 'handoff', refId: item.id });
    written++;
  }
  return written;
}

export async function recordTaskHandoff(
  pool: Pick<Pool, 'query'>,
  ownerId: string,
  memory: Pick<ProjectMemory, 'read' | 'list' | 'write'>,
  taskId: string,
) {
  const row = (
    await pool.query<{ activity_key: string | null; handoff: unknown }>(
      'SELECT activity_key,handoff_brief AS handoff FROM tasks WHERE id=$1 AND owner_id=$2',
      [taskId, ownerId],
    )
  ).rows[0];
  return row ? recordHandoff(memory, row.activity_key, row.handoff) : 0;
}
