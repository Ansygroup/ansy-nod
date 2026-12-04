export type ToolBudgetClass = 'read' | 'write' | 'heavy' | 'waits';

export interface ToolBudgetConfig {
  read: number;
  write: number;
  heavy: number;
  tools: Record<string, number>;
}

export interface ToolBudgetResult {
  tool: string;
  budgetClass: ToolBudgetClass;
  durationMs: number;
  limitMs: number | null;
  pass: boolean | null;
  overByMs: number;
}

export const defaultToolBudgets: ToolBudgetConfig = {
  read: 30_000,
  write: 120_000,
  heavy: 180_000,
  tools: {},
};

export const toolBudgetClasses: Readonly<Record<string, ToolBudgetClass>> = {
  memory: 'read',
  project_memory: 'read',
  skills: 'read',
  read_source: 'read',
  nod: 'read',
  react_to_message: 'read',
  get_search_content: 'read',
  apps: 'write',
  browser: 'write',
  files: 'write',
  flights: 'write',
  manage_apps: 'write',
  proactive_issue: 'write',
  self_improve: 'write',
  send_message: 'write',
  share_file: 'write',
  task: 'write',
  web_search: 'write',
  fetch_content: 'write',
  source_check: 'write',
  bash: 'heavy',
  browser_run: 'heavy',
  code_graph: 'heavy',
  codemode: 'heavy',
  computer: 'heavy',
  create_audio: 'heavy',
  delegate: 'heavy',
  ask_user: 'waits',
  pay: 'waits',
  sign_in: 'waits',
};

export function toolBudgetClass(tool: string): ToolBudgetClass {
  return toolBudgetClasses[tool] ?? 'write';
}

const seconds = (value: string | undefined) => {
  if (value === undefined || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 1000) : undefined;
};

export function toolBudgetConfig(env: Record<string, string | undefined>): ToolBudgetConfig {
  const tools: Record<string, number> = {};
  for (const pair of (env.NOD_TOOL_BUDGET_TOOLS ?? '').split(',')) {
    const [name, value] = pair.split('=').map((part) => part.trim());
    const limit = seconds(value);
    if (name && /^[a-z][a-z0-9_]*$/.test(name) && limit !== undefined) tools[name] = limit;
  }
  return {
    read: seconds(env.NOD_TOOL_BUDGET_READ_S) ?? defaultToolBudgets.read,
    write: seconds(env.NOD_TOOL_BUDGET_WRITE_S) ?? defaultToolBudgets.write,
    heavy: seconds(env.NOD_TOOL_BUDGET_HEAVY_S) ?? defaultToolBudgets.heavy,
    tools,
  };
}

export function judgeToolBudget(
  tool: string,
  durationMs: number,
  config: ToolBudgetConfig = defaultToolBudgets,
): ToolBudgetResult {
  const budgetClass = toolBudgetClass(tool);
  const limitMs =
    config.tools[tool] ?? (budgetClass === 'waits' ? null : config[budgetClass]);
  const pass = limitMs === null ? null : durationMs <= limitMs;
  return {
    tool,
    budgetClass,
    durationMs,
    limitMs,
    pass,
    overByMs: limitMs === null || pass ? 0 : Math.round(durationMs - limitMs),
  };
}
