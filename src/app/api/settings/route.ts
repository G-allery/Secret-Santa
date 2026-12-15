import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/lib/db/init';
import { HttpAuthError, requireGlobalOwner } from '@/lib/auth';
import { hashPassword, verifyPassword } from '@/lib/crypto';
import { extractRequestIp, logAdminAction } from '@/lib/audit';
import { getTranslationReviewList } from '@/lib/i18n';
import { isValidTimezone } from '@/lib/timezone';

export async function GET() {
  try {
    await requireGlobalOwner();
    const db = await ensureDbReady();
    const configRes = await db.query<{ value: Record<string, unknown> }>(
      `SELECT value FROM platform_settings WHERE key = 'platform_config' LIMIT 1`
    );
    const logsRes = await db.query<{
      id: string;
      action: string;
      event_id: string | null;
      metadata: Record<string, unknown>;
      created_at: string;
      actor_name: string | null;
    }>(
      `SELECT l.id, l.action, l.event_id, l.metadata, l.created_at, u.name AS actor_name
       FROM admin_audit_logs l
       LEFT JOIN users u ON u.id = l.actor_user_id
       ORDER BY l.created_at DESC
       LIMIT 30`
    );

    return NextResponse.json({
      config: configRes.rows[0]?.value ?? { defaultTimezone: 'Africa/Cairo', defaultLocale: 'ar' },
      translations: getTranslationReviewList(),
      recentLogs: logsRes.rows,
    });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const owner = await requireGlobalOwner();
    const body = await request.json().catch(() => ({}));
    const db = await ensureDbReady();
    const ip = extractRequestIp(request);

    // Update SECRET SANTA lookup password if requested
    if (typeof body.newLookupPassword === 'string' && body.newLookupPassword.length > 0) {
      if (body.newLookupPassword.length < 6) {
        return NextResponse.json({ error: 'PASSWORD_TOO_SHORT' }, { status: 400 });
      }
      if (typeof body.currentLookupPassword === 'string' && body.currentLookupPassword.length > 0) {
        const currentRes = await db.query<{ value: { hash: string } }>(
          `SELECT value FROM platform_settings WHERE key = 'lookup_password_hash' LIMIT 1`
        );
        const currentHash = currentRes.rows[0]?.value?.hash;
        if (currentHash && !verifyPassword(body.currentLookupPassword, currentHash)) {
          return NextResponse.json({ error: 'INVALID_CURRENT_PASSWORD' }, { status: 403 });
        }
      }
      await db.query(
        `INSERT INTO platform_settings (key, value, updated_by, updated_at)
         VALUES ('lookup_password_hash', $1::jsonb, $2, NOW())
         ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
        [JSON.stringify({ hash: hashPassword(body.newLookupPassword) }), owner.id]
      );
      await logAdminAction({
        actorUserId: owner.id,
        action: 'lookup_password_changed',
        ipAddress: ip,
      });
    }

    if (typeof body.defaultTimezone === 'string' && isValidTimezone(body.defaultTimezone)) {
      await db.query(
        `UPDATE platform_settings
         SET value = jsonb_set(value, '{defaultTimezone}', to_jsonb($1::text)),
             updated_by = $2,
             updated_at = NOW()
         WHERE key = 'platform_config'`,
        [body.defaultTimezone, owner.id]
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
