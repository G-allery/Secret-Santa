import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { LOCALE_COOKIE_NAME, normalizeLocale } from '@/lib/i18n';
import { getResolvedDictionary } from '@/lib/i18n/server';
import { TopBar } from '@/components/TopBar';
import { GiftCrest } from '@/components/SantaMotif';
import { LoginFormClient } from '@/components/LoginFormClient';

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect('/dashboard');
  }

  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  const dict = await getResolvedDictionary(locale);

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar locale={locale} user={null} />
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md ss-card-gold p-6 sm:p-8 ss-animate-in">
          <div className="flex flex-col items-center text-center mb-6">
            <GiftCrest className="w-12 h-12 mb-3" />
            <h1 className="text-xl sm:text-2xl font-bold text-[#0B2E1A]">
              {dict['auth.title']}
            </h1>
            <p className="text-sm text-[#1E2420]/75 mt-1">{dict['auth.subtitle']}</p>
          </div>
          <LoginFormClient locale={locale} />
        </div>
      </main>
    </div>
  );
}
