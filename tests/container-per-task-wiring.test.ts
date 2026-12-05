import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { runWorkspaceCommand } from '../src/providers/docker/command.ts';
import { createDockerWorkspace } from '../src/providers/docker/index.ts';
import {
  startTaskContainerSweep,
  type DockerRun,
  type TaskContainers,
} from '../src/providers/docker/task-containers.ts';
import { taskContainerAdapters } from '../src/providers/docker/adapters.ts';
import { taskContainerPlan } from '../src/shared/container-per-task.ts';
import { taskLimits } from '../src/shared/task-limits.ts';

const root = '/data/workspaces';
const defaults = {
  image: 'nod-local-workspace',
  toolsVolume: 'nod-local_workspace-tools',
  networkName: 'nod-local_default',
};
const workspacePath = `${root}/thread-1`;

type Reply = { stdout?: string; stderr?: string; code?: number };

function fakeSpawn(reply: (args: string[]) => Reply = () => ({})) {
  const calls: string[][] = [];
  const spawn = (command: string, args: string[]) => {
    calls.push([command, ...args]);
    const child = new EventEmitter() as EventEmitter & Record<string, unknown>;
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    child.stdin = stdin;
    child.stdout = stdout;
    child.stderr = stderr;
    child.kill = () => {};
    const answer = reply(args);
    let sent = false;
    stdin.on('data', () => {
      if (sent) return;
      sent = true;
      if (answer.stderr) stderr.write(answer.stderr);
      if (answer.stdout) stdout.write(answer.stdout);
      setTimeout(() => child.emit('close', answer.code ?? 0), 5);
    });
    return child;
  };
  return { calls, spawn };
}

const exited = () => ({
  stdout: `${JSON.stringify({ type: 'exit', code: 0, reason: null })}\n`,
});

function fakeContainers(
  plan = taskContainerPlan({
    threadId: 'thread-1',
    taskId: 'task-1',
    limits: taskLimits([]),
    workspaceRoot: root,
    ...defaults,
    now: 1_766_000_000_000,
  }),
) {
  const ensured: (boolean | undefined)[] = [];
  const removed: string[] = [];
  const containers: TaskContainers = {
    async ensure(_input, options) {
      ensured.push(options?.recreate);
      return { plan, action: options?.recreate ? 'recreate' : 'create' };
    },
    async remove(name) {
      removed.push(name);
    },
    has: () => true,
  };
  return { containers, ensured, removed, plan };
}

test('container per task wiring: a task container name is accepted, anything else is not', async () => {
  const spawn = fakeSpawn(exited);
  await runWorkspaceCommand({
    container: 'nod-task-thread-1-task-1-0123abcd',
    threadId: 'thread-1',
    args: ['true'],
    spawn: spawn.spawn as never,
  });
  assert.equal(spawn.calls[0][0], 'docker');
  assert.ok(spawn.calls[0].includes('nod-task-thread-1-task-1-0123abcd'));
  await assert.rejects(
    runWorkspaceCommand({ container: 'nod-other', threadId: 'thread-1', args: ['true'] }),
    /must identify a Mute workspace/,
  );
});

test('container per task wiring: the task workdir reaches the docker exec argv', async () => {
  const spawn = fakeSpawn(exited);
  await runWorkspaceCommand({
    container: 'nod-task-thread-1-task-1-0123abcd',
    threadId: 'thread-1',
    args: ['true'],
    workdir: '/workspace/thread-1/tasks/task-1',
    spawn: spawn.spawn as never,
  });
  const args = spawn.calls[0];
  assert.equal(args[args.indexOf('--workdir') + 1], '/workspace/thread-1/tasks/task-1');
});

test('container per task wiring: a task exec lands in its own container, not the shared one', async () => {
  const spawn = fakeSpawn(exited);
  const fake = fakeContainers();
  const workspace = createDockerWorkspace({
    container: 'nod-workspace',
    workspaceRoot: root,
    containers: fake.containers,
    taskDefaults: defaults,
    spawn: spawn.spawn as never,
  });
  const session = workspace.open({
    threadId: 'thread-1',
    workspacePath,
    signal: new AbortController().signal,
    task: { id: 'task-1', limits: taskLimits([]) },
  });
  assert.equal(session.path, '/workspace/thread-1/tasks/task-1');
  const result = await session.exec('true');
  assert.equal(result.exitCode, 0);
  assert.deepEqual(fake.ensured, [undefined]);
  const args = spawn.calls.at(-1) ?? [];
  assert.ok(args.includes(fake.plan.name));
  assert.ok(!args.includes('nod-workspace'));
  assert.equal(args[args.indexOf('--workdir') + 1], '/workspace/thread-1/tasks/task-1');
});

test('container per task wiring: a container that is gone is created again and the exec retried', async () => {
  let attempt = 0;
  const spawn = fakeSpawn(() => {
    attempt += 1;
    return attempt === 1
      ? { stderr: 'Error: No such container: nod-task-thread-1-task-1-0123abcd', code: 1 }
      : exited();
  });
  const fake = fakeContainers();
  const workspace = createDockerWorkspace({
    container: 'nod-workspace',
    workspaceRoot: root,
    containers: fake.containers,
    taskDefaults: defaults,
    spawn: spawn.spawn as never,
  });
  const session = workspace.open({
    threadId: 'thread-1',
    workspacePath,
    signal: new AbortController().signal,
    task: { id: 'task-1', limits: taskLimits([]) },
  });
  const result = await session.exec('true');
  assert.equal(result.exitCode, 0);
  assert.deepEqual(fake.ensured, [undefined, true]);
  assert.equal(spawn.calls.length, 2);
});

test('container per task wiring: with no task containers the session keeps the shared container', async () => {
  const spawn = fakeSpawn(exited);
  const workspace = createDockerWorkspace({
    container: 'nod-workspace',
    workspaceRoot: root,
    spawn: spawn.spawn as never,
  });
  const session = workspace.open({
    threadId: 'thread-1',
    workspacePath,
    signal: new AbortController().signal,
    task: { id: 'task-1', limits: taskLimits([]) },
  });
  assert.equal(session.path, '/workspace/thread-1');
  assert.equal(session.endTask, undefined);
  await session.exec('true');
  assert.ok(spawn.calls.at(-1)?.includes('nod-workspace'));
});

test('container per task wiring: ending a task removes its container and refuses more work', async () => {
  const spawn = fakeSpawn(exited);
  const fake = fakeContainers();
  const workspace = createDockerWorkspace({
    container: 'nod-workspace',
    workspaceRoot: root,
    containers: fake.containers,
    taskDefaults: defaults,
    spawn: spawn.spawn as never,
  });
  const session = workspace.open({
    threadId: 'thread-1',
    workspacePath,
    signal: new AbortController().signal,
    task: { id: 'task-1', limits: taskLimits([]) },
  });
  await session.exec('true');
  assert.equal(await session.endTask?.(), 'drained');
  assert.deepEqual(fake.removed, [fake.plan.name]);
  assert.equal(session.available?.(), false);
  await assert.rejects(session.exec('true'), /This task has ended/);
  assert.equal(await session.endTask?.(), 'closed');
});

test('container per task wiring: the boot sweep runs and reports its own failure', async () => {
  const calls: string[][] = [];
  const run: DockerRun = async (args) => {
    calls.push(args);
    return { stdout: '', stderr: 'daemon down', exitCode: 1 };
  };
  const logged: string[] = [];
  startTaskContainerSweep({
    run,
    maxAgeMs: 1000,
    log: (event) => logged.push(event),
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(calls[0][0], 'ps');
  assert.deepEqual(logged, ['task_container_sweep_failed']);
});

test('container per task wiring: NOD_TASK_CONTAINERS=off falls back to the shared container', () => {
  const calls: string[][] = [];
  const run: DockerRun = async (args) => {
    calls.push(args);
    return { stdout: '', stderr: '', exitCode: 0 };
  };
  assert.deepEqual(taskContainerAdapters({ NOD_TASK_CONTAINERS: 'off' }, root, run), {});
  assert.deepEqual(calls, []);

  const enabled = taskContainerAdapters({}, root, run);
  assert.ok(enabled.containers);
  assert.deepEqual(enabled.taskDefaults, {
    image: 'nod-local-workspace',
    toolsVolume: 'nod-local_workspace-tools',
    networkName: 'nod-local_default',
  });
  assert.equal(calls[0][0], 'ps');

  const custom = taskContainerAdapters(
    { WORKSPACE_IMAGE: 'custom-image', WORKSPACE_TOOLS_VOLUME: 'custom-tools' },
    root,
    run,
  );
  assert.equal(custom.taskDefaults?.image, 'custom-image');
  assert.equal(custom.taskDefaults?.toolsVolume, 'custom-tools');
});
