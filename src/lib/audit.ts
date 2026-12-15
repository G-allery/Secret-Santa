import { ensureDbReady } from './db/init';
import type { DbClient } from './db';

export interface AuditEntryInput {
  eventId?: string | null;
  actorUserId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function logAdminAction(
  entry: AuditEntryInput,
  tx?: DbClient
): Promise<void> {
  const client = tx ?? (await ensureDbReady());
  await client.query(
    `INSERT INTO admin_audit_logs
       (event_id, actor_user_id, action, target_type, target_id, metadata, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [
      entry.eventId ?? null,
      entry.actorUserId ?? null,
      entry.action,
      entry.targetType ?? null,
      entry.targetId ?? null,
      JSON.stringify(entry.metadata ?? {}),
      entry.ipAddress ?? null,
    ]
  );
}

export function extractRequestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  let raw = forwarded ? forwarded.split(',')[0].trim() : request.headers.get('x-real-ip') || 'unknown';
  if (raw === '::1' || raw === '::ffff:127.0.0.1') {
    raw = '127.0.0.1';
  }
  return raw;
}
