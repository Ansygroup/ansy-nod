import { spawn } from 'node:child_process';
import { join } from 'node:path';
import {
  createTaskContainers,
  startTaskContainerSweep,
  type DockerRun,
} from './task-containers.ts';

export const dockerRun: DockerRun = (args) =>
  new Promise((resolve) => {
    const child = spawn('docker', args, { shell: false });
    const out: Buffer[] = [];
    const errors: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => errors.push(chunk));
    child.on('error', () =>
      resolve({ stdout: '', stderr: 'docker could not be started', exitCode: 1 }),
    );
    child.on('close', (code) =>
      resolve({
        stdout: Buffer.concat(out).toString('utf8'),
        stderr: Buffer.concat(errors).toString('utf8'),
        exitCode: code ?? 1,
      }),
    );
  });

export function taskContainerAdapters(
  env: Record<string, string | undefined>,
  root: string,
  run: DockerRun = dockerRun,
): {
  containers?: ReturnType<typeof createTaskContainers>;
  taskDefaults?: { image: string; toolsVolume: string; networkName: string };
} {
  if (env.NOD_TASK_CONTAINERS === 'off') return {};
  const image = env.WORKSPACE_IMAGE || 'nod-local-workspace';
  const toolsVolume = env.WORKSPACE_TOOLS_VOLUME || 'nod-local_workspace-tools';
  const networkName = env.WORKSPACE_NETWORK || 'nod-local_default';
  const containers = createTaskContainers({
    run,
    image,
    workspaceRoot: join(root, 'workspaces'),
    toolsVolume,
    networkName,
  });
  startTaskContainerSweep({ run, maxAgeMs: 6 * 60 * 60 * 1000 });
  return { containers, taskDefaults: { image, toolsVolume, networkName } };
}
