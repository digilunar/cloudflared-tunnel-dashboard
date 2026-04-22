import fs from 'fs';
import path from 'path';

function getRuntimeDir() {
  return path.join(process.cwd(), 'bin', '.runtime');
}

function getPidFilePath(name: string) {
  return path.join(getRuntimeDir(), `${name}.pid`);
}

function ensureRuntimeDir() {
  const runtimeDir = getRuntimeDir();
  if (!fs.existsSync(runtimeDir)) {
    fs.mkdirSync(runtimeDir, { recursive: true });
  }

  return runtimeDir;
}

export function saveTunnelPid(name: string, pid: number) {
  ensureRuntimeDir();
  fs.writeFileSync(getPidFilePath(name), String(pid), 'utf8');
}

export function clearTunnelPid(name: string) {
  const pidFilePath = getPidFilePath(name);
  if (fs.existsSync(pidFilePath)) {
    fs.unlinkSync(pidFilePath);
  }
}

export function readTunnelPid(name: string) {
  const pidFilePath = getPidFilePath(name);

  if (!fs.existsSync(pidFilePath)) {
    return null;
  }

  const rawPid = fs.readFileSync(pidFilePath, 'utf8').trim();
  const pid = Number(rawPid);

  if (!Number.isInteger(pid) || pid <= 0) {
    clearTunnelPid(name);
    return null;
  }

  return pid;
}

export function isPidRunning(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function getTunnelRuntimeState(name: string) {
  const pid = readTunnelPid(name);

  if (!pid) {
    return { running: false, pid: null };
  }

  if (!isPidRunning(pid)) {
    clearTunnelPid(name);
    return { running: false, pid: null };
  }

  return { running: true, pid };
}
