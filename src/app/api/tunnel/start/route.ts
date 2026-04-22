import { NextResponse } from 'next/server';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { getTunnelRuntimeState, saveTunnelPid } from '@/lib/tunnel-runtime';
import { getCloudflaredPath, getSpawnOptions } from '@/lib/platform';

export async function POST(req: Request) {
  try {
    const { name } = await req.json();

    if (!name) {
      return NextResponse.json({ success: false, error: 'Missing tunnel name' }, { status: 400 });
    }

    const binDir = path.join(process.cwd(), 'bin');
    const exePath = getCloudflaredPath();
    const configPath = path.join(binDir, `${name}.yml`);

    if (!fs.existsSync(configPath)) {
      return NextResponse.json({
        success: false,
        error: `Configuration file not found for ${name}. Please recreate the tunnel.`,
      }, { status: 404 });
    }

    const runtimeState = getTunnelRuntimeState(name);
    if (runtimeState.running) {
      return NextResponse.json({
        success: true,
        message: `Tunnel ${name} is already running.`,
        alreadyRunning: true,
        pid: runtimeState.pid,
      });
    }

    const child = spawn(exePath, ['--config', configPath, 'tunnel', 'run'], {
      detached: true,
      stdio: 'ignore',
      ...getSpawnOptions(),
    });
    child.unref();

    if (!child.pid) {
      throw new Error(`Tunnel ${name} failed to start.`);
    }

    saveTunnelPid(name, child.pid);

    return NextResponse.json({
      success: true,
      message: `Tunnel ${name} started successfully.`,
      pid: child.pid,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
