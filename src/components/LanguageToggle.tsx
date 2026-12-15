'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Globe } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { useT } from './I18nProvider';

export function LanguageToggle({
  locale,
  variant = 'light',
}: {
  locale: Locale;
  variant?: 'light' | 'dark';
}) {
  const router = useRouter();
  const t = useT();
  const [switching, setSwitching] = useState(false);

  async function toggle() {
    if (switching) return;
    setSwitching(true);
    const nextLocale: Locale = locale === 'ar' ? 'en' : 'ar';
    try {
      await fetch('/api/locale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: nextLocale }),
      });
      router.refresh();
    } finally {
      setSwitching(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={switching}
      className={`inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
        variant === 'dark'
          ? 'bg-white/10 text-[#F5F0E5] hover:bg-white/20 border border-[#C6A66B]/30'
          : 'bg-[#F5F0E5] text-[#173729] hover:bg-[#EAE2D0] border border-[#173729]/15'
      }`}
    >
      <Globe className="w-4 h-4 shrink-0 text-[#C6A66B]" />
      <span>{t('common.languageToggle')}</span>
    </button>
  );
}
