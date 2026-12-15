import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/lib/db/init';
import { HttpAuthError, requireGlobalOwner } from '@/lib/auth';
import { hashPassword } from '@/lib/crypto';
import { extractRequestIp, logAdminAction } from '@/lib/audit';

export async function GET() {
  try {
    await requireGlobalOwner();
    const db = await ensureDbReady();
    const res = await db.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      is_active: boolean;
      created_at: string;
    }>(`SELECT id, email, name, role, is_active, created_at FROM users ORDER BY created_at ASC`);
    return NextResponse.json({ users: res.rows });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const owner = await requireGlobalOwner();
    const body = await request.json().catch(() => ({}));
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !name || password.length < 8) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Valid name, email, and password (min 8 chars) required' },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    const existing = await db.query<{ id: string }>(`SELECT id FROM users WHERE email = $1`, [email]);
    if (existing.rows.length > 0) {
      return NextResponse.json({ error: 'EMAIL_EXISTS' }, { status: 409 });
    }

    // Event admins created here are strictly role = 'event_admin' (never global_owner)
    const inserted = await db.query<{
      id: string;
      email: string;
      name: string;
      role: string;
      is_active: boolean;
      created_at: string;
    }>(
      `INSERT INTO users (email, name, role, password_hash)
       VALUES ($1, $2, 'event_admin', $3)
       RETURNING id, email, name, role, is_active, created_at`,
      [email, name, hashPassword(password)]
    );

    await logAdminAction({
      actorUserId: owner.id,
      action: 'event_admin_account_created',
      targetType: 'user',
      targetId: inserted.rows[0].id,
      metadata: { email, name },
      ipAddress: extractRequestIp(request),
    });

    return NextResponse.json({ user: inserted.rows[0] }, { status: 201 });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
