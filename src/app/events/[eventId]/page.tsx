import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ensureDbReady } from '@/lib/db/init';
import { getCurrentUser, HttpAuthError, requireEventAccess } from '@/lib/auth';
import { LOCALE_COOKIE_NAME, normalizeLocale, t } from '@/lib/i18n';
import { buildEventDashboardPayload } from '@/lib/services/event-dashboard';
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
        <div className="min-h-screen flex flex-col">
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

  const payload = await buildEventDashboardPayload(resolvedEventId);
  if (!payload) redirect('/dashboard');

  const db = await ensureDbReady();
  const allEventAdmins =
    user.role === 'global_owner'
      ? (
          await db.query<{ id: string; name: string; email: string }>(
            `SELECT id, name, email FROM users WHERE role = 'event_admin' AND is_active = TRUE ORDER BY name ASC`
          )
        ).rows
      : [];

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar locale={locale} user={user} />
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-5">
        <EventDashboardClient
          locale={locale}
          eventIdOrSlug={payload.event.slug}
          userRole={user.role}
          allEventAdmins={allEventAdmins}
          initialData={payload}
        />
      </main>
    </div>
  );
}
