import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ensureDbReady } from '@/lib/db/init';
import { getCurrentUser } from '@/lib/auth';
import { LOCALE_COOKIE_NAME, normalizeLocale } from '@/lib/i18n';
import { getMergedTranslationList } from '@/lib/i18n/server';
import { TopBar } from '@/components/TopBar';
import { GlobalSettingsClient } from '@/components/GlobalSettingsClient';

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'global_owner') redirect('/dashboard');

  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);

  const db = await ensureDbReady();
  const usersRes = await db.query<{
    id: string;
    email: string;
    name: string;
    role: string;
    is_active: boolean;
    created_at: string;
  }>(`SELECT id, email, name, role, is_active, created_at FROM users ORDER BY created_at ASC`);

  const configRes = await db.query<{ value: { defaultTimezone?: string } }>(
    `SELECT value FROM platform_settings WHERE key = 'platform_config' LIMIT 1`
  );

  const translations = await getMergedTranslationList();

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar locale={locale} user={user} />
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8">
        <GlobalSettingsClient
          locale={locale}
          initialUsers={usersRes.rows}
          initialTimezone={configRes.rows[0]?.value?.defaultTimezone || 'Africa/Cairo'}
          translations={translations}
        />
      </main>
    </div>
  );
}
