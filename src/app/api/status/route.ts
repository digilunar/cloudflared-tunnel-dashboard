import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';
import util from 'util';
import { getTunnelRuntimeState } from '@/lib/tunnel-runtime';
import { getCloudflaredPath, isWindows } from '@/lib/platform';

const execPromise = util.promisify(exec);
const CLOUDFLARED_TIMEOUT_MS = 5000;

async function runCloudflared(command: string) {
  return execPromise(command, {
    timeout: CLOUDFLARED_TIMEOUT_MS,
    windowsHide: isWindows,
  });
}

export async function GET() {
  try {
    const binDir = path.join(process.cwd(), 'bin');
    const exePath = getCloudflaredPath();

    const isInstalled = fs.existsSync(exePath);
    let version = null;
    let isLoggedIn = false;
    let tunnels = [];

    if (isInstalled) {
      try {
        const { stdout } = await runCloudflared(`"${exePath}" --version`);
        version = stdout.trim();

        try {
          const { stdout: tunnelList } = await runCloudflared(`"${exePath}" tunnel list -o json`);
          isLoggedIn = true;
          try {
            const parsedTunnels = JSON.parse(tunnelList);

            for (const tunnel of parsedTunnels) {
              const tunnelName = tunnel.name || tunnel.tunnelName;
              const configPath = path.join(binDir, `${tunnelName}.yml`);
              const metadataPath = path.join(binDir, `${tunnelName}.metadata.json`);
              const runtimeState = getTunnelRuntimeState(tunnelName);

              tunnel.running = runtimeState.running;
              tunnel.pid = runtimeState.pid;

              if (fs.existsSync(metadataPath)) {
                try {
                  const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));
                  const { credentialsFile, ...safeMetadata } = metadata;
                  if (metadata.fullDomain) tunnel.publicUrl = `https://${metadata.fullDomain}`;
                  tunnel.target = metadata.localPort
                    ? metadata.localPort.startsWith('http')
                      ? metadata.localPort
                      : `http://${metadata.localPort}`
                    : null;
                  tunnel.hostname = metadata.fullDomain || metadata.subdomain || null;
                  tunnel.metadata = safeMetadata;
                } catch (e) {
                  console.log(`Error reading metadata for ${tunnelName}:`, e);
                }
              }

              if (fs.existsSync(configPath)) {
                try {
                  const configContent = fs.readFileSync(configPath, 'utf-8');
                  const hostnameMatch = configContent.match(/hostname:\s*(.+)/i);
                  const serviceMatch = configContent.match(/service:\s*(.+)/i);
                  if (hostnameMatch) {
                    const hostname = hostnameMatch[1].trim();
                    if (hostname && hostname !== 'http_status:404') {
                      tunnel.publicUrl = tunnel.publicUrl || `https://${hostname}`;
                      tunnel.hostname = tunnel.hostname || hostname;
                    }
                  }
                  if (serviceMatch) {
                    const service = serviceMatch[1].trim();
                    if (service && service !== 'http_status:404') {
                      tunnel.target = tunnel.target || service;
                    }
                  }
                } catch (e) {
                  console.log(`Error reading config for ${tunnelName}:`, e);
                }
              }
            }

            tunnels = parsedTunnels;
          } catch (error) {
            console.log('Error parsing tunnel list', error);
          }
        } catch {
          isLoggedIn = false;
        }
      } catch (err) {
        console.error('Error getting version', err);
      }
    }

    return NextResponse.json({
      installed: isInstalled,
      version,
      loggedIn: isLoggedIn,
      tunnels,
      platform: isWindows ? 'windows' : 'linux',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
