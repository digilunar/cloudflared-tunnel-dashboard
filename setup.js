#!/usr/bin/env node
/**
 * Cloudflare Tunnel Dashboard - Interactive Setup CLI
 * Usage: node setup.js
 *
 * Copyright (c) 2026 Digilunar (https://digilunar.com)
 * Licensed under the MIT License
 */

const { spawn, execSync } = require('child_process');
const readline = require('readline');
const fs = require('fs');
const path = require('path');
const net = require('net');
const os = require('os');
const https = require('https');

// ── Colors ──────────────────────────────────────────────────────────────────
const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  orange: '\x1b[38;5;214m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  white: '\x1b[97m',
};
const bold = (s) => `${c.bold}${s}${c.reset}`;
const orange = (s) => `${c.orange}${s}${c.reset}`;
const green = (s) => `${c.green}${s}${c.reset}`;
const red = (s) => `${c.red}${s}${c.reset}`;
const yellow = (s) => `${c.yellow}${s}${c.reset}`;
const cyan = (s) => `${c.cyan}${s}${c.reset}`;
const gray = (s) => `${c.gray}${s}${c.reset}`;

// ── Platform ─────────────────────────────────────────────────────────────────
const isWindows = os.platform() === 'win32';
const binDir = path.join(__dirname, 'bin');
const cfBinary = isWindows
  ? path.join(binDir, 'cloudflared.exe')
  : path.join(binDir, 'cloudflared');

function getDownloadUrl() {
  if (isWindows) return 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';
  const arch = os.arch() === 'arm64' ? 'arm64' : 'amd64';
  return `https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${arch}`;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function clearLine() {
  process.stdout.write('\r\x1b[K');
}

function printBanner() {
  console.log('');
  console.log(orange('  ╔═══════════════════════════════════════════╗'));
  console.log(orange('  ║') + bold('   Cloudflare Tunnel Dashboard Setup') + orange('       ║'));
  console.log(orange('  ╚═══════════════════════════════════════════╝'));
  console.log('');
}

function ask(rl, question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => { srv.close(); resolve(true); });
    srv.listen(port, '127.0.0.1');
  });
}

async function findAvailablePort(start = 3000) {
  for (let p = start; p < start + 20; p++) {
    if (await isPortAvailable(p)) return p;
  }
  return start; // fallback
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    let downloaded = 0;
    const get = (u) => {
      https.get(u, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          return get(res.headers.location);
        }
        const total = parseInt(res.headers['content-length'] || '0', 10);
        res.on('data', (chunk) => {
          downloaded += chunk.length;
          if (total) {
            const pct = Math.round((downloaded / total) * 100);
            clearLine();
            process.stdout.write(`  Downloading... ${pct}%`);
          }
          file.write(chunk);
        });
        res.on('end', () => { file.end(); resolve(); });
        res.on('error', reject);
      }).on('error', reject);
    };
    get(url);
  });
}

// ── Steps ────────────────────────────────────────────────────────────────────

function killExistingCloudflared() {
  try {
    if (isWindows) {
      execSync('taskkill /F /IM cloudflared.exe', { stdio: 'ignore' });
    } else {
      execSync('pkill -f cloudflared || true', { stdio: 'ignore' });
    }
  } catch { /* no process running, fine */ }
}

async function stepInstall() {
  if (fs.existsSync(cfBinary)) {
    try {
      const ver = execSync(`"${cfBinary}" --version`, { stdio: 'pipe' }).toString().trim();
      console.log(green('  ✓ Cloudflared already installed: ') + gray(ver));
      return;
    } catch { /* fallthrough to reinstall */ }
  }

  console.log(yellow('  → Killing any running cloudflared processes...'));
  killExistingCloudflared();
  await sleep(500);

  console.log(yellow('  → Downloading cloudflared...'));
  if (!fs.existsSync(binDir)) fs.mkdirSync(binDir, { recursive: true });

  const tmpPath = cfBinary + '.tmp';
  await downloadFile(getDownloadUrl(), tmpPath);
  clearLine();

  if (fs.existsSync(cfBinary)) fs.unlinkSync(cfBinary);
  fs.renameSync(tmpPath, cfBinary);

  if (!isWindows) fs.chmodSync(cfBinary, 0o755);

  const ver = execSync(`"${cfBinary}" --version`, { stdio: 'pipe' }).toString().trim();
  console.log(green('  ✓ Installed: ') + gray(ver));
}

function isLoggedIn() {
  try {
    execSync(`"${cfBinary}" tunnel list -o json`, { stdio: 'pipe', timeout: 8000 });
    return true;
  } catch {
    return false;
  }
}

async function stepLogin(rl) {
  if (isLoggedIn()) {
    console.log(green('  ✓ Already authenticated with Cloudflare'));
    return;
  }

  console.log('');
  console.log(bold('  Step 2: Authenticate with Cloudflare'));
  console.log(gray('  Starting login process...'));
  console.log('');

  await new Promise((resolve, reject) => {
    const child = spawn(cfBinary, ['tunnel', 'login'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let urlShown = false;

    const handleOutput = (data) => {
      const text = data.toString();
      const match = text.match(/https:\/\/dash\.cloudflare\.com\/argotunnel\S+/);
      if (match && !urlShown) {
        urlShown = true;
        console.log(bold('  Open this URL in your browser:'));
        console.log('');
        console.log('  ' + cyan(match[0]));
        console.log('');
        console.log(gray('  Waiting for authentication') + yellow(' (do not close this window)') + gray('...'));
      }
    };

    child.stdout.on('data', handleOutput);
    child.stderr.on('data', handleOutput);

    child.on('close', (code) => {
      if (code === 0 || isLoggedIn()) {
        resolve();
      } else {
        reject(new Error(`cloudflared login exited with code ${code}`));
      }
    });

    child.on('error', reject);
  });

  console.log(green('  ✓ Authenticated successfully!'));
}

async function stepCreateTunnel(rl) {
  console.log('');
  console.log(bold('  Step 3: Setup tunnel for this dashboard'));
  console.log('');

  const rawDomain = (await ask(
    rl,
    `  ${bold('Enter your domain')} ${gray('(e.g. dashboard.yourdomain.com)')}:\n  > `
  )).trim();
  // Strip protocol and trailing slashes automatically
  const domain = rawDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');

  if (!domain) {
    console.log(red('  ✗ Domain cannot be empty. Exiting.'));
    process.exit(1);
  }

  // Auto-detect available port
  const autoPort = await findAvailablePort(3000);
  const portInput = (await ask(
    rl,
    `\n  ${bold('Dashboard port')} ${gray(`(auto-detected: ${autoPort}, Enter to use)`)}:\n  > `
  )).trim();
  const port = portInput || String(autoPort);

  // Tunnel name derived from domain
  const tunnelName = 'cf-' + domain.replace(/[^a-z0-9]/gi, '-').toLowerCase().slice(0, 30);

  console.log('');
  console.log(gray('  Creating tunnel...'));

  // Create or reuse tunnel
  let tunnelId = null;
  let credentialsPath = null;

  const metadataPath = path.join(binDir, `${tunnelName}.metadata.json`);
  if (fs.existsSync(metadataPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
      if (meta.tunnelId) {
        tunnelId = meta.tunnelId;
        credentialsPath = meta.credentialsFile;
        console.log(gray(`  Reusing existing tunnel: ${tunnelId}`));
      }
    } catch { /* create new */ }
  }

  if (!tunnelId) {
    try {
      const out = execSync(`"${cfBinary}" tunnel create "${tunnelName}"`, { stdio: 'pipe' }).toString();
      const idMatch = out.match(/with id ([a-f0-9-]+)/i);
      if (idMatch) tunnelId = idMatch[1];
      const credMatch = out.match(/credentials written to (.+?\.json)/i);
      if (credMatch) credentialsPath = credMatch[1].trim();
    } catch (e) {
      console.log(red('  ✗ Failed to create tunnel: ') + e.message);
      process.exit(1);
    }
  }

  if (!tunnelId) {
    console.log(red('  ✗ Could not determine tunnel ID'));
    process.exit(1);
  }

  // DNS route
  console.log(gray('  Creating DNS route...'));
  try {
    execSync(`"${cfBinary}" tunnel route dns -f "${tunnelName}" "${domain}"`, { stdio: 'pipe' });
  } catch (e) {
    console.log(yellow('  ⚠ DNS route warning (may already exist): ') + gray(e.message.split('\n')[0]));
  }

  // Write config
  const cfgDir = process.env.HOME || process.env.USERPROFILE || os.homedir();
  const resolvedCreds = credentialsPath || path.join(cfgDir, '.cloudflared', `${tunnelId}.json`);

  const configContent = `tunnel: ${tunnelId}
credentials-file: ${resolvedCreds}

ingress:
  - hostname: ${domain}
    service: http://localhost:${port}
  - service: http_status:404`;

  const configPath = path.join(binDir, `${tunnelName}.yml`);
  fs.writeFileSync(configPath, configContent);

  fs.writeFileSync(metadataPath, JSON.stringify({
    name: tunnelName,
    tunnelId,
    subdomain: domain,
    fullDomain: domain,
    localPort: `localhost:${port}`,
    createdAt: new Date().toISOString(),
    credentialsFile: resolvedCreds,
  }, null, 2));

  console.log(green('  ✓ Tunnel configured!'));
  console.log('');

  return { tunnelName, domain, port, configPath };
}

async function stepStartTunnel(configPath, tunnelName) {
  console.log(gray('  Starting tunnel process...'));

  const child = spawn(cfBinary, ['--config', configPath, 'tunnel', 'run'], {
    detached: true,
    stdio: 'ignore',
    ...(isWindows ? { windowsHide: true } : {}),
  });
  child.unref();

  await sleep(2000);

  // Save PID
  const runtimeDir = path.join(binDir, '.runtime');
  if (!fs.existsSync(runtimeDir)) fs.mkdirSync(runtimeDir, { recursive: true });
  if (child.pid) fs.writeFileSync(path.join(runtimeDir, `${tunnelName}.pid`), String(child.pid));

  return child.pid;
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  printBanner();

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    // Step 1: Install cloudflared
    console.log(bold('  Step 1: Install cloudflared'));
    await stepInstall();

    // Step 2: Login
    await stepLogin(rl);

    // Step 3: Create tunnel
    const { tunnelName, domain, port, configPath } = await stepCreateTunnel(rl);

    // Step 4: Start tunnel
    console.log(bold('  Step 4: Starting tunnel'));
    const pid = await stepStartTunnel(configPath, tunnelName);

    // Done
    console.log('');
    console.log(orange('  ╔═══════════════════════════════════════════╗'));
    console.log(orange('  ║') + green(bold('   Setup Complete!')) + orange('                         ║'));
    console.log(orange('  ╚═══════════════════════════════════════════╝'));
    console.log('');
    console.log(green('  ✓ Tunnel active') + (pid ? gray(` (PID ${pid})`) : ''));
    console.log(green('  ✓ Dashboard URL: ') + cyan(`https://${domain}`));
    console.log('');
    console.log(bold('  Next steps:'));
    console.log(`  1. Start the dashboard:  ${cyan('npm start')}  or  ${cyan('pm2 start "npm start" --name dashboard')}`);
    console.log(`  2. Open in browser:      ${cyan(`https://${domain}`)}`);
    console.log('');
  } catch (err) {
    console.log('');
    console.log(red('  ✗ Setup failed: ') + err.message);
    process.exit(1);
  } finally {
    rl.close();
  }
}

main();
