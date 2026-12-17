'use client';

import { useState } from 'react';
import { Calendar, CheckCircle2, HelpCircle, Lock, ShieldAlert, Sparkles, XCircle } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { useT } from './I18nProvider';
import { formatEventDateTime } from '@/lib/timezone';
import type { GuessPageState } from '@/lib/services/guesses';
import { GiftCrest, HollyCorner, PineDivider } from './SantaMotif';
import { LanguageToggle } from './LanguageToggle';

export function GuessClient({
  locale,
  token,
  initialState,
}: {
  locale: Locale;
  token: string;
  initialState: GuessPageState;
}) {
  const t = useT();
  const [state, setState] = useState<GuessPageState>(initialState);
  const [selectedId, setSelectedId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (state.state !== 'ready_to_guess' || !selectedId || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/guesses/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ guessedSantaParticipantId: selectedId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) {
          // Refresh state cleanly from server
          const freshRes = await fetch(`/api/guesses/${encodeURIComponent(token)}`, {
            cache: 'no-store',
          });
          if (freshRes.ok) {
            setState(await freshRes.json());
            return;
          }
        }
        setErrorMsg(t('val.requiredFields'));
        return;
      }

      setState({
        state: 'submitted_waiting',
        event: state.event,
        participant: state.participant,
        guessedSantaName: body.guessedSantaName,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="px-4 py-3.5 flex items-center justify-between max-w-lg w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <GiftCrest className="w-9 h-9" />
          <span className="font-bold text-sm sm:text-base text-white drop-shadow">
            {t('app.title')}
          </span>
        </div>
        <LanguageToggle locale={locale} variant="dark" />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-md ss-card-gold p-5 sm:p-8 space-y-5 ss-animate-in relative overflow-hidden">
          <HollyCorner className="w-11 h-11 absolute top-2 end-2 opacity-90 pointer-events-none" />

          {state.state === 'invalid' && (
            <div className="text-center space-y-3 py-4">
              <div className="w-12 h-12 rounded-full bg-red-100 text-[#B91C1C] mx-auto flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h1 className="text-lg font-bold text-[#0B2E1A]">{t('guess.invalidLink')}</h1>
            </div>
          )}

          {state.state !== 'invalid' && (
            <>
              <div className="text-center space-y-1 pt-2">
                <div className="text-xs font-bold text-[#B91C1C] uppercase tracking-wider">
                  {state.event.name}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#0B2E1A]">
                  {t('invite.welcome')} {state.participant.displayName}
                </h1>
              </div>

              <div className="bg-[#14532D]/8 border border-[#14532D]/20 rounded-xl p-3 text-xs sm:text-sm text-[#0B2E1A] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#B91C1C] shrink-0" />
                <span className="font-medium">
                  {formatEventDateTime(state.event.exchangeAt, state.event.timezone, locale)}
                </span>
              </div>

              <PineDivider />

              {state.state === 'ready_to_guess' && (
                <form onSubmit={handleSubmit} className="space-y-4 ss-animate-in">
                  <div className="text-center space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#B91C1C]/10 text-[#B91C1C] text-xs font-bold">
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>{t('guess.title')}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#1E2420]/80 leading-relaxed">
                      {t('guess.funIntro')}
                    </p>
                    <h2 className="text-base sm:text-lg font-bold text-[#0B2E1A] pt-1">
                      {t('guess.question')}
                    </h2>
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
                      {errorMsg}
                    </div>
                  )}

                  <div className="max-h-64 overflow-y-auto divide-y divide-[#14532D]/10 border border-[#14532D]/20 rounded-2xl bg-[#FBF7F0]/70">
                    {state.candidates.map((cand) => {
                      const active = selectedId === cand.id;
                      return (
                        <label
                          key={cand.id}
                          className={`flex items-center gap-3 p-3.5 cursor-pointer text-sm sm:text-base transition-colors ${
                            active
                              ? 'bg-[#B91C1C]/10 font-bold text-[#0B2E1A]'
                              : 'hover:bg-white/70 text-[#1E2420]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="santaGuess"
                            value={cand.id}
                            checked={active}
                            onChange={() => setSelectedId(cand.id)}
                            className="w-4 h-4 accent-[#B91C1C] shrink-0"
                          />
                          <span className="truncate">{cand.displayName}</span>
                        </label>
                      );
                    })}
                  </div>

                  <button
                    type="submit"
                    disabled={!selectedId || submitting}
                    className="w-full ss-btn-primary text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-5 h-5 text-[#FDE68A]" />
                    <span>{submitting ? t('common.loading') : t('guess.submitBtn')}</span>
                  </button>
                </form>
              )}

              {state.state === 'submitted_waiting' && (
                <div className="text-center space-y-4 py-2 ss-animate-in">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 text-[#15803D] mx-auto flex items-center justify-center border-2 border-[#15803D]/30">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-[#0B2E1A] leading-relaxed">
                    {t('guess.submittedTitle')}
                  </h2>

                  <div className="p-4 rounded-2xl bg-[#14532D]/10 border border-[#14532D]/20 space-y-1">
                    <div className="text-xs text-[#1E2420]/70 font-semibold">
                      {t('guess.yourGuessLabel')}
                    </div>
                    <div className="text-xl font-extrabold text-[#B91C1C]">
                      {state.guessedSantaName}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs sm:text-sm text-amber-950 font-semibold flex items-center justify-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>{t('guess.waitingSecret')}</span>
                  </div>
                </div>
              )}

              {state.state === 'revealed_result' && (
                <div className="space-y-4 text-center ss-animate-in">
                  <div
                    className={`w-14 h-14 rounded-full mx-auto flex items-center justify-center border-2 ${
                      !state.hasGuessed
                        ? 'bg-stone-100 text-stone-600 border-stone-300'
                        : state.isCorrect
                          ? 'bg-emerald-100 text-[#15803D] border-emerald-400'
                          : 'bg-red-100 text-[#B91C1C] border-red-400'
                    }`}
                  >
                    {!state.hasGuessed ? (
                      <HelpCircle className="w-7 h-7" />
                    ) : state.isCorrect ? (
                      <CheckCircle2 className="w-8 h-8" />
                    ) : (
                      <XCircle className="w-8 h-8" />
                    )}
                  </div>

                  {state.hasGuessed && (
                    <div
                      className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-extrabold border ${
                        state.isCorrect
                          ? 'bg-emerald-100 text-[#15803D] border-emerald-400'
                          : 'bg-red-100 text-[#B91C1C] border-red-400'
                      }`}
                    >
                      <span>{state.isCorrect ? '✅' : '❌'}</span>
                      <span>
                        {state.isCorrect ? t('guess.correctBadge') : t('guess.wrongBadge')}
                      </span>
                    </div>
                  )}

                  <div className="p-4 rounded-2xl bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#14532D] text-white space-y-1.5 shadow-lg">
                    <div className="text-xs text-[#FDE68A] font-bold">
                      {t('guess.actualSantaLabel')}
                    </div>
                    <div className="text-2xl font-extrabold">
                      {state.actualSantaName || '—'}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#FBF7F0] border border-[#14532D]/20 space-y-1">
                    <div className="text-xs text-[#1E2420]/70 font-semibold">
                      {t('guess.yourGuessLabel')}
                    </div>
                    <div className="text-base font-bold text-[#0B2E1A]">
                      {state.guessedSantaName || t('guess.noGuess')}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
