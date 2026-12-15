import { cookies } from 'next/headers';
import { ensureDbReady } from './db/init';
import { signPayload, verifySignedPayload } from './crypto';

export const ADMIN_SESSION_COOKIE = 'ss_admin_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'global_owner' | 'event_admin';
  is_active: boolean;
}

export class HttpAuthError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function createAdminSessionCookieValue(user: AuthUser): string {
  return signPayload({
    uid: user.id,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  const payload = verifySignedPayload<{ uid: string; role: string }>(token);
  if (!payload?.uid) return null;

  const db = await ensureDbReady();
  const res = await db.query<AuthUser>(
    `SELECT id, email, name, role, is_active FROM users WHERE id = $1 AND is_active = TRUE LIMIT 1`,
    [payload.uid]
  );
  return res.rows[0] ?? null;
}

export async function requireAdminUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new HttpAuthError(401, 'UNAUTHORIZED', 'Authentication required');
  }
  return user;
}

export async function requireGlobalOwner(): Promise<AuthUser> {
  const user = await requireAdminUser();
  if (user.role !== 'global_owner') {
    throw new HttpAuthError(403, 'FORBIDDEN', 'Global owner privileges required');
  }
  return user;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveEventRow<T = { id: string; slug: string }>(
  idOrSlug: string
): Promise<(T & { id: string; slug: string }) | null> {
  const db = await ensureDbReady();
  if (UUID_REGEX.test(idOrSlug)) {
    const res = await db.query<T & { id: string; slug: string }>(
      `SELECT * FROM events WHERE id = $1 OR slug = $2 LIMIT 1`,
      [idOrSlug, idOrSlug]
    );
    return res.rows[0] ?? null;
  }
  const res = await db.query<T & { id: string; slug: string }>(
    `SELECT * FROM events WHERE slug = $1 LIMIT 1`,
    [idOrSlug]
  );
  return res.rows[0] ?? null;
}

export async function requireEventAccess(
  eventIdOrSlug: string
): Promise<{ user: AuthUser; eventId: string }> {
  const user = await requireAdminUser();
  const event = await resolveEventRow(eventIdOrSlug);
  if (!event) {
    throw new HttpAuthError(404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  if (user.role === 'global_owner') {
    return { user, eventId: event.id };
  }

  const db = await ensureDbReady();
  const adminCheck = await db.query<{ id: string }>(
    `SELECT id FROM event_admins WHERE event_id = $1 AND user_id = $2 LIMIT 1`,
    [event.id, user.id]
  );

  if (adminCheck.rows.length === 0) {
    throw new HttpAuthError(403, 'FORBIDDEN', 'You do not have access to this event');
  }

  return { user, eventId: event.id };
}
