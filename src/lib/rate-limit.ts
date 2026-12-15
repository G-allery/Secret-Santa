import { ensureDbReady } from './db/init';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds?: number;
}

/**
 * PostgreSQL-backed sliding/fixed window rate limiter with temporary lockout.
 */
export async function checkRateLimit(
  key: string,
  maxAttempts = 5,
  windowSeconds = 900,
  blockSeconds = 900
): Promise<RateLimitResult> {
  const db = await ensureDbReady();
  const now = new Date();

  return db.transaction(async (tx) => {
    const res = await tx.query<{
      attempts: number;
      window_start: string;
      blocked_until: string | null;
    }>(`SELECT attempts, window_start, blocked_until FROM rate_limits WHERE key = $1 FOR UPDATE`, [
      key,
    ]);

    const row = res.rows[0];
    if (!row) {
      await tx.query(
        `INSERT INTO rate_limits (key, attempts, window_start, blocked_until) VALUES ($1, 1, $2, NULL)`,
        [key, now.toISOString()]
      );
      return { allowed: true, remaining: maxAttempts - 1 };
    }

    if (row.blocked_until && new Date(row.blocked_until) > now) {
      const retryAfterSeconds = Math.ceil(
        (new Date(row.blocked_until).getTime() - now.getTime()) / 1000
      );
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    const windowStart = new Date(row.window_start);
    const elapsedSec = (now.getTime() - windowStart.getTime()) / 1000;

    if (elapsedSec > windowSeconds) {
      await tx.query(
        `UPDATE rate_limits SET attempts = 1, window_start = $2, blocked_until = NULL WHERE key = $1`,
        [key, now.toISOString()]
      );
      return { allowed: true, remaining: maxAttempts - 1 };
    }

    const nextAttempts = row.attempts + 1;
    if (nextAttempts > maxAttempts) {
      const blockedUntil = new Date(now.getTime() + blockSeconds * 1000);
      await tx.query(
        `UPDATE rate_limits SET attempts = $2, blocked_until = $3 WHERE key = $1`,
        [key, nextAttempts, blockedUntil.toISOString()]
      );
      return { allowed: false, remaining: 0, retryAfterSeconds: blockSeconds };
    }

    await tx.query(`UPDATE rate_limits SET attempts = $2 WHERE key = $1`, [key, nextAttempts]);
    return { allowed: true, remaining: Math.max(0, maxAttempts - nextAttempts) };
  });
}

export async function clearRateLimit(key: string): Promise<void> {
  const db = await ensureDbReady();
  await db.query(`DELETE FROM rate_limits WHERE key = $1`, [key]);
}
