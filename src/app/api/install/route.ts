import { NextResponse } from 'next/server';
import fs from 'fs';
import { getCloudflaredPath, getInstallUrl, isWindows } from '@/lib/platform';
import path from 'path';

export async function POST() {
  try {
    const binDir = path.join(process.cwd(), 'bin');
    if (!fs.existsSync(binDir)) {
      fs.mkdirSync(binDir, { recursive: true });
    }

    const exePath = getCloudflaredPath();
    const url = getInstallUrl();

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to download from github: ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(exePath, buffer);

    if (!isWindows) {
      fs.chmodSync(exePath, 0o755);
    }

    return NextResponse.json({ success: true, message: 'Cloudflared installed successfully' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
