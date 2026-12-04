export interface TaskBudgetLimits {
  toolCalls: number;
  minutes: number;
}

const defaults: TaskBudgetLimits = { toolCalls: 200, minutes: 60 };

function limit(value: string | undefined, fallback: number, name: string, most: number) {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > most)
    throw new Error(`${name} must be a whole number from 1 to ${most}.`);
  return parsed;
}

export function taskBudgetLimits(
  env: Record<string, string | undefined> = process.env,
): TaskBudgetLimits {
  return {
    toolCalls: limit(
      env.NOD_TASK_MAX_TOOL_CALLS,
      defaults.toolCalls,
      'NOD_TASK_MAX_TOOL_CALLS',
      10_000,
    ),
    minutes: limit(env.NOD_TASK_MAX_MINUTES, defaults.minutes, 'NOD_TASK_MAX_MINUTES', 1_440),
  };
}

export interface TaskBudget {
  spend(): void;
  exceeded(at?: number): string | undefined;
}

export function createTaskBudget(
  limits: TaskBudgetLimits,
  now: () => number = Date.now,
): TaskBudget {
  const startedAt = now();
  let calls = 0;
  return {
    spend() {
      calls += 1;
    },
    exceeded(at = now()) {
      if (calls >= limits.toolCalls)
        return `This task has used its ${limits.toolCalls} tool calls.`;
      const minutes = Math.floor((at - startedAt) / 60_000);
      if (minutes >= limits.minutes)
        return `This task has run for ${minutes} minutes, past its ${limits.minutes} minute budget.`;
      return undefined;
    },
  };
}
