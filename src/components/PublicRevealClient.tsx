'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  HelpCircle,
  Lock,
  Sparkles,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import type { GuessResultRow } from '@/lib/services/guesses';
import { useT } from './I18nProvider';
import { formatEventDateTime } from '@/lib/timezone';
import { GiftCrest, HollyCorner, PineDivider } from './SantaMotif';
import { LanguageToggle } from './LanguageToggle';
import { CountdownTimer } from './CountdownTimer';
import { StatusBadge } from './StatusBadge';
import { CopyButton } from './CopyButton';

export function PublicRevealClient({
  locale,
  revealed,
  canForceReveal = false,
  event,
  assignments,
  guessResults = [],
}: {
  locale: Locale;
  revealed: boolean;
  canForceReveal?: boolean;
  event: {
    id: string;
    slug: string;
    name: string;
    description: string | null;
    exchange_at: string;
    reveal_at: string;
    timezone: string;
    status: string;
    gift_budget: string | null;
    currency: string;
  };
  assignments: Array<{ giver: string; recipient: string }>;
  guessResults?: GuessResultRow[];
}) {
  const router = useRouter();
  const t = useT();
  const ArrowIcon = locale === 'ar' ? ArrowLeft : ArrowRight;

  const [showForceModal, setShowForceModal] = useState(false);
  const [forcePw, setForcePw] = useState('');
  const [forceLoading, setForceLoading] = useState(false);
  const [forceError, setForceError] = useState<string | null>(null);

  async function handleForceReveal(e: React.FormEvent) {
    e.preventDefault();
    setForceError(null);
    setForceLoading(true);
    try {
      const res = await fetch(`/api/events/${event.id}/force-reveal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: forcePw }),
      });
      if (!res.ok) {
        setForceError(
          res.status === 429 ? t('lookup.rateLimited') : t('lookup.wrongPassword')
        );
        return;
      }
      setShowForceModal(false);
      setForcePw('');
      router.refresh();
    } finally {
      setForceLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="px-4 py-3.5 flex items-center justify-between max-w-2xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <GiftCrest className="w-9 h-9" />
          <span className="font-bold text-sm sm:text-base text-white drop-shadow">
            {t('app.title')}
          </span>
        </div>
        <LanguageToggle locale={locale} variant="dark" />
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-6">
        <div className="ss-card-gold p-5 sm:p-8 space-y-5 ss-animate-in relative overflow-hidden">
          <HollyCorner className="w-12 h-12 absolute top-2 end-2 opacity-90 pointer-events-none" />

          <div className="text-center space-y-2 pt-2">
            <div className="flex justify-center">
              <StatusBadge status={event.status} locale={locale} />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B2E1A]">{event.name}</h1>
            <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[#1E2420]/75">
              <Calendar className="w-4 h-4 text-[#B91C1C]" />
              <span>{formatEventDateTime(event.exchange_at, event.timezone, locale)}</span>
            </div>
            <div className="pt-1 flex justify-center">
              <CopyButton
                text={`/event-reveal/${event.slug}`}
                locale={locale}
                label={t('event.publicRevealLink')}
              />
            </div>
          </div>

          <PineDivider />

          {!revealed ? (
            <div className="text-center space-y-4 py-3">
              <div className="w-14 h-14 rounded-full bg-red-100 text-[#B91C1C] mx-auto flex items-center justify-center border border-[#B91C1C]/20">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-[#0B2E1A]">{t('reveal.lockedTitle')}</h2>
              <p className="text-sm text-[#1E2420]/80 max-w-md mx-auto leading-relaxed">
                {t('reveal.lockedBody')}
              </p>
              <div className="max-w-sm mx-auto space-y-2 pt-2">
                <div className="text-xs font-bold text-[#14532D]">
                  {t('reveal.countdownLabel')}
                </div>
                <CountdownTimer
                  targetIso={event.reveal_at}
                  locale={locale}
                  onElapsed={() => router.refresh()}
                />
              </div>

              {canForceReveal && (
                <div className="pt-3">
                  <button
                    type="button"
                    onClick={() => setShowForceModal(true)}
                    className="ss-btn-primary px-5 text-sm inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Unlock className="w-4 h-4 text-[#FDE68A]" />
                    <span>{t('reveal.forceBtn')}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-2 text-[#B91C1C] font-bold text-lg">
                {event.status === 'completed' ? (
                  <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                ) : (
                  <Sparkles className="w-5 h-5 text-[#D97706]" />
                )}
                <span>{t('reveal.publicTitle')}</span>
              </div>

              <div className="space-y-2.5">
                {assignments.map((pair, idx) => (
                  <div
                    key={`${pair.giver}-${pair.recipient}`}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className="ss-animate-in p-3.5 sm:p-4 rounded-xl bg-gradient-to-r from-[#14532D]/8 via-[#FBF7F0] to-[#B91C1C]/8 border border-[#14532D]/20 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#1E2420]/60">{t('reveal.giver')}</div>
                      <div className="font-bold text-[#0B2E1A] text-sm sm:text-base truncate">
                        {pair.giver}
                      </div>
                    </div>

                    <ArrowIcon className="w-5 h-5 text-[#B91C1C] shrink-0" />

                    <div className="min-w-0 text-end">
                      <div className="text-[11px] text-[#1E2420]/60">
                        {t('reveal.recipient')}
                      </div>
                      <div className="font-bold text-[#14532D] text-sm sm:text-base truncate">
                        {pair.recipient}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {guessResults.length > 0 && (
                <div className="pt-5 border-t border-[#14532D]/15 space-y-3">
                  <div className="flex items-center justify-center gap-2 text-[#14532D] font-bold text-base sm:text-lg">
                    <HelpCircle className="w-5 h-5 text-[#B91C1C]" />
                    <span>{t('guess.resultsTableTitle')}</span>
                  </div>

                  {/* Mobile-first cards (below 640px) */}
                  <div className="space-y-2.5 sm:hidden">
                    {guessResults.map((row) => (
                      <div
                        key={row.participantId}
                        className="p-3.5 rounded-xl bg-[#FBF7F0] border border-[#14532D]/15 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-[#0B2E1A] truncate">
                            {row.participantName}
                          </span>
                          {row.isCorrect === true ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{t('guess.correctBadge')}</span>
                            </span>
                          ) : row.isCorrect === false ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-xs font-bold shrink-0">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{t('guess.wrongBadge')}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-stone-200 text-stone-700 text-xs font-semibold shrink-0">
                              {t('guess.noGuess')}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[#14532D]/10">
                          <div className="min-w-0">
                            <div className="text-[#1E2420]/60">{t('guess.actualCol')}</div>
                            <div className="font-semibold text-[#14532D] truncate">
                              {row.actualSantaName || '—'}
                            </div>
                          </div>
                          <div className="min-w-0">
                            <div className="text-[#1E2420]/60">{t('guess.guessCol')}</div>
                            <div className="font-semibold text-[#0B2E1A] truncate">
                              {row.guessedSantaName || t('guess.noGuess')}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Tablet/Desktop table */}
                  <div className="hidden sm:block rounded-xl border border-[#14532D]/15 overflow-hidden">
                    <table className="w-full text-sm text-start">
                      <thead className="bg-[#14532D]/10 text-[#0B2E1A] text-xs font-bold">
                        <tr>
                          <th className="py-2.5 px-3 text-start">{t('guess.participantCol')}</th>
                          <th className="py-2.5 px-3 text-start">{t('guess.actualCol')}</th>
                          <th className="py-2.5 px-3 text-start">{t('guess.guessCol')}</th>
                          <th className="py-2.5 px-3 text-start">{t('guess.resultCol')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#14532D]/10 bg-white">
                        {guessResults.map((row) => (
                          <tr key={row.participantId}>
                            <td className="py-2.5 px-3 font-bold text-[#0B2E1A]">
                              {row.participantName}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#14532D]">
                              {row.actualSantaName || '—'}
                            </td>
                            <td className="py-2.5 px-3 text-[#1E2420]">
                              {row.guessedSantaName || (
                                <span className="text-stone-400">{t('guess.noGuess')}</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              {row.isCorrect === true ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{t('guess.correctBadge')}</span>
                                </span>
                              ) : row.isCorrect === false ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-xs font-bold">
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>{t('guess.wrongBadge')}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-600 text-xs font-semibold">
                                  {t('guess.noGuess')}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {showForceModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[#B91C1C]">
                <Unlock className="w-5 h-5" />
                <span>{t('reveal.forceTitle')}</span>
              </div>
              <button type="button" onClick={() => setShowForceModal(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[#1E2420]/80 leading-relaxed">
              {t('reveal.forcePrompt')}
            </p>
            {forceError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
                {forceError}
              </div>
            )}
            <form onSubmit={handleForceReveal} className="space-y-3">
              <input
                type="password"
                required
                autoFocus
                dir="ltr"
                value={forcePw}
                onChange={(e) => setForcePw(e.target.value)}
                placeholder={t('lookup.passwordLabel')}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#14532D]/20 bg-[#FBF7F0] text-sm"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={forceLoading}
                  className="flex-1 ss-btn-primary text-sm cursor-pointer disabled:opacity-60"
                >
                  {forceLoading ? t('common.loading') : t('reveal.forceBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowForceModal(false)}
                  className="px-4 min-h-[44px] rounded-xl border border-[#14532D]/20 text-sm cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
