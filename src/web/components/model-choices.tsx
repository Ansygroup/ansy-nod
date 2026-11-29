import { Fragment } from 'react';
import type { Schedule, Task } from '../../shared/contracts';
import {
  canReuseWorkCost,
  repriceUsd,
  routeModel,
  type ModelLane,
  type ModelSelection,
  type ModelsResponse,
  type WorkKind,
  type WorkUsage,
  type WorkUsageResponse,
} from '../../shared/models';
import { useModels } from '../hooks/use-models';
import { usePageData } from '../hooks/use-page-data';
import { api, errorMessage } from '../lib/api';
import { money } from '../lib/money';
import { pageDataCache } from '../lib/page-data-cache';
import { schedulesPath } from '../lib/schedule-reconciliation';
import { ModelPicker, type ModelTarget } from './models';
import { tx, t, tf } from '../lib/i18n';

const workUsagePath = '/api/usage/work';
const kindNames: Record<WorkKind, string> = {
  chat: t('chat'),
  schedule: t('schedules'),
  background: t('Nod’s own work'),
};

function modelOf(data: ModelsResponse, choice: ModelSelection | null | undefined) {
  return data.connections
    .find((item) => item.id === choice?.connectionId)
    ?.models.find((item) => item.id === choice?.modelId);
}

const unavailableLabel = t('an unavailable model');

function kept(data: ModelsResponse, choice: ModelSelection | null | undefined) {
  return choice && data.connections.some((item) => item.id === choice.connectionId) ? choice : null;
}

function same(a: ModelSelection | null | undefined, b: ModelSelection | null | undefined) {
  return (
    a?.connectionId === b?.connectionId && a?.modelId === b?.modelId && a?.effort === b?.effort
  );
}

async function saved<T>(path: string, body: unknown, update: (value: T) => void) {
  try {
    update(await api<T>(path, { method: 'PUT', body: JSON.stringify(body) }));
    void pageDataCache.refresh(workUsagePath, true);
    return true as const;
  } catch (cause) {
    return errorMessage(cause);
  }
}

function laneTarget(
  data: ModelsResponse,
  lane: ModelLane,
  usage: WorkUsage | undefined,
): ModelTarget {
  const value = data.routes?.[lane] ?? null;
  return {
    title:
      lane === 'schedule' ? t('Model for schedules') : t('Model for work Nod starts on its own'),
    value: value === 'light' ? value : kept(data, value),
    defaults: [
      { value: null, label: t('The same model'), model: data.selection },
      ...(data.light
        ? [{ value: 'light' as const, label: t('The light model'), model: data.light }]
        : []),
    ],
    usage,
    save: (route) =>
      saved<ModelsResponse>('/api/models/routes', { lane, route }, (result) =>
        pageDataCache.update('/api/models', () => result),
      ),
  };
}

function backupTarget(data: ModelsResponse, index: number): ModelTarget {
  const list = data.backups ?? [];
  return {
    title: index < list.length ? tf('Backup model {0}', index + 1) : t('Add a backup model'),
    value: list[index] ?? null,
    defaults: index < list.length ? [{ value: null, label: t('No backup'), model: null }] : [],
    save: (choice) => {
      const next = [...list];
      if (choice && choice !== 'light') next[index] = choice;
      else next.splice(index, 1);
      return saved<ModelsResponse>('/api/models/backups', { backups: next }, (result) =>
        pageDataCache.update('/api/models', () => result),
      );
    },
  };
}

function scheduleTarget(
  data: ModelsResponse,
  schedule: Schedule,
  usage: WorkUsage | undefined,
): ModelTarget {
  return {
    title: tf('Model for {0}', schedule.title),
    value: kept(data, schedule.model),
    defaults: [
      {
        value: null,
        label: t('Same as schedules'),
        model: routeModel(data, 'schedule')?.selection ?? null,
      },
    ],
    usage,
    save: (model) =>
      saved<Schedule>(
        `${schedulesPath}/${encodeURIComponent(schedule.id)}/model`,
        { model },
        (result) =>
          pageDataCache.update<Schedule[]>(
            schedulesPath,
            (items) => items?.map((item) => (item.id === result.id ? result : item)) ?? items,
          ),
      ),
  };
}

function taskTarget(
  data: ModelsResponse,
  task: Task & { work: WorkKind },
  usage: WorkUsage | undefined,
): ModelTarget {
  return {
    title: tf('Model for {0}', task.title),
    value: kept(data, task.model),
    defaults: [
      {
        value: null,
        label: task.scheduleModel
          ? t('Same as its schedule')
          : tf('Same as {0}', kindNames[task.work]),
        model: routeModel(data, task.work, { schedule: task.scheduleModel })?.selection ?? null,
      },
    ],
    usage,
    save: (model) =>
      saved<Task>(`/api/tasks/${encodeURIComponent(task.id)}/model`, { model }, (result) =>
        pageDataCache.update<Task[]>(
          '/api/tasks',
          (items) => items?.map((item) => (item.id === result.id ? result : item)) ?? items,
        ),
      ),
  };
}

function estimate(
  data: ModelsResponse,
  parts: Array<{ usage: WorkUsage | undefined; model: ModelSelection | null | undefined }>,
) {
  let recorded = 0;
  let projected = 0;
  const unpriced = new Set<string>();
  for (const { usage, model } of parts) {
    const spent = usage ? usage.agentUsd + usage.otherUsd : 0;
    if (!usage || spent <= 0) continue;
    recorded += spent;
    const choice = modelOf(data, model);
    if (choice && canReuseWorkCost(usage, choice.id, choice.pricing)) {
      projected += spent;
      continue;
    }
    const value = choice && repriceUsd(usage, choice.pricing, choice.audio);
    if (value === null || value === undefined) unpriced.add(choice?.name ?? unavailableLabel);
    else projected += value;
  }
  return { recorded, projected, unpriced: [...unpriced] };
}

export function ModelSentences() {
  const models = useModels();
  const usage = usePageData<WorkUsageResponse>(workUsagePath);
  const schedules = usePageData<Schedule[]>(schedulesPath);
  const tasks = usePageData<Task[]>('/api/tasks');
  const data = models.data;
  if (!data) return null;
  const chat = modelOf(data, data.selection);
  const backups = data.backups ?? [];
  const lane = (kind: ModelLane) => {
    const value = data.routes?.[kind];
    const light = value === 'light' && data.light && modelOf(data, data.light);
    const own = value === 'light' ? null : kept(data, value);
    return (
      <>
        <ModelPicker
          appearance="statement"
          manageConnections={false}
          target={laneTarget(data, kind, usage.data?.lanes[kind])}
          label={
            light
              ? t('the light model')
              : own
                ? (modelOf(data, own)?.name ?? unavailableLabel)
                : t('the same model')
          }
        />
        {light ? `, ${light.name}` : ''}
      </>
    );
  };
  const ownSchedules = (schedules.data ?? []).filter(
    (schedule) =>
      kept(data, schedule.model) &&
      !same(
        routeModel(data, 'schedule', { schedule: schedule.model })?.selection,
        routeModel(data, 'schedule')?.selection,
      ),
  );
  const ownTasks = (tasks.data ?? []).filter(
    (task): task is Task & { work: WorkKind } =>
      Boolean(task.work && kept(data, task.model)) &&
      !task.closedAt &&
      !same(task.model, routeModel(data, task.work!, { schedule: task.scheduleModel })?.selection),
  );
  const work = usage.data;
  const price =
    work &&
    estimate(data, [
      { usage: work.lanes.chat, model: data.selection },
      { usage: work.lanes.schedule, model: routeModel(data, 'schedule')?.selection },
      { usage: work.lanes.background, model: routeModel(data, 'background')?.selection },
      ...(work.own ?? []).map(({ kind, task, schedule, ...usage }) => ({
        usage,
        model: routeModel(data, kind, { task, schedule })?.selection,
      })),
    ]);
  return (
    <section className="model-current-section" aria-label={t('Your models')}>
      <div className="statement-summary model-sentences">
        <p>
          {tx(
            'When you talk to Nod, it uses {0}.',
            <ModelPicker
              appearance="statement"
              manageConnections={false}
              usage={work?.lanes.chat}
              label={chat?.name ?? t('no model yet')}
            />,
          )}
        </p>
        {chat && (
          <p>
            {tx(
              'If it’s busy or unavailable, Nod tries {0}.',
              backups.length
                ? backups.map((choice, index) => (
                    <Fragment key={index}>
                      {index ? t(', then ') : ''}
                      <ModelPicker
                        appearance="statement"
                        manageConnections={false}
                        target={backupTarget(data, index)}
                        label={`${modelOf(data, choice)?.name ?? unavailableLabel}${
                          choice.connectionId === data.selection?.connectionId &&
                          choice.modelId === data.selection?.modelId
                            ? t(' (already your chat model)')
                            : ''
                        }`}
                      />
                    </Fragment>
                  ))
                : 'no other model',
            )}
          </p>
        )}
        <p>{tx('Schedules use {0}.', lane('schedule'))}</p>
        <p>{tx('Work Nod starts on its own uses {0}.', lane('background'))}</p>
        {ownSchedules.map((schedule) => (
          <p key={schedule.id}>
            {tx(
              '{0} uses {1}.',
              schedule.title,
              <ModelPicker
                appearance="statement"
                manageConnections={false}
                target={scheduleTarget(data, schedule, work?.schedules[schedule.id])}
                label={modelOf(data, schedule.model)?.name ?? unavailableLabel}
              />,
            )}
          </p>
        ))}
        {ownTasks.map((task) => (
          <p key={task.id}>
            {tx(
              '{0} uses {1}.',
              task.title,
              <ModelPicker
                appearance="statement"
                manageConnections={false}
                target={taskTarget(data, task, work?.tasks[task.id])}
                label={modelOf(data, task.model)?.name ?? unavailableLabel}
              />,
            )}
          </p>
        ))}
      </div>
      {chat && backups.length < 3 && (
        <p className="model-sentences-note">
          <ModelPicker
            appearance="statement"
            manageConnections={false}
            target={backupTarget(data, backups.length)}
            label={t('Add a backup model')}
          />
        </p>
      )}
      {chat?.audio && (
        <p className="model-sentences-note">
          {chat.textModelName
            ? tf('Text support: {0}', chat.textModelName)
            : t('Text model unavailable')}
        </p>
      )}
      {price && price.recorded > 0 && (
        <p className="model-sentences-note" role="status">
          {price.unpriced.length
            ? tf('Work on {0} has no price in Nod.', price.unpriced.join(' and '))
            : Math.abs(price.projected - price.recorded) >= 0.01
              ? tf(
                  'With these choices, the last 30 days would have cost about {0} instead of {1}.',
                  money(price.projected),
                  money(price.recorded),
                )
              : tf('Last 30 days: {0}.', money(price.recorded))}
        </p>
      )}
    </section>
  );
}

export function WorkModel({ task }: { task: Task }) {
  const models = useModels();
  const usage = usePageData<WorkUsageResponse>(workUsagePath);
  const data = models.data;
  const kind = task.work;
  if (!data || !kind) return null;
  const current = routeModel(data, kind, { task: task.model, schedule: task.scheduleModel });
  if (!current) return null;
  const chosen = modelOf(data, current.selection);
  const follows =
    current.follows === 'task'
      ? t('its own choice')
      : current.follows === 'schedule'
        ? t('same as its schedule')
        : current.follows === 'light'
          ? tf('same as {0}, the light model', kindNames[kind])
          : tf('same as {0}', kindNames[kind]);
  return (
    <div className="work-model">
      <span className="work-model-label">{t('Model')}</span>
      <span className="work-model-value">
        <strong>{chosen?.name ?? t('Model unavailable')}</strong> · {follows}
      </span>
      <ModelPicker
        manageConnections={false}
        target={taskTarget(data, { ...task, work: kind }, usage.data?.tasks[task.id])}
        label={t('Change')}
        appearance="quiet"
      />
    </div>
  );
}

export function ScheduleCost({ schedule }: { schedule: Schedule }) {
  const models = useModels();
  const usage = usePageData<WorkUsageResponse>(workUsagePath);
  const data = models.data;
  const current = data && routeModel(data, 'schedule', { schedule: schedule.model });
  const name = data && current ? modelOf(data, current.selection)?.name : undefined;
  const spent = usage.data?.schedules[schedule.id];
  const recent = spent ? spent.agentUsd + spent.otherUsd : 0;
  if (schedule.kind !== 'recurring' && recent <= 0) return null;
  return (
    <div className="work-model">
      <span className="work-model-label">{t('Expected cost')}</span>
      <span className="work-model-value">
        {schedule.monthlyUsd !== null ? (
          <>
            <strong>{tx('≈{0} a month', money(schedule.monthlyUsd))}</strong>
            {name && ` on ${name}`}
            {recent > 0 && tf(' · {0} in the last 30 days', money(recent))}
          </>
        ) : schedule.kind === 'recurring' ? (
          <>
            <strong>{t('No estimate yet')}</strong>
            {recent > 0 && tf(' · {0} in the last 30 days', money(recent))}
          </>
        ) : (
          <>{tx('{0} in the last 30 days', <strong>{money(recent)}</strong>)}</>
        )}
      </span>
    </div>
  );
}

export function ScheduleModel({ schedule }: { schedule: Schedule }) {
  const models = useModels();
  const usage = usePageData<WorkUsageResponse>(workUsagePath);
  const data = models.data;
  if (!data) return null;
  const current = routeModel(data, 'schedule', { schedule: schedule.model });
  if (!data.connections.some((item) => item.status === 'connected')) return null;
  return (
    <ModelPicker
      manageConnections={false}
      target={scheduleTarget(data, schedule, usage.data?.schedules[schedule.id])}
      label={current && !modelOf(data, current.selection) ? t('Model unavailable') : undefined}
    />
  );
}
