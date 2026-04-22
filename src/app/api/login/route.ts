import { NextResponse } from 'next/server';
import { spawn } from 'child_process';
import { getCloudflaredPath, isWindows } from '@/lib/platform';

export async function POST() {
  try {
    const exePath = getCloudflaredPath();

    if (isWindows) {
      // Windows: open new terminal window, user logs in via browser
      const { exec } = await import('child_process');
      exec(`start "" cmd /c ""${exePath}" tunnel login"`);
      return NextResponse.json({
        success: true,
        message: 'Login window opened. Please complete the login in your browser.',
        requiresUrl: false,
      });
    }

    // Linux: spawn headless, capture the auth URL from output, return it
    const loginUrl = await new Promise<string>((resolve, reject) => {
      const child = spawn(exePath, ['tunnel', 'login'], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let resolved = false;

      const handleOutput = (data: Buffer) => {
        const text = data.toString();
        const match = text.match(/https:\/\/dash\.cloudflare\.com\/argotunnel\S+/);
        if (match && !resolved) {
          resolved = true;
          resolve(match[0]);
          // Don't kill child — it needs to stay alive to receive the callback
          child.unref();
        }
      };

      child.stdout.on('data', handleOutput);
      child.stderr.on('data', handleOutput);

      child.on('error', (err) => {
        if (!resolved) reject(err);
      });

      // Timeout after 30s if URL never appears
      setTimeout(() => {
        if (!resolved) {
          resolved = true;
          reject(new Error('Timed out waiting for Cloudflare login URL'));
        }
      }, 30000);
    });

    return NextResponse.json({
      success: true,
      loginUrl,
      requiresUrl: true,
      message: 'Open this URL in your browser to authenticate, then return here.',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error occurred';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
