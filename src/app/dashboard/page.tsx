import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { ensureDbReady } from '@/lib/db/init';
import { listEventsForUser } from '@/lib/services/events';
import { LOCALE_COOKIE_NAME, normalizeLocale } from '@/lib/i18n';
import { TopBar } from '@/components/TopBar';
import { GlobalDashboardClient } from '@/components/GlobalDashboardClient';

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  const events = await listEventsForUser(user);

  const db = await ensureDbReady();
  let adminUsers: Array<{ id: string; name: string; email: string; role: string }> = [];
  if (user.role === 'global_owner') {
    const usersRes = await db.query<{ id: string; name: string; email: string; role: string }>(
      `SELECT id, name, email, role FROM users WHERE role = 'event_admin' AND is_active = TRUE ORDER BY name ASC`
    );
    adminUsers = usersRes.rows;
  }

  const configRes = await db.query<{ value: { defaultTimezone?: string } }>(
    `SELECT value FROM platform_settings WHERE key = 'platform_config' LIMIT 1`
  );

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar locale={locale} user={user} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8">
        <GlobalDashboardClient
          locale={locale}
          userRole={user.role}
          initialEvents={events}
          adminUsers={adminUsers}
          defaultTimezone={configRes.rows[0]?.value?.defaultTimezone}
        />
      </main>
    </div>
  );
}
