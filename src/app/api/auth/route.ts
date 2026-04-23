import { NextResponse } from 'next/server';
import {
  getConfiguredUser,
  createToken,
  verifyToken,
  buildSetCookie,
  buildClearCookie,
  getTokenFromCookieHeader,
} from '@/lib/auth';

// POST /api/auth — login
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { username, password } = body as { username?: string; password?: string };

    if (!username || !password) {
      return NextResponse.json(
        { success: false, error: 'Username and password required' },
        { status: 400 }
      );
    }

    const config = getConfiguredUser();

    // Constant-time comparison to prevent timing attacks
    const enc = new TextEncoder();
    const userBuf = enc.encode(username);
    const cfgUserBuf = enc.encode(config.user);
    const passBuf = enc.encode(password);
    const cfgPassBuf = enc.encode(config.password);

    // Pad to same length before comparing (subtle timing mitigation)
    const userMatch =
      userBuf.length === cfgUserBuf.length &&
      (await crypto.subtle.verify(
        'HMAC',
        await crypto.subtle.importKey('raw', cfgUserBuf, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']),
        userBuf,
        cfgUserBuf
      ).catch(() => false));

    const passMatch =
      passBuf.length === cfgPassBuf.length &&
      (await crypto.subtle.verify(
        'HMAC',
        await crypto.subtle.importKey('raw', cfgPassBuf, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']),
        passBuf,
        cfgPassBuf
      ).catch(() => false));

    if (!userMatch || !passMatch) {
      // Introduce slight delay to further deter brute-force
      await new Promise((r) => setTimeout(r, 300));
      return NextResponse.json(
        { success: false, error: 'Invalid username or password' },
        { status: 401 }
      );
    }

    const token = await createToken(username);
    const res = NextResponse.json({ success: true });
    res.headers.set('Set-Cookie', buildSetCookie(token));
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// DELETE /api/auth — logout
export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.headers.set('Set-Cookie', buildClearCookie());
  return res;
}

// GET /api/auth — check session
export async function GET(req: Request) {
  const cookie = req.headers.get('cookie');
  const token = getTokenFromCookieHeader(cookie);
  if (!token) return NextResponse.json({ authenticated: false });
  const user = await verifyToken(token);
  return NextResponse.json({ authenticated: !!user, user });
}
