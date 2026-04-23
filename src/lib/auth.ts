/**
 * Auth helpers — HMAC-SHA256 signed session cookies, no external deps.
 * All credentials come from env vars only (never hardcoded).
 */

const COOKIE_NAME = 'cf_dash_session';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

// ── Env helpers ──────────────────────────────────────────────────────────────

function getSecret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    throw new Error(
      'AUTH_SECRET env var is missing or too short (need ≥ 32 chars). ' +
        'Add it to .env.local'
    );
  }
  return s;
}

export function getConfiguredUser(): { user: string; password: string } {
  const user = process.env.DASHBOARD_USER || 'admin';
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) {
    throw new Error(
      'DASHBOARD_PASSWORD env var is not set. Add it to .env.local'
    );
  }
  return { user, password };
}

// ── HMAC helpers (Node Web Crypto — available in Next.js edge + node) ────────

async function importKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function sign(payload: string, secret: string): Promise<string> {
  const key = await importKey(secret);
  const enc = new TextEncoder();
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return Buffer.from(sig).toString('base64url');
}

// ── Token ────────────────────────────────────────────────────────────────────

export async function createToken(user: string): Promise<string> {
  const secret = getSecret();
  const payload = JSON.stringify({ user, exp: Date.now() + COOKIE_MAX_AGE * 1000 });
  const b64 = Buffer.from(payload).toString('base64url');
  const sig = await sign(b64, secret);
  return `${b64}.${sig}`;
}

export async function verifyToken(token: string): Promise<string | null> {
  try {
    const secret = getSecret();
    const [b64, sig] = token.split('.');
    if (!b64 || !sig) return null;

    // Re-compute expected sig and compare
    const expected = await sign(b64, secret);

    // Timing-safe comparison using SubtleCrypto verify
    const key = await importKey(secret);
    const enc = new TextEncoder();
    const sigBuf = Buffer.from(sig, 'base64url');
    const valid = await crypto.subtle.verify('HMAC', key, sigBuf, enc.encode(b64));
    if (!valid) return null;

    // Suppress unused variable warning
    void expected;

    const payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (payload.exp < Date.now()) return null;
    return payload.user as string;
  } catch {
    return null;
  }
}

// ── Cookie string builders ────────────────────────────────────────────────────

export function buildSetCookie(token: string): string {
  const flags = [
    `${COOKIE_NAME}=${token}`,
    `Max-Age=${COOKIE_MAX_AGE}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ];
  // Add Secure flag in production (HTTPS)
  if (process.env.NODE_ENV === 'production') {
    flags.push('Secure');
  }
  return flags.join('; ');
}

export function buildClearCookie(): string {
  return `${COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax`;
}

export function getTokenFromCookieHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  return match ? match[1] : null;
}

export { COOKIE_NAME };
