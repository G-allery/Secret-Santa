import { ensureDbReady } from './db/init';
import { verifyPassword } from './crypto';
import { checkRateLimit, clearRateLimit } from './rate-limit';
import { logAdminAction } from './audit';

export type VerifyLookupResult =
  | { ok: true }
  | { ok: false; status: 403 | 429; error: 'INVALID_LOOKUP_PASSWORD' | 'RATE_LIMITED'; retryAfterSeconds?: number };

export async function verifyLookupPasswordWithRateLimit(params: {
  userId: string;
  eventId: string;
  password: string;
  ipAddress: string;
  targetType: string;
  targetId: string;
  rateLimitScope: string;
  auditPrefix: string;
}): Promise<VerifyLookupResult> {
  const rateKey = `${params.rateLimitScope}:${params.userId}:${params.ipAddress}`;
  const rate = await checkRateLimit(rateKey, 5, 900, 900);
  if (!rate.allowed) {
    await logAdminAction({
      eventId: params.eventId,
      actorUserId: params.userId,
      action: `${params.auditPrefix}_rate_limited`,
      targetType: params.targetType,
      targetId: params.targetId,
      ipAddress: params.ipAddress,
    });
    return {
      ok: false,
      status: 429,
      error: 'RATE_LIMITED',
      retryAfterSeconds: rate.retryAfterSeconds,
    };
  }

  const db = await ensureDbReady();
  const settingRes = await db.query<{ value: { hash: string } }>(
    `SELECT value FROM platform_settings WHERE key = 'lookup_password_hash' LIMIT 1`
  );
  const storedHash = settingRes.rows[0]?.value?.hash;

  if (!storedHash || !verifyPassword(params.password, storedHash)) {
    await logAdminAction({
      eventId: params.eventId,
      actorUserId: params.userId,
      action: `${params.auditPrefix}_failed`,
      targetType: params.targetType,
      targetId: params.targetId,
      ipAddress: params.ipAddress,
    });
    return { ok: false, status: 403, error: 'INVALID_LOOKUP_PASSWORD' };
  }

  await clearRateLimit(rateKey);
  return { ok: true };
}
