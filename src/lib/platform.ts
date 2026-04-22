import os from 'os';
import path from 'path';
import { exec } from 'child_process';
import util from 'util';

const execPromise = util.promisify(exec);

export const isWindows = os.platform() === 'win32';

export function getCloudflaredPath() {
  const binDir = path.join(process.cwd(), 'bin');
  return isWindows
    ? path.join(binDir, 'cloudflared.exe')
    : path.join(binDir, 'cloudflared');
}

export function getInstallUrl(): string {
  if (isWindows) {
    return 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';
  }
  const arch = os.arch();
  const archStr = arch === 'arm64' ? 'arm64' : 'amd64';
  return `https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${archStr}`;
}

export async function killProcess(pid: number): Promise<void> {
  if (isWindows) {
    await execPromise(`taskkill /F /T /PID ${pid}`);
  } else {
    await execPromise(`kill -9 ${pid}`);
  }
}

export function getSpawnOptions(): Record<string, unknown> {
  return isWindows ? { windowsHide: true } : {};
}
