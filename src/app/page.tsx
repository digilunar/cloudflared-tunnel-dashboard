'use client';

import { useState, useEffect } from 'react';

type Tunnel = {
  id: string;
  name: string;
  publicUrl?: string;
  target?: string | null;
  hostname?: string | null;
  running?: boolean;
  pid?: number | null;
};

type Status = {
  installed: boolean;
  version: string | null;
  loggedIn: boolean;
  tunnels: Tunnel[];
  platform: 'windows' | 'linux';
}

export default function Dashboard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [loading, setLoading] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginUrl, setLoginUrl] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [deletingMap, setDeletingMap] = useState<Record<string, boolean>>({});
  const [togglingMap, setTogglingMap] = useState<Record<string, boolean>>({});
  const [loggingOut, setLoggingOut] = useState(false);

  // Form state for tunnel creation
  const [tunnelName, setTunnelName] = useState('');
  const [localPort, setLocalPort] = useState('');
  const [domain, setDomain] = useState('');

  const checkStatus = async () => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch('/api/status', { signal: controller.signal });
      const data = await res.json();
      setStatus(data);
    } catch (e) {
      console.error(e);
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/auth', { method: 'DELETE' });
      window.location.href = '/login';
    } catch (e) {
      console.error('Logout error:', e);
      setLoggingOut(false);
    }
  };

  useEffect(() => {
    checkStatus();
    // Poll every 5s while waiting for login to complete
    const interval = setInterval(checkStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleInstall = async () => {
    setInstalling(true);
    try {
      const res = await fetch('/api/install', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        await checkStatus();
      } else {
         alert('Install failed: ' + data.error);
      }
    } catch (e) {
      console.error('Install error:', e);
    } finally {
      setInstalling(false);
    }
  };

  const handleLogin = async () => {
    setLoggingIn(true);
    setLoginUrl(null);
    try {
      const res = await fetch('/api/login', { method: 'POST' });
      const data = await res.json();
      if (data.requiresUrl && data.loginUrl) {
        setLoginUrl(data.loginUrl);
      } else if (!data.requiresUrl) {
        alert('Login window opened. Please complete the login in your browser, then this page will update automatically.');
      } else {
        alert('Login failed: ' + (data.error || 'Unknown error'));
      }
    } catch (e) {
      console.error('Login error:', e);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleStartTunnel = async (tunnelName: string) => {
    setTogglingMap(prev => ({ ...prev, [tunnelName]: true }));
    try {
      const res = await fetch('/api/tunnel/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: tunnelName }),
      });

      const data = await res.json();

      if (data.success) {
        await checkStatus();
      } else {
        alert('Failed to start tunnel: ' + (data.error || 'Unknown error'));
      }
    } catch (e) {
      console.error('Start tunnel error:', e);
      alert('Error starting tunnel. Check console for details.');
    } finally {
      setTogglingMap(prev => ({ ...prev, [tunnelName]: false }));
    }
  };

  const handleStopTunnel = async (tunnelName: string) => {
    setTogglingMap(prev => ({ ...prev, [tunnelName]: true }));
    try {
      const res = await fetch('/api/tunnel/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: tunnelName }),
      });

      const data = await res.json();

      if (data.success) {
        await checkStatus();
      } else {
        alert('Failed to stop tunnel: ' + (data.error || 'Unknown error'));
      }
    } catch (e) {
      console.error('Stop tunnel error:', e);
      alert('Error stopping tunnel. Check console for details.');
    } finally {
      setTogglingMap(prev => ({ ...prev, [tunnelName]: false }));
    }
  };

  const handleToggleTunnel = async (tunnel: Tunnel) => {
    if (tunnel.running) {
      await handleStopTunnel(tunnel.name);
      return;
    }

    await handleStartTunnel(tunnel.name);
  };

  const handleDeleteTunnel = async (tunnelName: string) => {
    if (!confirm(`Are you sure you want to delete tunnel "${tunnelName}"? This action cannot be undone.`)) {
      return;
    }

    setDeletingMap(prev => ({ ...prev, [tunnelName]: true }));
    try {
      const res = await fetch('/api/tunnel', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: tunnelName }),
      });

      const data = await res.json();

      if (data.success) {
        await checkStatus();
      } else {
        alert('Failed to delete tunnel: ' + (data.error || 'Unknown error'));
        setDeletingMap(prev => ({ ...prev, [tunnelName]: false }));
      }
    } catch (e) {
      console.error('Delete tunnel error:', e);
      alert('Error deleting tunnel. Check console for details.');
      setDeletingMap(prev => ({ ...prev, [tunnelName]: false }));
    }
  };

  const handleCreateTunnel = async () => {
    // Validation
    if (!tunnelName.trim()) {
      alert('Please enter a tunnel name');
      return;
    }
    if (!localPort.trim()) {
      alert('Please enter a local port (e.g., localhost:3000)');
      return;
    }
    if (!domain.trim()) {
      alert('Please enter your full domain (e.g., app.yourdomain.com)');
      return;
    }

    setCreating(true);
    try {
      const res = await fetch('/api/tunnel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: tunnelName,
          localPort: localPort,
          subdomain: domain,
        }),
      });

      const data = await res.json();

      if (data.success) {
        // Clear form
        setTunnelName('');
        setLocalPort('');
        setDomain('');
        // Refresh status
        await checkStatus();
      } else {
        const errorMsg = data.error || 'Unknown error';
        const debugInfo = data.debug ? 
          `\n\nDebug Info:\nSTDOUT: ${data.debug.stdout}\nSTDERR: ${data.debug.stderr}` : '';
        alert('Failed to create tunnel: ' + errorMsg + debugInfo);
      }
    } catch (e) {
      console.error('Create tunnel error:', e);
      alert('Error creating tunnel. Check console for details.');
    } finally {
      setCreating(false);
    }
  };

  if (loading && !status) {
    return (
      <div className="flex-center" style={{ height: '100vh' }}>
        <h2 className="pulse text-gradient">Loading Dashboard...</h2>
      </div>
    );
  }

  // INSTALLATION WIZARD
  if (!status?.installed || !status?.loggedIn) {
    return (
      <div className="container flex-center" style={{ minHeight: '100vh' }}>
        <div className="card animate-fade-in" style={{ maxWidth: '600px', width: '100%', textAlign: 'center' }}>
          
          <h1 className="orange-gradient" style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>
            Cloudflared Setup Wizard
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '2.5rem' }}>
            {!status?.installed 
              ? 'To get started, we need to download and install the Cloudflare Tunnel CLI tool (cloudflared) inside this dashboard directory.'
              : 'Cloudflared is installed! Now you need to authenticate with your Cloudflare account to manage your domain records.'}
          </p>

          {!status?.installed ? (
            <div>
              <div 
                style={{ 
                  background: 'rgba(0,0,0,0.2)', 
                  padding: '2rem', 
                  borderRadius: 'var(--radius)', 
                  marginBottom: '2rem',
                  border: '1px dashed rgba(255,255,255,0.1)'
                }}
              >
                <h3 style={{ marginBottom: '1rem' }}>Step 1: Download Core Engine</h3>
                <button 
                  className="btn-primary" 
                  onClick={handleInstall}
                  disabled={installing}
                  style={{ width: '100%', padding: '1rem' }}
                >
                  {installing ? 'Downloading... (Please wait)' : 'Download & Install Cloudflared'}
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div 
                style={{ 
                  background: 'rgba(16, 185, 129, 0.1)', 
                  padding: '1rem', 
                  borderRadius: 'var(--radius)', 
                  marginBottom: '2rem',
                  border: '1px solid rgba(16, 185, 129, 0.2)',
                  color: 'var(--success)'
                }}
              >
                ✓ Cloudflared installed ({status.version})
              </div>

               <div 
                style={{ 
                  background: 'rgba(0,0,0,0.2)', 
                  padding: '2rem', 
                  borderRadius: 'var(--radius)', 
                  marginBottom: '2rem',
                  border: '1px dashed rgba(255,255,255,0.1)'
                }}
              >
                <h3 style={{ marginBottom: '1rem' }}>Step 2: Authenticate</h3>
                <button
                  className="btn-primary"
                  onClick={handleLogin}
                  disabled={loggingIn}
                  style={{ width: '100%', padding: '1rem' }}
                >
                  {loggingIn ? 'Getting login URL...' : 'Login to Cloudflare Account'}
                </button>
                {loginUrl && (
                  <div style={{ marginTop: '1rem', background: 'rgba(0,0,0,0.3)', padding: '1rem', borderRadius: 'var(--radius)', border: '1px solid rgba(246,130,31,0.3)' }}>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                      Open this URL in your browser to authenticate:
                    </p>
                    <p style={{ fontFamily: 'monospace', fontSize: '0.75rem', wordBreak: 'break-all', color: 'var(--accent-color)', marginBottom: '0.75rem' }}>
                      {loginUrl}
                    </p>
                    <button
                      className="btn-outline"
                      style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
                      onClick={() => { navigator.clipboard.writeText(loginUrl); }}
                    >
                      Copy URL
                    </button>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.75rem' }}>
                      After authenticating in your browser, this page will refresh automatically.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

        </div>
      </div>
    );
  }

  // MAIN DASHBOARD
  return (
    <div className="container animate-fade-in">
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
           <h1 className="orange-gradient" style={{ fontSize: '2rem' }}>Cloudflare Tunnel Manager</h1>
           <p style={{ color: 'var(--text-secondary)' }}>Version: {status.version}</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
           <button 
             className="btn-outline" 
             style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}
             onClick={handleLogin}
             disabled={loggingIn}
             title="Re-authenticate with Cloudflare"
           >
             {loggingIn ? 'Opening...' : '🔄 Re-authenticate'}
           </button>
           <span style={{
               backgroundColor: 'rgba(16, 185, 129, 0.1)',
               color: 'var(--success)',
               padding: '0.5rem 1rem',
               borderRadius: '20px',
               fontSize: '0.875rem',
               border: '1px solid rgba(16, 185, 129, 0.2)'
            }}>
             ✓ Authenticated
           </span>
           <button 
             className="btn-outline" 
             style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
             onClick={handleLogout}
             disabled={loggingOut}
           >
             {loggingOut ? 'Signing out...' : '🚪 Logout'}
           </button>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1fr) 2fr', gap: '2rem' }}>
        
        <div className="card">
           <h2 className="mb-4">Create New Tunnel</h2>
           
           <div className="mb-4">
             <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Tunnel Name</label>
             <input
               type="text"
               className="input-field"
               placeholder="e.g. my-local-web"
               value={tunnelName}
               onChange={(e) => setTunnelName(e.target.value)}
             />
           </div>

           <div className="mb-4">
             <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Local Port</label>
             <input
               type="text"
               className="input-field"
               placeholder="e.g. localhost:8000"
               value={localPort}
               onChange={(e) => setLocalPort(e.target.value)}
             />
           </div>

           <div className="mb-4">
             <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Domain / Subdomain</label>
             <input
               type="text"
               className="input-field"
               placeholder="e.g. app.tunnel.id"
               value={domain}
               onChange={(e) => setDomain(e.target.value)}
             />
             <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
               Please enter the full domain name (e.g. app.tunnel.id).
             </p>
           </div>

           <button
             className="btn-primary"
             style={{ width: '100%', marginTop: '1rem' }}
             onClick={handleCreateTunnel}
             disabled={creating}
           >
             {creating ? <><span className="spinner"></span> Creating...</> : 'Create & Start Tunnel'}
           </button>
        </div>

        <div className="card">
           <h2 className="mb-4">Active Tunnels</h2>
           
           {status.tunnels && status.tunnels.length > 0 ? (
             <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
               {status.tunnels.map((tunnel: Tunnel, idx: number) => (
                 <div key={idx} className={deletingMap[tunnel.name] ? 'animate-fade-out' : 'animate-fade-in'} style={{
                   background: 'rgba(0,0,0,0.2)',
                   padding: '1.5rem',
                   borderRadius: 'var(--radius)',
                   border: '1px solid var(--border-color)',
                   display: 'flex',
                   justifyContent: 'space-between',
                   alignItems: 'center'
                 }}>
                    <div style={{ flex: 1 }}>
                      <h3 style={{ marginBottom: '0.25rem' }}>{tunnel.name}</h3>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', fontFamily: 'monospace' }}>
                         ID: {tunnel.id}
                      </p>
                      {(tunnel.hostname || tunnel.target) && (
                        <div style={{ marginTop: '0.75rem', display: 'grid', gap: '0.35rem' }}>
                          {tunnel.hostname && (
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                              Host: <span style={{ fontFamily: 'monospace', color: 'var(--text-primary)' }}>{tunnel.hostname}</span>
                            </p>
                          )}
                          {tunnel.target && (
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                              Target: <span style={{ fontFamily: 'monospace', color: 'var(--text-primary)' }}>{tunnel.target}</span>
                            </p>
                          )}
                        </div>
                      )}
                      <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span className={tunnel.running ? 'status-pill status-pill-on' : 'status-pill status-pill-off'}>
                          {tunnel.running ? 'ON' : 'OFF'}
                        </span>
                        {typeof tunnel.pid === 'number' && (
                          <span className="status-pill status-pill-neutral">
                            PID {tunnel.pid}
                          </span>
                        )}
                      </div>
                      {tunnel.publicUrl && (
                        <a
                          href={tunnel.publicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-block',
                            marginTop: '0.5rem',
                            color: 'var(--accent-color)',
                            textDecoration: 'none',
                            fontSize: '0.875rem',
                            padding: '0.25rem 0.5rem',
                            background: 'var(--accent-light)',
                            borderRadius: '4px',
                            border: '1px solid rgba(246, 130, 31, 0.2)'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'rgba(246, 130, 31, 0.25)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'var(--accent-light)';
                          }}
                        >
                          🔗 {tunnel.publicUrl}
                        </a>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                       <button 
                         className={tunnel.running ? 'btn-danger' : 'btn-primary'}
                         style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', minWidth: '96px' }}
                         onClick={() => handleToggleTunnel(tunnel)}
                         disabled={togglingMap[tunnel.name] || deletingMap[tunnel.name]}
                       >
                         {togglingMap[tunnel.name] ? <span className="spinner"></span> : tunnel.running ? 'Turn Off' : 'Turn On'}
                       </button>
                       <button 
                         className="btn-outline" 
                         style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                         onClick={() => handleDeleteTunnel(tunnel.name)}
                         disabled={deletingMap[tunnel.name] || togglingMap[tunnel.name]}
                       >
                         {deletingMap[tunnel.name] ? <span className="spinner" style={{ borderTopColor: 'var(--danger)' }}></span> : 'Delete'}
                       </button>
                    </div>
                 </div>
               ))}
             </div>
           ) : (
             <div className="flex-center" style={{ height: '200px', flexDirection: 'column', color: 'var(--text-secondary)' }}>
                <p>No active tunnels found.</p>
                <p style={{ fontSize: '0.875rem' }}>Create one on the left to get started!</p>
             </div>
           )}
        </div>

      </div>
    </div>
  );
}
