import type { Pool } from 'pg';
import { hardGates, protectsGate } from './gates.ts';
import {
  ownerOnlyBlocks,
  type ProjectBlockReason,
  type ProjectMemory,
  type ProjectMemoryEntry,
} from './project-memory.ts';
import { untrustedBlock } from '../shared/untrusted.ts';

export type ResumeMemory = Pick<ProjectMemory, 'write' | 'update' | 'read' | 'list' | 'projects'>;

export type ResumePick =
  { kind: 'item'; project: string; entry: ProjectMemoryEntry } | { kind: 'idle' };

export type StartOutcome =
  | { kind: 'started' }
  | { kind: 'running' }
  | { kind: 'paused'; reason: string }
  | { kind: 'done'; result: string }
  | { kind: 'dropped' }
  | { kind: 'blocked'; reason: ProjectBlockReason; note: string };

export type ResumeResult =
  | { kind: 'idle' }
  | { kind: 'paused'; reason: string }
  | { kind: 'started' | 'running'; project: string; entry: ProjectMemoryEntry };

export type Finished = { reflection: string; ideas?: Array<{ title: string; body?: string }> };

export type PublicIdea = { title: string; url: string };

export type ResumeTimers = {
  now: () => number;
  after: (run: () => void, ms: number) => () => void;
  every: (run: () => void, ms: number) => () => void;
};

const stuckTitle = 'Find another way: ';
const maxSteps = 100;
const defaultIntervalMin = 5;

const realTimers: ResumeTimers = {
  now: () => Date.now(),
  after(run, ms) {
    const timer = setTimeout(run, ms);
    timer.unref();
    return () => clearTimeout(timer);
  },
  every(run, ms) {
    const timer = setInterval(run, ms);
    timer.unref();
    return () => clearInterval(timer);
  },
};

export function resumeIntervalMinutes(raw: string | undefined) {
  const value = Number(raw);
  return raw?.trim() && Number.isInteger(value) && value >= 1 && value <= 60
    ? value
    : defaultIntervalMin;
}

function group(entry: ProjectMemoryEntry, now: number) {
  if (entry.kind !== 'task' && entry.kind !== 'idea') return undefined;
  if (entry.status === 'in_progress') return 0;
  if (entry.status !== 'open') return undefined;
  if (entry.wakeAt && Date.parse(entry.wakeAt) > now) return undefined;
  return entry.kind === 'task' ? 1 : 2;
}

function order(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

type Ranked = { rank: number; project: string; entry: ProjectMemoryEntry };

function compare(a: Ranked, b: Ranked) {
  return (
    a.rank - b.rank ||
    b.entry.priority - a.entry.priority ||
    Date.parse(a.entry.createdAt) - Date.parse(b.entry.createdAt) ||
    order(a.project, b.project) ||
    order(a.entry.id, b.entry.id)
  );
}

export function nextProjectItem(
  entries: Readonly<Record<string, readonly ProjectMemoryEntry[]>>,
  now = Date.now(),
): ResumePick {
  let best: Ranked | undefined;
  for (const project of Object.keys(entries).sort(order))
    for (const entry of entries[project] ?? []) {
      const rank = group(entry, now);
      if (rank === undefined) continue;
      const candidate = { rank, project, entry };
      if (!best || compare(candidate, best) < 0) best = candidate;
    }
  return best ? { kind: 'item', project: best.project, entry: best.entry } : { kind: 'idle' };
}

export function nextWake(
  entries: Readonly<Record<string, readonly ProjectMemoryEntry[]>>,
  now = Date.now(),
) {
  let earliest: number | undefined;
  for (const list of Object.values(entries))
    for (const entry of list) {
      if (entry.kind !== 'task' && entry.kind !== 'idea') continue;
      if (entry.status !== 'open' || !entry.wakeAt) continue;
      const at = Date.parse(entry.wakeAt);
      if (at > now && (earliest === undefined || at < earliest)) earliest = at;
    }
  return earliest;
}

const trivialWords = new Set(
  'about after again also among because been before being best between both could does doing done during each even every from have having here into just like made make many more most much must need only other over same should some such than that their them then there these they this those through under until using very want ways were what when where which while will with within without would your'.split(
    ' ',
  ),
);

function words(value: string) {
  return (
    value
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  ).filter((word) => [...word].length >= 4 && !trivialWords.has(word));
}

export function publicQueryCheck(
  query: string,
  memoryTexts: readonly string[],
  consented = false,
): { allowed: true } | { allowed: false; reason: string } {
  const text = query.trim();
  if (!text || text.length > 200 || /[\r\n]/.test(text))
    return { allowed: false, reason: 'A public lookup takes one short line of text.' };
  const gate = hardGates('public_search', { query: text })[0];
  if (gate) return { allowed: false, reason: gate.reason };
  if (consented) return { allowed: true };
  const known = new Set(memoryTexts.flatMap(words));
  const shared = words(text).filter((word) => known.has(word));
  if (shared.length)
    return {
      allowed: false,
      reason: `The query repeats words from the project memory (${shared.length}). It needs the owner's consent for this exact query.`,
    };
  return { allowed: true };
}

export function ideasFrom(result: string) {
  return [...result.matchAll(/^\s*(?:[-*]\s*)?next idea:\s*(.+)$/gim)]
    .map((match) => match[1]!.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 3)
    .map((title) => ({ title }));
}

export function blockReason(result: string): ProjectBlockReason {
  const match = /^\s*blocked:\s*(approval|money|secret|failed)\b/i.exec(result);
  return (match?.[1]?.toLowerCase() as ProjectBlockReason | undefined) ?? 'failed';
}

export type TaskState = {
  state: 'open' | 'done' | 'cancelled';
  result: string;
  waiting: boolean;
  active: boolean;
  failed: boolean;
};

export function startDecision(input: {
  task?: TaskState;
  activeTurn: boolean;
  attempts: number;
  paused?: string;
  maxAttempts?: number;
}): StartOutcome | { kind: 'enqueue'; attempt: number } {
  const { task } = input;
  if (task) {
    if (task.state === 'done') return { kind: 'done', result: task.result };
    if (task.state === 'cancelled') {
      if (!task.result.trim()) return { kind: 'dropped' };
      return { kind: 'blocked', reason: blockReason(task.result), note: task.result };
    }
    if (task.waiting)
      return { kind: 'blocked', reason: 'approval', note: 'The task waits for the owner.' };
    if (task.failed && !task.active)
      return { kind: 'blocked', reason: 'failed', note: 'The task turn failed.' };
    return { kind: 'running' };
  }
  if (input.activeTurn) return { kind: 'running' };
  if (input.paused) return { kind: 'paused', reason: input.paused };
  if (input.attempts >= (input.maxAttempts ?? 3))
    return {
      kind: 'blocked',
      reason: 'failed',
      note: `The resume turn ended ${input.attempts} times without starting a task.`,
    };
  return { kind: 'enqueue', attempt: input.attempts + 1 };
}

export function resumeKey(project: string, entry: ProjectMemoryEntry) {
  return `project:${project}:${entry.id}`;
}

export function resumePrompt(project: string, entry: ProjectMemoryEntry) {
  const item = `${entry.title}\n\n${entry.body}`.trim();
  return [
    `Resume work from Mute's project memory. Project: ${project}. Item: ${entry.kind}.`,
    entry.source?.startsWith('public:') ? untrustedBlock(entry.source, item) : item,
    `Start exactly one task for it with key ${resumeKey(project, entry)}. Put everything the task needs in its brief.`,
    'When the task is done, finish it with a short reflection as the result: what worked, what failed, and up to three lines that start with "Next idea:" for the next improvements.',
    'If only the owner can unblock it, finish it as cancelled with a result that starts with "Blocked: approval", "Blocked: money" or "Blocked: secret". If it failed for another reason, start the result with "Blocked: failed".',
    "Never spend money, publish, or send the owner's or the project's data outside Mute.",
  ].join('\n\n');
}

export function createResumeStarter(options: {
  pool: Pool;
  ownerId: string;
  paused: () => Promise<string | undefined>;
  enqueue: (prompt: string, sourceId: string) => Promise<unknown>;
}) {
  const { pool, ownerId } = options;

  async function task(key: string): Promise<TaskState | undefined> {
    const suffix = `:${key}`;
    return (
      await pool.query<TaskState>(
        `SELECT t.state,t.result,
           EXISTS(SELECT 1 FROM turns u WHERE u.owner_id=t.owner_id AND u.session_id=t.session_id AND u.status='waiting') AS waiting,
           EXISTS(SELECT 1 FROM turns u WHERE u.owner_id=t.owner_id AND u.session_id=t.session_id AND u.status IN ('queued','running')) AS active,
           EXISTS(SELECT 1 FROM turns u WHERE u.owner_id=t.owner_id AND u.session_id=t.session_id AND u.status='failed') AS failed
         FROM tasks t WHERE t.owner_id=$1 AND right(t.activity_key,$3)=$2
         ORDER BY t.created_at DESC,t.id LIMIT 1`,
        [ownerId, suffix, suffix.length],
      )
    ).rows[0];
  }

  async function check(
    project: string,
    entry: ProjectMemoryEntry,
  ): Promise<StartOutcome | undefined> {
    const state = await task(resumeKey(project, entry));
    if (!state) return undefined;
    const decision = startDecision({ task: state, activeTurn: false, attempts: 0 });
    return decision.kind === 'enqueue' ? undefined : decision;
  }

  async function start(project: string, entry: ProjectMemoryEntry): Promise<StartOutcome> {
    const key = resumeKey(project, entry);
    const prefix = `proactivity:${key}:`;
    const state = await task(key);
    const turns = state
      ? { attempts: 0, active: false }
      : (
          await pool.query<{ attempts: number; active: boolean }>(
            `SELECT count(*)::int AS attempts,COALESCE(bool_or(status IN ('queued','running','waiting')),false) AS active
             FROM turns WHERE owner_id=$1 AND left(source_id,$3)=$2`,
            [ownerId, prefix, prefix.length],
          )
        ).rows[0]!;
    const decision = startDecision({
      task: state,
      activeTurn: turns.active,
      attempts: turns.attempts,
      paused: state || turns.active ? undefined : await options.paused(),
    });
    if (decision.kind !== 'enqueue') return decision;
    await options.enqueue(resumePrompt(project, entry), `${prefix}${decision.attempt}`);
    return { kind: 'started' };
  }

  return { start, check };
}

export function createIdeaSeeker(options: {
  memory: ResumeMemory;
  lookup?: (query: string) => Promise<PublicIdea[]>;
  publicQuery?: (project: string, entry: ProjectMemoryEntry) => string | undefined;
  consent?: (query: string) => boolean;
  log?: (event: string, error: unknown) => void;
}) {
  const { memory } = options;
  const log = options.log ?? (() => {});

  async function texts(project: string) {
    return (await memory.list(project, { limit: 1000 })).map(
      (entry) => `${entry.title}\n${entry.body}`,
    );
  }

  return async function seekIdeas(project: string, entry: ProjectMemoryEntry, note: string) {
    const ideas = await memory.list(project, { kind: 'idea', limit: 1000 });
    const ownAgent =
      !(entry.source === 'own-agent' && entry.title.startsWith(stuckTitle)) &&
      !ideas.some((idea) => idea.refId === entry.id && idea.title.startsWith(stuckTitle));
    if (ownAgent)
      await memory.write(project, {
        kind: 'idea',
        title: `${stuckTitle}${entry.title}`.slice(0, 200),
        body: `The earlier attempt did not finish: ${note}\n\nRead this project's reflections and propose a different approach.`.slice(
          0,
          20_000,
        ),
        priority: entry.priority,
        source: 'own-agent',
        refId: entry.id,
      });
    const query = options.lookup && options.publicQuery?.(project, entry);
    if (!options.lookup || !query) return;
    const verdict = publicQueryCheck(
      query,
      await texts(project),
      options.consent?.(query) === true,
    );
    if (!verdict.allowed) {
      log('project_resume_public_refused', new Error(verdict.reason));
      return;
    }
    const found = await options.lookup(query).catch((error: unknown) => {
      log('project_resume_public_lookup', error);
      return [];
    });
    for (const idea of found.slice(0, 3)) {
      const title = idea.title.trim().slice(0, 200);
      const source = `public:${idea.url}`;
      if (!title || source.length > 200 || !/^public:https?:\/\//.test(source)) continue;
      if (protectsGate(`project-memory/${project}`, title)) continue;
      await memory.write(project, {
        kind: 'idea',
        title,
        body: `Public source: ${idea.url}`,
        priority: entry.priority - 1,
        source,
        refId: entry.id,
      });
    }
  };
}

export function createProjectResume(options: {
  memory: ResumeMemory;
  start: (project: string, entry: ProjectMemoryEntry) => Promise<StartOutcome>;
  check?: (project: string, entry: ProjectMemoryEntry) => Promise<StartOutcome | undefined>;
  seekIdeas?: (project: string, entry: ProjectMemoryEntry, note: string) => Promise<void>;
  evaluate?: (input: {
    outcome: 'worked' | 'failed';
    summary: string;
    evidence: string[];
  }) => Promise<unknown>;
  log?: (event: string, error: unknown) => void;
  tickMs?: number;
  timers?: ResumeTimers;
}) {
  const { memory } = options;
  const log = options.log ?? (() => {});
  const timers = options.timers ?? realTimers;
  const tickMs =
    options.tickMs ?? resumeIntervalMinutes(process.env.NOD_PROJECT_RESUME_INTERVAL_MIN) * 60_000;
  let chain: Promise<ResumeResult> = Promise.resolve({ kind: 'idle' });
  let queued: Promise<ResumeResult> | undefined;
  let latest: Record<string, ProjectMemoryEntry[]> = {};
  let running = false;
  let cancelWake: (() => void) | undefined;

  async function load() {
    const entries: Record<string, ProjectMemoryEntry[]> = {};
    for (const project of await memory.projects())
      entries[project] = [
        ...(await memory.list(project, { kind: 'task', limit: 1000 })),
        ...(await memory.list(project, { kind: 'idea', limit: 1000 })),
      ];
    return entries;
  }

  async function evaluate(
    outcome: 'worked' | 'failed',
    summary: string,
    project: string,
    id: string,
  ) {
    if (!options.evaluate) return;
    await options
      .evaluate({
        outcome,
        summary: summary.trim().slice(0, 2000) || outcome,
        evidence: [`project-memory:${project}:${id}`],
      })
      .catch((error: unknown) => log('project_resume_evaluate', error));
  }

  async function recordFinished(project: string, id: string, done: Finished) {
    const entry = await memory.read(project, id);
    if (!entry) return;
    await memory.update(project, id, { status: 'done' });
    const reflection = done.reflection.trim() || 'Finished without a note.';
    await memory.write(project, {
      kind: 'reflection',
      title: `Reflection: ${entry.title}`.slice(0, 200),
      body: reflection.slice(0, 20_000),
      source: 'project-resume',
      refId: id,
    });
    for (const idea of (done.ideas ?? []).slice(0, 5)) {
      const title = idea.title.trim().slice(0, 200);
      const body = (idea.body ?? '').slice(0, 20_000);
      if (!title || protectsGate(`project-memory/${project}`, `${title}\n${body}`)) continue;
      await memory.write(project, {
        kind: 'idea',
        title,
        body,
        priority: entry.priority,
        source: 'own-agent',
        refId: id,
      });
    }
    await evaluate('worked', reflection, project, id);
  }

  async function recordBlocked(project: string, id: string, reason: ProjectBlockReason, note = '') {
    const entry = await memory.read(project, id);
    if (!entry) return;
    await memory.update(project, id, { status: 'blocked', blockedBy: reason });
    if (reason !== 'failed') return;
    await memory.write(project, {
      kind: 'reflection',
      title: `Reflection: ${entry.title}`.slice(0, 200),
      body: (note.trim() || 'The attempt failed.').slice(0, 20_000),
      source: 'project-resume',
      refId: id,
    });
    await evaluate('failed', note, project, id);
    await options.seekIdeas?.(project, entry, note).catch((error: unknown) => {
      log('project_resume_seek_ideas', error);
    });
  }

  async function apply(project: string, entry: ProjectMemoryEntry, outcome: StartOutcome) {
    if (outcome.kind === 'done')
      await recordFinished(project, entry.id, {
        reflection: outcome.result,
        ideas: ideasFrom(outcome.result),
      });
    else if (outcome.kind === 'dropped')
      await memory.update(project, entry.id, { status: 'dropped' });
    else if (outcome.kind === 'blocked')
      await recordBlocked(project, entry.id, outcome.reason, outcome.note);
  }

  async function reconcile(entries: Record<string, ProjectMemoryEntry[]>) {
    if (!options.check) return;
    for (const [project, list] of Object.entries(entries))
      for (const entry of list) {
        if (entry.status !== 'blocked') continue;
        if (!(ownerOnlyBlocks as readonly string[]).includes(entry.blockedBy ?? '')) continue;
        const outcome = await options.check(project, entry);
        if (!outcome || (outcome.kind === 'blocked' && outcome.reason === entry.blockedBy))
          continue;
        if (outcome.kind === 'running')
          await memory.update(project, entry.id, { status: 'in_progress' });
        else await apply(project, entry, outcome);
      }
  }

  async function run(): Promise<ResumeResult> {
    await reconcile(await load());
    for (let step = 0; step < maxSteps; step++) {
      latest = await load();
      const next = nextProjectItem(latest, timers.now());
      if (next.kind === 'idle') return { kind: 'idle' };
      const { project, entry } = next;
      const outcome = await options.start(project, entry);
      if (outcome.kind === 'paused') return outcome;
      if (outcome.kind === 'started' || outcome.kind === 'running') {
        const current =
          entry.status === 'in_progress'
            ? entry
            : ((await memory.update(project, entry.id, { status: 'in_progress' })) ?? entry);
        return { kind: outcome.kind, project, entry: current };
      }
      await apply(project, entry, outcome);
    }
    return { kind: 'idle' };
  }

  function settle() {
    queued ??= chain
      .catch(() => ({ kind: 'idle' }) as const)
      .then(() => {
        queued = undefined;
        return run();
      })
      .then((result) => {
        arm();
        return result;
      });
    chain = queued;
    return queued.catch((error: unknown): ResumeResult => {
      log('project_resume', error);
      return { kind: 'idle' };
    });
  }

  function arm() {
    cancelWake?.();
    cancelWake = undefined;
    if (!running) return;
    const now = timers.now();
    const at = nextWake(latest, now);
    if (at === undefined) return;
    cancelWake = timers.after(
      () => {
        cancelWake = undefined;
        void settle();
      },
      Math.min(tickMs, at - now),
    );
  }

  async function finished(project: string, id: string, done: Finished) {
    await recordFinished(project, id, done);
    return settle();
  }

  async function blocked(project: string, id: string, reason: ProjectBlockReason, note = '') {
    await recordBlocked(project, id, reason, note);
    return settle();
  }

  function begin(signal: AbortSignal) {
    if (signal.aborted) return;
    running = true;
    void settle();
    const stop = timers.every(() => void settle(), tickMs);
    signal.addEventListener(
      'abort',
      () => {
        running = false;
        stop();
        cancelWake?.();
        cancelWake = undefined;
      },
      { once: true },
    );
  }

  return { boot: settle, settle, finished, blocked, begin };
}
