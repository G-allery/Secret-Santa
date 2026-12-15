import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/lib/db/init';
import { verifyPassword } from '@/lib/crypto';
import { ADMIN_SESSION_COOKIE, createAdminSessionCookieValue, getCurrentUser } from '@/lib/auth';
import { checkRateLimit, clearRateLimit } from '@/lib/rate-limit';
import { extractRequestIp, logAdminAction } from '@/lib/audit';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Email and password are required' },
        { status: 400 }
      );
    }

    const ip = extractRequestIp(request);
    const rateKey = `login:${email}:${ip}`;
    const rate = await checkRateLimit(rateKey, 10, 900, 600);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'RATE_LIMITED', retryAfterSeconds: rate.retryAfterSeconds },
        { status: 429 }
      );
    }

    const db = await ensureDbReady();
    const res = await db.query<{
      id: string;
      email: string;
      name: string;
      role: 'global_owner' | 'event_admin';
      password_hash: string;
      is_active: boolean;
    }>(`SELECT id, email, name, role, password_hash, is_active FROM users WHERE email = $1 LIMIT 1`, [
      email,
    ]);

    const user = res.rows[0];
    if (!user || !user.is_active || !verifyPassword(password, user.password_hash)) {
      await logAdminAction({
        actorUserId: user?.id ?? null,
        action: 'admin_login_failed',
        metadata: { email },
        ipAddress: ip,
      });
      return NextResponse.json({ error: 'INVALID_CREDENTIALS' }, { status: 401 });
    }

    await clearRateLimit(rateKey);
    await logAdminAction({
      actorUserId: user.id,
      action: 'admin_login_success',
      ipAddress: ip,
    });

    const authUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      is_active: user.is_active,
    };

    const cookieVal = createAdminSessionCookieValue(authUser);
    const response = NextResponse.json({ user: authUser });
    response.cookies.set(ADMIN_SESSION_COOKIE, cookieVal, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}
