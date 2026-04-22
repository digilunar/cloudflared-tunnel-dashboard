import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { exec, spawn } from 'child_process';
import util from 'util';
import { clearTunnelPid, getTunnelRuntimeState, saveTunnelPid } from '@/lib/tunnel-runtime';
import { getCloudflaredPath, getSpawnOptions, killProcess } from '@/lib/platform';

const execPromise = util.promisify(exec);

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, localPort, subdomain } = body;

    if (!name || !localPort || !subdomain) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: name, localPort, subdomain' },
        { status: 400 }
      );
    }

    const binDir = path.join(process.cwd(), 'bin');
    const exePath = getCloudflaredPath();

    if (!fs.existsSync(exePath)) {
      return NextResponse.json(
        { success: false, error: 'Cloudflared is not installed' },
        { status: 400 }
      );
    }

    let tunnelId = null;
    let credentialsPath = null;

    try {
      const metadataPath = path.join(binDir, `${name}.metadata.json`);
      if (fs.existsSync(metadataPath)) {
        const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
        if (metadata?.tunnelId) {
          tunnelId = metadata.tunnelId;
          credentialsPath = metadata.credentialsFile || metadata.credentialsPath;
        }
      }
    } catch {
      // Will create new
    }

    if (!tunnelId) {
      const { stdout: createOutput, stderr: createError } = await execPromise(`"${exePath}" tunnel create "${name}"`);
      console.log('Tunnel create stdout:', createOutput);
      if (createError?.trim()) console.log('Tunnel create stderr:', createError);

      try {
        const tunnelData = JSON.parse(createOutput);
        tunnelId = tunnelData.id || tunnelData.tunnelId;
        credentialsPath = tunnelData.credentialsFile || tunnelData['credentials-file'];
      } catch {
        const idMatch = createOutput.match(/with id ([a-f0-9-]+)/i) || createOutput.match(/ID:\s*([a-f0-9-]+)/i);
        if (idMatch) tunnelId = idMatch[1];

        const credMatch = createOutput.match(/credentials written to (.+?\.json)/i);
        if (credMatch) credentialsPath = credMatch[1].trim();
      }

      if (!tunnelId) {
        return NextResponse.json(
          { success: false, error: 'Tunnel ID not found in creation response', debug: { stdout: createOutput, stderr: createError } },
          { status: 500 }
        );
      }
    }

    const dnsRouteCmd = `"${exePath}" tunnel route dns -f "${name}" "${subdomain}"`;
    const { stdout: dnsOutput, stderr: dnsError } = await execPromise(dnsRouteCmd);
    console.log('DNS route output:', dnsOutput);
    if (dnsError) console.log('DNS route stderr:', dnsError);

    const fullDomain = subdomain;

    const credentialsFile = credentialsPath ||
      path.join(process.env.USERPROFILE || process.env.HOME || '', '.cloudflared', tunnelId + '.json');

    const serviceUrl = localPort.startsWith('http') ? localPort : `http://${localPort}`;
    const configContent = `tunnel: ${tunnelId}
credentials-file: ${credentialsFile}

ingress:
  - hostname: ${fullDomain}
    service: ${serviceUrl}
  - service: http_status:404`;

    const configPath = path.join(binDir, `${name}.yml`);
    fs.writeFileSync(configPath, configContent);

    const metadataPath = path.join(binDir, `${name}.metadata.json`);
    fs.writeFileSync(metadataPath, JSON.stringify({
      name, tunnelId, subdomain, fullDomain, localPort,
      createdAt: new Date().toISOString(), credentialsFile,
    }, null, 2));

    const child = spawn(exePath, ['--config', configPath, 'tunnel', 'run'], {
      detached: true,
      stdio: 'ignore',
      ...getSpawnOptions(),
    });
    child.unref();

    if (!child.pid) {
      throw new Error(`Tunnel "${name}" was created, but the local process failed to start.`);
    }

    saveTunnelPid(name, child.pid);

    return NextResponse.json({
      success: true,
      message: `Tunnel "${name}" created and started successfully`,
      tunnelId,
      fullDomain,
      configPath,
      pid: child.pid,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    console.error('Tunnel creation error:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json();
    const { name } = body;

    if (!name) {
      return NextResponse.json({ success: false, error: 'Missing tunnel name' }, { status: 400 });
    }

    const binDir = path.join(process.cwd(), 'bin');
    const exePath = getCloudflaredPath();

    if (!fs.existsSync(exePath)) {
      return NextResponse.json({ success: false, error: 'Cloudflared is not installed' }, { status: 400 });
    }

    try {
      const runtimeState = getTunnelRuntimeState(name);
      if (runtimeState.pid) {
        await killProcess(runtimeState.pid);
      }
    } catch {
      console.log('Tunnel process not running or already stopped');
    } finally {
      clearTunnelPid(name);
    }

    let deleteSuccess = false;
    try {
      const { stdout: deleteOutput } = await execPromise(`"${exePath}" tunnel delete -f "${name}"`);
      console.log('Delete output:', deleteOutput);
      deleteSuccess = true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.log('Delete failed:', message);
      try {
        await execPromise(`"${exePath}" tunnel cleanup "${name}"`);
        deleteSuccess = true;
      } catch {
        // Ignore
      }
    }

    if (!deleteSuccess) {
      console.log(`Warning: Failed to delete tunnel "${name}" gracefully.`);
    }

    const configPath = path.join(binDir, `${name}.yml`);
    if (fs.existsSync(configPath)) fs.unlinkSync(configPath);

    const metadataPath = path.join(binDir, `${name}.metadata.json`);
    if (fs.existsSync(metadataPath)) fs.unlinkSync(metadataPath);

    return NextResponse.json({ success: true, message: `Tunnel "${name}" deleted successfully` });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    console.error('Delete tunnel error:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
