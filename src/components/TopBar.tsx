'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Settings } from 'lucide-react';
import { GiftCrest } from './SantaMotif';
import { LanguageToggle } from './LanguageToggle';
import type { Locale } from '@/lib/i18n';
import { useT } from './I18nProvider';

export interface TopBarUser {
  id: string;
  name: string;
  email: string;
  role: 'global_owner' | 'event_admin';
}

export function TopBar({
  locale,
  user,
}: {
  locale: Locale;
  user?: TopBarUser | null;
}) {
  const router = useRouter();
  const tFn = useT();
  const t = (key: Parameters<typeof tFn>[0], _loc?: Locale) => tFn(key);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 bg-[#0B2E1A]/95 backdrop-blur-md text-[#FBF7F0] border-b-2 border-[#B91C1C]/70 shadow-lg">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        <Link
          href={user ? '/dashboard' : '/'}
          className="flex items-center gap-2.5 min-w-0"
        >
          <GiftCrest className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="font-bold text-sm sm:text-base truncate text-[#FFFFFF]">
              {t('app.title', locale)}
            </div>
            {user && (
              <div className="text-[11px] text-[#FDE68A] truncate">
                {user.role === 'global_owner'
                  ? t('auth.roleOwner', locale)
                  : t('auth.roleAdmin', locale)}{' '}
                • {user.name}
              </div>
            )}
          </div>
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {user && (
            <Link
              href="/dashboard"
              className="px-2.5 sm:px-3 min-h-[40px] inline-flex items-center rounded-xl text-xs sm:text-sm font-semibold bg-[#B91C1C] hover:bg-[#991B1B] text-white transition-colors"
            >
              {t('nav.myEvents', locale)}
            </Link>
          )}
          {user?.role === 'global_owner' && (
            <Link
              href="/settings"
              aria-label={t('nav.globalSettings', locale)}
              className="p-2.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-[#FDE68A] transition-colors"
              title={t('nav.globalSettings', locale)}
            >
              <Settings className="w-4 h-4" />
            </Link>
          )}
          <LanguageToggle locale={locale} variant="dark" />
          {user ? (
            <button
              type="button"
              onClick={handleLogout}
              aria-label={t('nav.logout', locale)}
              title={t('nav.logout', locale)}
              className="p-2.5 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-red-600/40 text-[#FBF7F0] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          ) : (
            <Link
              href="/login"
              className="px-3 min-h-[40px] inline-flex items-center rounded-xl text-xs sm:text-sm font-bold bg-[#B91C1C] text-white hover:bg-[#991B1B]"
            >
              {t('nav.login', locale)}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
