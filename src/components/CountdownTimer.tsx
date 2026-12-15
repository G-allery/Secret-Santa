'use client';

import { useEffect, useState } from 'react';
import type { Locale } from '@/lib/i18n';

function computeRemaining(targetIso: string) {
  const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { diff, days, hours, minutes, seconds };
}

export function CountdownTimer({
  targetIso,
  locale,
  onElapsed,
}: {
  targetIso: string;
  locale: Locale;
  onElapsed?: () => void;
}) {
  const [rem, setRem] = useState(() => computeRemaining(targetIso));

  useEffect(() => {
    setRem(computeRemaining(targetIso));
    const timer = setInterval(() => {
      const next = computeRemaining(targetIso);
      setRem(next);
      if (next.diff === 0 && onElapsed) {
        onElapsed();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [targetIso, onElapsed]);

  const labels =
    locale === 'ar'
      ? { d: 'يوم', h: 'ساعة', m: 'دقيقة', s: 'ثانية' }
      : { d: 'Days', h: 'Hrs', m: 'Min', s: 'Sec' };

  const blocks = [
    { val: rem.days, lbl: labels.d },
    { val: rem.hours, lbl: labels.h },
    { val: rem.minutes, lbl: labels.m },
    { val: rem.seconds, lbl: labels.s },
  ];

  return (
    <div className="grid grid-cols-4 gap-2" dir="ltr">
      {blocks.map((b) => (
        <div
          key={b.lbl}
          className="bg-[#F5F0E5] border border-[#173729]/15 rounded-xl py-2 px-1 text-center"
        >
          <div className="text-lg sm:text-xl font-bold text-[#173729] tabular-nums">
            {String(b.val).padStart(2, '0')}
          </div>
          <div className="text-[10px] sm:text-xs text-[#202622]/70">{b.lbl}</div>
        </div>
      ))}
    </div>
  );
}
