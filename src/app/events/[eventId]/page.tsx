import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ensureDbReady } from '@/lib/db/init';
import { getCurrentUser, HttpAuthError, requireEventAccess } from '@/lib/auth';
import { decryptToken } from '@/lib/crypto';
import { processDueReveals } from '@/lib/reveal-scheduler';
import { LOCALE_COOKIE_NAME, normalizeLocale, t } from '@/lib/i18n';
import type { EventRecord } from '@/lib/services/events';
import { TopBar } from '@/components/TopBar';
import { EventDashboardClient } from '@/components/EventDashboardClient';

export default async function EventPage(context: {
  params: Promise<{ eventId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  const { eventId: idOrSlug } = await context.params;

  let resolvedEventId: string;
  try {
    const access = await requireEventAccess(idOrSlug);
    resolvedEventId = access.eventId;
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return (
        <div className="min-h-screen flex flex-col bg-[#F5F0E5]">
          <TopBar locale={locale} user={user} />
          <main className="flex-1 flex items-center justify-center p-4">
            <div className="ss-card p-6 max-w-md text-center space-y-2">
              <h1 className="text-lg font-bold text-[#10271D]">{t('auth.forbidden', locale)}</h1>
            </div>
          </main>
        </div>
      );
    }
    throw err;
  }

  await processDueReveals(resolvedEventId);
  const db = await ensureDbReady();

  const eventRes = await db.query<EventRecord>(`SELECT * FROM events WHERE id = $1 LIMIT 1`, [
    resolvedEventId,
  ]);
  const event = eventRes.rows[0];
  if (!event) redirect('/dashboard');

  const activeDrawRes = await db.query<{
    id: string;
    draw_number: number;
    status: string;
    created_at: string;
  }>(
    `SELECT id, draw_number, status, created_at FROM draw_runs WHERE event_id = $1 AND status = 'active' LIMIT 1`,
    [resolvedEventId]
  );
  const activeDraw = activeDrawRes.rows[0] ?? null;

  const participantsRes = await db.query<{
    id: string;
    first_name: string;
    last_name: string;
    display_name: string;
    clarification_note: string | null;
    duplicate_flagged: boolean;
    source: string;
    registered_at: string;
    token_id: string | null;
    encrypted_token: string | null;
    redeemed_at: string | null;
    revoked_at: string | null;
  }>(
    `SELECT
       ep.id, ep.first_name, ep.last_name, ep.display_name, ep.clarification_note,
       ep.duplicate_flagged, ep.source, ep.registered_at,
       it.id AS token_id, it.encrypted_token, it.redeemed_at, it.revoked_at
     FROM event_participants ep
     LEFT JOIN LATERAL (
       SELECT id, encrypted_token, redeemed_at, revoked_at
       FROM invitation_tokens
       WHERE event_id = ep.event_id AND event_participant_id = ep.id AND draw_run_id = $2
       ORDER BY created_at DESC
       LIMIT 1
     ) it ON TRUE
     WHERE ep.event_id = $1
     ORDER BY ep.registered_at ASC`,
    [resolvedEventId, activeDraw?.id ?? null]
  );

  const participants = participantsRes.rows.map((p) => {
    let invitationStatus: 'none' | 'pending' | 'redeemed' | 'revoked' = 'none';
    let invitePath: string | null = null;
    if (p.token_id) {
      if (p.revoked_at) invitationStatus = 'revoked';
      else if (p.redeemed_at) invitationStatus = 'redeemed';
      else {
        invitationStatus = 'pending';
        if (p.encrypted_token) {
          const raw = decryptToken(p.encrypted_token);
          if (raw) invitePath = `/reveal/${raw}`;
        }
      }
    }
    return {
      id: p.id,
      first_name: p.first_name,
      last_name: p.last_name,
      display_name: p.display_name,
      clarification_note: p.clarification_note,
      duplicate_flagged: p.duplicate_flagged,
      source: p.source,
      registered_at: p.registered_at,
      invitationStatus,
      redeemedAt: p.redeemed_at,
      invitePath,
    };
  });

  const adminsRes = await db.query<{
    id: string;
    user_id: string;
    name: string;
    email: string;
  }>(
    `SELECT ea.id, ea.user_id, u.name, u.email
     FROM event_admins ea JOIN users u ON u.id = ea.user_id
     WHERE ea.event_id = $1 ORDER BY ea.created_at ASC`,
    [resolvedEventId]
  );

  const allEventAdmins =
    user.role === 'global_owner'
      ? (
          await db.query<{ id: string; name: string; email: string }>(
            `SELECT id, name, email FROM users WHERE role = 'event_admin' AND is_active = TRUE ORDER BY name ASC`
          )
        ).rows
      : [];

  const drawHistoryRes = await db.query<{
    id: string;
    draw_number: number;
    status: string;
    created_at: string;
    retired_at: string | null;
  }>(
    `SELECT id, draw_number, status, created_at, retired_at FROM draw_runs WHERE event_id = $1 ORDER BY draw_number DESC`,
    [resolvedEventId]
  );

  const revealJobRes = await db.query<{
    status: string;
    scheduled_for: string;
    attempts: number;
    last_error: string | null;
    executed_at: string | null;
  }>(
    `SELECT status, scheduled_for, attempts, last_error, executed_at FROM reveal_jobs WHERE event_id = $1 LIMIT 1`,
    [resolvedEventId]
  );

  const auditLogsRes = await db.query<{
    id: string;
    action: string;
    target_type: string | null;
    metadata: Record<string, unknown>;
    created_at: string;
    actor_name: string | null;
  }>(
    `SELECT l.id, l.action, l.target_type, l.metadata, l.created_at, u.name AS actor_name
     FROM admin_audit_logs l LEFT JOIN users u ON u.id = l.actor_user_id
     WHERE l.event_id = $1 ORDER BY l.created_at DESC LIMIT 40`,
    [resolvedEventId]
  );

  const historyRes = await db.query<{
    id: string;
    snapshot: Record<string, unknown>;
    recorded_at: string;
  }>(`SELECT id, snapshot, recorded_at FROM event_history WHERE event_id = $1 ORDER BY recorded_at DESC`, [
    resolvedEventId,
  ]);

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar locale={locale} user={user} />
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-5">
        <EventDashboardClient
          locale={locale}
          eventIdOrSlug={event.slug}
          userRole={user.role}
          allEventAdmins={allEventAdmins}
          initialData={{
            event,
            activeDraw,
            participants,
            admins: adminsRes.rows,
            drawHistory: drawHistoryRes.rows,
            revealJob: revealJobRes.rows[0] ?? null,
            auditLogs: auditLogsRes.rows,
            history: historyRes.rows,
          }}
        />
      </main>
    </div>
  );
}
