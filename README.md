# Cloudflare Tunnel Dashboard

A web-based dashboard to manage **Cloudflare Tunnels** — install, authenticate, create, start, stop, and delete tunnels through a clean UI. No CLI expertise required. Works on **Windows** and **Ubuntu/Linux** servers.

![Next.js](https://img.shields.io/badge/Next.js-16-black) ![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux-blue) ![License](https://img.shields.io/badge/license-MIT-green)

---

## Why Use This?

| Problem | This Dashboard |
|---|---|
| Managing tunnels via CLI is tedious | Full UI — create, toggle, delete with one click |
| `cloudflared` binary must be installed manually | Auto-downloaded on first run |
| Login requires a browser on the server | Headless login — shows URL to copy to any browser |
| No visibility into tunnel status | Live status, PID, hostname, and target URL per tunnel |
| Only works on Windows | Cross-platform: Windows & Ubuntu/Linux (amd64 & arm64) |

---

## Features

- **Auto-install** `cloudflared` binary (Windows & Linux, amd64/arm64)
- **Headless authentication** — shows Cloudflare login URL for servers without a browser
- **CRUD tunnels** — create, start, stop, delete from the dashboard
- **Live status** — ON/OFF indicator, PID, hostname, and target per tunnel
- **Auto-detect port** — finds an available port automatically
- **Persistent state** — tunnel PIDs saved to disk, survive dashboard restarts
- **Interactive CLI wizard** — `npm run setup` handles everything in one go

---

## Requirements

| Requirement | Notes |
|---|---|
| Node.js 18+ | `node -v` to check |
| npm | Comes with Node.js |
| Cloudflare account | Free tier works |
| Domain on Cloudflare | Must be added to your Cloudflare account |
| Internet access on server | To download `cloudflared` and connect to Cloudflare |

---

## Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/digilunar/cloudflared-tunnel-dashboard.git
cd cloudflared-tunnel-dashboard
npm install
npm run build
```

### 2. Run Setup Wizard (one-time)

```bash
npm run setup
```

The wizard walks you through:

```
Step 1: Install cloudflared      ← downloads binary automatically
Step 2: Authenticate             ← shows URL to open in browser
Step 3: Setup tunnel
  Enter your domain: cs.yourdomain.com
  Dashboard port (auto-detected: 3000, Enter to use):
Step 4: Starting tunnel          ← tunnel goes live
```

> **Server without browser?** The wizard will print a URL like:
> `https://dash.cloudflare.com/argotunnel?callback=...`
> Open it on any device, log in, and the server detects it automatically.

### 3. Start Dashboard

```bash
# Simple
npm start

# Production with PM2 (recommended)
pm2 start /path/to/bin/cloudflared --name cf-tunnel -- --config bin/<tunnel-name>.yml tunnel run
pm2 start "npm start" --name dashboard
pm2 save
pm2 startup   # auto-start on reboot
```

---

## Ubuntu Server — Full Install Guide

```bash
# Install Node.js (if not installed)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
sudo apt install -y nodejs

# Clone project
git clone https://github.com/digilunar/cloudflared-tunnel-dashboard.git
cd cloudflared-tunnel-dashboard

# Install dependencies & build
npm install
npm run build

# Run setup wizard
npm run setup

# Start with PM2
npm install -g pm2
pm2 start /www/wwwroot/cloudflare-tunnel/bin/cloudflared \
  --name cf-tunnel \
  -- --config bin/<tunnel-name>.yml tunnel run
pm2 start "npm start" --name dashboard
pm2 save
pm2 startup
```

---

## Dashboard Usage

### Setup Wizard (first time)
The dashboard shows a step-by-step wizard:
1. **Download cloudflared** — click once, installs automatically
2. **Login to Cloudflare** — opens login URL, copy to browser if on a server

### Creating a Tunnel
Fill in:
- **Tunnel Name** — e.g. `my-app`
- **Local Port** — e.g. `localhost:8000` or `localhost:3000`
- **Domain** — e.g. `app.yourdomain.com` (must be on Cloudflare)

Click **Create & Start Tunnel** — done.

### Managing Tunnels
Each tunnel card shows:
- **ON/OFF** status with toggle button
- **PID** of the running cloudflared process
- **Hostname** and **Target** URL
- **Delete** button (also removes DNS record)

---

## Project Structure

```
├── setup.js                    # Interactive CLI setup wizard
├── bin/                        # cloudflared binary + tunnel configs (git-ignored)
├── src/
│   ├── app/
│   │   ├── page.tsx            # Dashboard UI
│   │   └── api/
│   │       ├── install/        # Download cloudflared binary
│   │       ├── login/          # Cloudflare authentication
│   │       ├── status/         # Check install/auth/tunnel status
│   │       └── tunnel/         # CRUD + start/stop tunnels
│   └── lib/
│       ├── platform.ts         # OS detection, cross-platform helpers
│       └── tunnel-runtime.ts   # PID file management
```

---

## Scripts

| Command | Description |
|---|---|
| `npm run setup` | Interactive setup wizard (run once) |
| `npm run build` | Build for production |
| `npm start` | Start dashboard server |
| `npm run dev` | Development mode with hot reload |

---

## Troubleshooting

**Error 1033 — Tunnel not connected**
```bash
# Check if cloudflared is running
ps aux | grep cloudflared

# Restart via PM2
pm2 restart cf-tunnel
pm2 logs cf-tunnel --lines 30
```

**"Text file busy" on Linux**
```bash
pkill -f cloudflared
npm run setup
```

**Port already in use**
The setup wizard auto-detects an available port. Or specify manually when prompted.

---

## License

MIT © 2026 [Digilunar](https://digilunar.com) · [Instagram @digilunar](https://instagram.com/digilunar)
