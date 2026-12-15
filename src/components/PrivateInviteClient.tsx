'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, EyeOff, Gift, Lock, ShieldAlert, Sparkles } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { useT } from './I18nProvider';
import { formatEventDateTime } from '@/lib/timezone';
import type { InvitationViewState } from '@/lib/services/invitations';
import { GiftCrest, HollyCorner, PineDivider } from './SantaMotif';
import { LanguageToggle } from './LanguageToggle';
import { RulesCard } from './RulesCard';

export function PrivateInviteClient({
  locale,
  token,
  initialState,
}: {
  locale: Locale;
  token: string;
  initialState: InvitationViewState;
}) {
  const t = useT();
  const [state, setState] = useState<InvitationViewState>(initialState);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [privacyHidden, setPrivacyHidden] = useState(false);
  const [captureWarning, setCaptureWarning] = useState(false);

  const isMatchVisible = state.state === 'redeemed_same_session';

  useEffect(() => {
    if (!isMatchVisible) return;

    const triggerWarning = () => setCaptureWarning(true);
    const handleVisibility = () => {
      if (document.hidden) setPrivacyHidden(true);
    };
    const handleBlur = () => setPrivacyHidden(true);

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        e.key === 'PrintScreen' ||
        ((e.ctrlKey || e.metaKey) && (key === 'c' || key === 'p' || key === 's' || key === 'u'))
      ) {
        e.preventDefault();
        setPrivacyHidden(true);
        triggerWarning();
      }
    };

    const handleCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      triggerWarning();
    };

    let origGetDisplayMedia: typeof navigator.mediaDevices.getDisplayMedia | undefined;
    const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (mediaDevices && typeof mediaDevices.getDisplayMedia === 'function') {
      origGetDisplayMedia = mediaDevices.getDisplayMedia.bind(mediaDevices);
      mediaDevices.getDisplayMedia = async (...args) => {
        setPrivacyHidden(true);
        triggerWarning();
        return origGetDisplayMedia!(...args);
      };
    }

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    document.addEventListener('copy', handleCopy);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      document.removeEventListener('copy', handleCopy);
      if (mediaDevices && origGetDisplayMedia) {
        mediaDevices.getDisplayMedia = origGetDisplayMedia;
      }
    };
  }, [isMatchVisible]);

  async function handleRevealClick() {
    if (state.state !== 'ready' || redeeming) return;
    setRedeeming(true);
    try {
      const res = await fetch(`/api/invitations/${encodeURIComponent(token)}/redeem`, {
        method: 'POST',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) {
          setState({ state: 'already_redeemed', eventName: state.event.name });
        } else {
          setState({ state: 'invalid_or_revoked' });
        }
        return;
      }
      setState({
        state: 'redeemed_same_session',
        event: state.event,
        participant: state.participant,
        recipient: { displayName: body.recipientName },
      });
    } finally {
      setRedeeming(false);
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

          {state.state === 'invalid_or_revoked' && (
            <div className="text-center space-y-3 py-4">
              <div className="w-12 h-12 rounded-full bg-red-100 text-[#B91C1C] mx-auto flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h1 className="text-xl font-bold text-[#0B2E1A]">
                {t('invite.invalidOrRevokedTitle')}
              </h1>
              <p className="text-sm text-[#1E2420]/80 leading-relaxed">
                {t('invite.invalidOrRevokedBody')}
              </p>
            </div>
          )}

          {state.state === 'already_redeemed' && (
            <div className="text-center space-y-3 py-4">
              <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 mx-auto flex items-center justify-center">
                <Lock className="w-6 h-6" />
              </div>
              <div className="text-xs font-bold text-[#B91C1C]">{state.eventName}</div>
              <h1 className="text-xl font-bold text-[#0B2E1A]">
                {t('invite.alreadyUsedTitle')}
              </h1>
              <p className="text-sm text-[#1E2420]/80 leading-relaxed">
                {t('invite.alreadyUsedBody')}
              </p>
            </div>
          )}

          {(state.state === 'ready' || state.state === 'redeemed_same_session') && (
            <>
              <div className="text-center space-y-1 pt-2">
                <div className="text-xs font-bold text-[#B91C1C] uppercase tracking-wider">
                  {state.event.name}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#0B2E1A]">
                  {t('invite.welcome')} {state.participant.displayName}
                </h1>
              </div>

              <div className="bg-[#14532D]/8 border border-[#14532D]/20 rounded-xl p-3.5 space-y-1.5 text-xs sm:text-sm text-[#0B2E1A]">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#B91C1C] shrink-0" />
                  <span className="font-medium">
                    {formatEventDateTime(state.event.exchangeAt, state.event.timezone, locale)}
                  </span>
                </div>
                {state.event.giftBudget && (
                  <div className="flex items-center gap-2">
                    <Gift className="w-4 h-4 text-[#15803D] shrink-0" />
                    <span>
                      {t('event.giftBudget')}:{' '}
                      <strong className="text-[#B91C1C]">
                        {state.event.giftBudget} {state.event.currency}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              <PineDivider />

              {state.state === 'ready' ? (
                !rulesAccepted ? (
                  <div className="space-y-4 ss-animate-in">
                    <RulesCard />
                    <button
                      type="button"
                      onClick={() => setRulesAccepted(true)}
                      className="w-full ss-btn-green text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer px-4"
                    >
                      <CheckCircle2 className="w-5 h-5 text-[#FDE68A] shrink-0" />
                      <span>{t('rules.acceptBtn')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4 text-center ss-animate-in">
                    <div className="flex justify-center">
                      <div className="ss-gift-float">
                        <GiftCrest className="w-16 h-16" />
                      </div>
                    </div>
                    <p className="text-sm text-[#1E2420]/85 leading-relaxed">
                      {t('invite.readyText')}
                    </p>
                    <button
                      type="button"
                      disabled={redeeming}
                      onClick={handleRevealClick}
                      className="w-full ss-btn-primary text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <Sparkles className="w-5 h-5 text-[#FDE68A]" />
                      <span>{redeeming ? t('common.loading') : t('invite.revealBtn')}</span>
                    </button>
                  </div>
                )
              ) : (
                <div className="space-y-4">
                  {captureWarning && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{t('sec.captureWarning')}</span>
                    </div>
                  )}

                  <div
                    onContextMenu={(e) => e.preventDefault()}
                    onDragStart={(e) => e.preventDefault()}
                    onCopy={(e) => {
                      e.preventDefault();
                      setCaptureWarning(true);
                    }}
                    className="relative rounded-2xl bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#14532D] text-white p-6 text-center space-y-2 border-2 border-[#FDE68A]/70 shadow-xl ss-protected-secret ss-no-print"
                  >
                    {privacyHidden ? (
                      <button
                        type="button"
                        onClick={() => setPrivacyHidden(false)}
                        className="w-full py-5 flex flex-col items-center justify-center gap-2 text-[#FFFDF9] cursor-pointer"
                      >
                        <EyeOff className="w-6 h-6 text-[#FDE68A]" />
                        <span className="text-xs sm:text-sm leading-relaxed">
                          {t('sec.hiddenOnBlur')}
                        </span>
                      </button>
                    ) : (
                      <div className="ss-animate-in">
                        <div className="text-xs text-[#FDE68A] font-bold">
                          {t('invite.yourPersonIs')}
                        </div>
                        <div className="text-2xl sm:text-3xl font-extrabold text-white mt-2 tracking-tight drop-shadow">
                          {state.recipient.displayName}
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-center text-[#14532D] font-semibold">
                    {t('invite.sessionBoundNotice')}
                  </p>
                  <p className="text-[11px] text-center text-[#1E2420]/65 leading-relaxed">
                    {t('sec.disclaimer')}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
