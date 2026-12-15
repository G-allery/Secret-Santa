'use client';

import { useT } from './I18nProvider';

export function RulesCard() {
  const t = useT();
  const rules = [
    t('rules.1'),
    t('rules.2'),
    t('rules.3'),
    t('rules.4'),
    t('rules.5'),
    t('rules.6'),
  ];

  return (
    <div className="rounded-2xl bg-[#14532D]/8 border border-[#14532D]/20 p-4 text-start space-y-2.5 ss-animate-in">
      <h3 className="font-bold text-sm sm:text-base text-[#0B2E1A]">{t('rules.title')}</h3>
      <ul className="space-y-2 text-xs sm:text-sm text-[#1E2420]/90 leading-relaxed">
        {rules.map((rule, idx) => (
          <li key={idx} className="flex items-start gap-2">
            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#B91C1C] shrink-0" />
            <span>{rule}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
