import { NextResponse } from 'next/server';
import path from 'path';
import { exec } from 'child_process';
import util from 'util';

const execPromise = util.promisify(exec);

type TunnelDebugResult = {
  id: string;
  name: string;
  rawListData: unknown;
  infoRaw?: unknown;
  infoError?: string;
  dnsRaw?: string;
  dnsError?: string;
  routeRaw?: string;
  routeError?: string;
};

export async function GET() {
  try {
    const binDir = path.join(process.cwd(), 'bin');
    const exePath = path.join(binDir, 'cloudflared.exe');

    const result: {
      tunnels: TunnelDebugResult[];
      errors: string[];
      tunnelListRaw?: unknown;
    } = {
      tunnels: [],
      errors: [],
    };

    // Get tunnel list
    try {
      const { stdout: tunnelList } = await execPromise(`"${exePath}" tunnel list -o json`);
      const parsedTunnels = JSON.parse(tunnelList);
      result.tunnelListRaw = parsedTunnels;

      // For each tunnel, get detailed info
      for (const tunnel of parsedTunnels) {
        const tunnelId = tunnel.id || tunnel.tunnelId;
        const tunnelName = tunnel.name || tunnel.tunnelName;
        const tunnelData: TunnelDebugResult = {
          id: String(tunnelId),
          name: String(tunnelName),
          rawListData: tunnel
        };

        // Get tunnel info
        try {
          const { stdout: tunnelInfoOutput } = await execPromise(`"${exePath}" tunnel info ${tunnelId} -o json`);
          tunnelData.infoRaw = JSON.parse(tunnelInfoOutput);
        } catch (error) {
          tunnelData.infoError = error instanceof Error ? error.message : 'Unknown error occurred';
        }

        // Try DNS list
        try {
          const { stdout: dnsOutput, stderr: dnsError } = await execPromise(`"${exePath}" tunnel dns list ${tunnelName} -o json 2>&1`);
          tunnelData.dnsRaw = dnsOutput;
          tunnelData.dnsError = dnsError;
        } catch (error) {
          tunnelData.dnsError = error instanceof Error ? error.message : 'Unknown error occurred';
        }

        // Try route dns list
        try {
          const { stdout: routeOutput, stderr: routeError } = await execPromise(`"${exePath}" tunnel route dns --list ${tunnelName} -o json 2>&1`);
          tunnelData.routeRaw = routeOutput;
          tunnelData.routeError = routeError;
        } catch (error) {
          tunnelData.routeError = error instanceof Error ? error.message : 'Unknown error occurred';
        }

        result.tunnels.push(tunnelData);
      }
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : 'Unknown error occurred');
    }

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
