import { NextResponse } from 'next/server';
import { clearTunnelPid, getTunnelRuntimeState } from '@/lib/tunnel-runtime';
import { killProcess } from '@/lib/platform';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name } = body;

    if (!name) {
      return NextResponse.json({ success: false, error: 'Missing tunnel name' }, { status: 400 });
    }

    const runtimeState = getTunnelRuntimeState(name);

    try {
      if (runtimeState.pid) {
        await killProcess(runtimeState.pid);
      }
    } catch (e) {
      console.log('Tunnel process not found or already stopped:', e);
    } finally {
      clearTunnelPid(name);
    }

    return NextResponse.json({ success: true, message: `Tunnel "${name}" stopped successfully` });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    console.error('Stop tunnel error:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
