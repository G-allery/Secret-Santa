'use client';

import type { Locale } from '@/lib/i18n';
import type { TranslationKey } from '@/lib/i18n';
import { useT } from './I18nProvider';

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-stone-100 text-stone-700 border-stone-300',
  registration_open: 'bg-emerald-50 text-[#14532D] border-emerald-400',
  registration_closed: 'bg-amber-50 text-amber-900 border-amber-300',
  drawn: 'bg-[#B91C1C] text-white border-[#B91C1C]',
  revealed: 'bg-[#D4AF37]/25 text-[#0B2E1A] border-[#D4AF37]',
  completed: 'bg-[#1E2420] text-white border-[#1E2420]',
};

export function StatusBadge({ status, locale: _locale }: { status: string; locale: Locale }) {
  const t = useT();
  const key = `status.${status}` as TranslationKey;
  const label = t(key);
  const style = STATUS_STYLES[status] || STATUS_STYLES.draft;

  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${style}`}
    >
      {label}
    </span>
  );
}
