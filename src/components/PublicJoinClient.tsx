'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Calendar, CheckCircle2, Gift, Lock, ShieldAlert, Sparkles } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { useT } from './I18nProvider';
import { formatEventDateTime } from '@/lib/timezone';
import { GiftCrest, HollyCorner, PineDivider } from './SantaMotif';
import { LanguageToggle } from './LanguageToggle';
import { RulesCard } from './RulesCard';

interface PublicEventInfo {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  exchange_at: string;
  timezone: string;
  gift_budget: string | null;
  currency: string;
  registration_open: boolean;
}

function getClientDeviceTraits() {
  if (typeof window === 'undefined') return undefined;
  const w = window.screen?.width || 0;
  const h = window.screen?.height || 0;
  const screen = w && h ? `${Math.min(w, h)}x${Math.max(w, h)}` : '';
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  return { screen, timezone };
}

export function PublicJoinClient({
  locale,
  event,
  initialDeviceLocked = false,
}: {
  locale: Locale;
  event: PublicEventInfo;
  initialDeviceLocked?: boolean;
}) {
  const t = useT();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [clarificationNote, setClarificationNote] = useState('');
  const [needsDuplicateConfirm, setNeedsDuplicateConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [registeredName, setRegisteredName] = useState<string | null>(null);
  const [deviceLocked, setDeviceLocked] = useState(initialDeviceLocked);
  const [checkingDevice, setCheckingDevice] = useState(!initialDeviceLocked);

  useEffect(() => {
    if (initialDeviceLocked) {
      setCheckingDevice(false);
      return;
    }

    let cancelled = false;
    const storageKey = `ss_joined_${event.id}`;
    try {
      if (window.localStorage.getItem(storageKey) === '1') {
        setDeviceLocked(true);
        setCheckingDevice(false);
        return;
      }
    } catch {
      // Ignore storage restrictions
    }

    const traits = getClientDeviceTraits();
    const qs = new URLSearchParams();
    if (traits?.screen) qs.set('screen', traits.screen);
    if (traits?.timezone) qs.set('tz', traits.timezone);

    fetch(`/api/events/${event.id}/register?${qs.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data?.already_registered_device) {
          setDeviceLocked(true);
        }
      })
      .catch(() => {
        // Ignore transient network check errors
      })
      .finally(() => {
        if (!cancelled) setCheckingDevice(false);
      });

    return () => {
      cancelled = true;
    };
  }, [event.id, initialDeviceLocked]);

  async function submitRegistration(confirmDuplicate: boolean) {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/events/${event.id}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          clarificationNote: clarificationNote || null,
          confirmDuplicate,
          deviceTraits: getClientDeviceTraits(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === 'ALREADY_REGISTERED_DEVICE') {
          setDeviceLocked(true);
          try {
            window.localStorage.setItem(`ss_joined_${event.id}`, '1');
          } catch {
            // ignore
          }
          return;
        }
        if (data.error === 'DUPLICATE_NAME') {
          setNeedsDuplicateConfirm(true);
          return;
        }
        if (data.error === 'REGISTRATION_CLOSED') {
          setErrorMsg(t('reg.closedTitle'));
          return;
        }
        setErrorMsg(t('val.requiredFields'));
        return;
      }

      try {
        window.localStorage.setItem(`ss_joined_${event.id}`, '1');
      } catch {
        // ignore
      }
      setRegisteredName(data.participant?.display_name || `${firstName} ${lastName}`);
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
        <div className="w-full max-w-md ss-card-gold p-5 sm:p-7 space-y-5 ss-animate-in relative overflow-hidden">
          <HollyCorner className="w-11 h-11 absolute top-2 end-2 opacity-90 pointer-events-none" />

          <div className="text-center space-y-1.5 pt-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#B91C1C]/10 text-[#B91C1C] text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('app.title')}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0B2E1A]">{event.name}</h1>
            {event.description && (
              <p className="text-sm text-[#1E2420]/75">{event.description}</p>
            )}
          </div>

          <div className="bg-[#14532D]/8 border border-[#14532D]/20 rounded-xl p-3.5 space-y-2 text-xs sm:text-sm text-[#0B2E1A]">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#B91C1C] shrink-0" />
              <span className="font-medium">
                {formatEventDateTime(event.exchange_at, event.timezone, locale)}
              </span>
            </div>
            {event.gift_budget && (
              <div className="flex items-center gap-2">
                <Gift className="w-4 h-4 text-[#15803D] shrink-0" />
                <span>
                  {t('event.giftBudget')}:{' '}
                  <strong className="text-[#B91C1C]">
                    {event.gift_budget} {event.currency}
                  </strong>
                </span>
              </div>
            )}
          </div>

          <PineDivider />

          {registeredName ? (
            <div className="text-center space-y-4 py-2 ss-animate-in">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-[#15803D] mx-auto flex items-center justify-center border-2 border-[#15803D]/30">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-lg font-bold text-[#0B2E1A]">{t('reg.successTitle')}</h2>
              <p className="text-lg font-extrabold text-[#B91C1C]">{registeredName}</p>
              <p className="text-sm text-[#1E2420]/80 leading-relaxed">
                {t('reg.successBody')}
              </p>
              <RulesCard />
            </div>
          ) : deviceLocked ? (
            <div
              role="alert"
              className="p-5 rounded-2xl bg-red-50 border-2 border-red-500 text-center space-y-3 ss-animate-in"
            >
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-700 mx-auto flex items-center justify-center">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <p className="text-sm sm:text-base font-bold text-red-700 leading-relaxed">
                {t('reg.alreadyRegisteredDevice')}
              </p>
            </div>
          ) : !event.registration_open ? (
            <div className="text-center space-y-2.5 py-4">
              <div className="w-12 h-12 rounded-full bg-red-100 text-[#B91C1C] mx-auto flex items-center justify-center">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-[#0B2E1A]">{t('reg.closedTitle')}</h2>
              <p className="text-sm text-[#1E2420]/75 leading-relaxed">
                {t('reg.closedBody')}
              </p>
            </div>
          ) : checkingDevice ? (
            <div className="py-8 text-center text-sm text-[#1E2420]/70 font-medium">
              {t('common.loading')}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitRegistration(needsDuplicateConfirm);
              }}
              className="space-y-4"
            >
              <div className="text-center">
                <h2 className="font-bold text-base text-[#14532D]">{t('reg.welcomeTitle')}</h2>
                <p className="text-xs sm:text-sm text-[#1E2420]/75 mt-0.5">
                  {t('reg.joinPrompt')}
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm font-medium flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-[#0B2E1A] mb-1">
                  {t('reg.firstName')} *
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => {
                    setFirstName(e.target.value);
                    setNeedsDuplicateConfirm(false);
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#14532D]/25 bg-[#FBF7F0] text-base focus:outline-none focus:border-[#B91C1C]"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0B2E1A] mb-1">
                  {t('reg.lastName')} *
                </label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => {
                    setLastName(e.target.value);
                    setNeedsDuplicateConfirm(false);
                  }}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#14532D]/25 bg-[#FBF7F0] text-base focus:outline-none focus:border-[#B91C1C]"
                />
              </div>

              {needsDuplicateConfirm && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2.5 ss-animate-in">
                  <p className="text-xs sm:text-sm text-amber-950 font-medium leading-relaxed">
                    {t('reg.duplicateWarning')}
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-amber-950 mb-1">
                      {t('reg.clarificationNote')}
                    </label>
                    <input
                      type="text"
                      required
                      value={clarificationNote}
                      onChange={(e) => setClarificationNote(e.target.value)}
                      placeholder={locale === 'ar' ? 'مثلاً: الصغير أو فرع المعادي' : 'e.g. Jr. or Dept B'}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-amber-400 bg-white text-sm"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full ss-btn-primary text-base cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? t('common.loading')
                  : needsDuplicateConfirm
                    ? t('reg.confirmDifferentPerson')
                    : t('reg.submit')}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
