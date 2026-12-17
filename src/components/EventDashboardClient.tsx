'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Eye,
  HelpCircle,
  History,
  Home,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  Shuffle,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { t as staticT } from '@/lib/i18n';
import { useT } from './I18nProvider';
import type { EventRecord } from '@/lib/services/events';
import type { EventGuessingStats } from '@/lib/services/guesses';
import {
  COMMON_TIMEZONES,
  formatEventDateTime,
  utcToZonedInputs,
} from '@/lib/timezone';
import { StatusBadge } from './StatusBadge';
import { CopyButton } from './CopyButton';
import { CountdownTimer } from './CountdownTimer';

interface ParticipantRow {
  id: string;
  first_name: string;
  last_name: string;
  display_name: string;
  clarification_note: string | null;
  duplicate_flagged: boolean;
  source: string;
  registered_at: string;
  invitationStatus: 'none' | 'pending' | 'redeemed' | 'revoked';
  redeemedAt: string | null;
  invitePath: string | null;
  guessPath: string | null;
  hasGuessed: boolean;
}

interface EventAdminRow {
  id: string;
  user_id: string;
  name: string;
  email: string;
}

interface DrawHistoryRow {
  id: string;
  draw_number: number;
  status: string;
  created_at: string;
  retired_at: string | null;
}

interface AuditLogRow {
  id: string;
  action: string;
  target_type: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  actor_name: string | null;
}

interface EventPayload {
  event: EventRecord;
  activeDraw: { id: string; draw_number: number; status: string; created_at: string } | null;
  participants: ParticipantRow[];
  admins: EventAdminRow[];
  drawHistory: DrawHistoryRow[];
  revealJob: {
    status: string;
    scheduled_for: string;
    attempts: number;
    last_error: string | null;
    executed_at: string | null;
  } | null;
  auditLogs: AuditLogRow[];
  history: Array<{ id: string; snapshot: Record<string, unknown>; recorded_at: string }>;
  guessingStats: EventGuessingStats;
}

type SectionTab = 'overview' | 'participants' | 'draw' | 'settings';

export function EventDashboardClient({
  locale,
  eventIdOrSlug,
  userRole,
  allEventAdmins,
  initialData,
}: {
  locale: Locale;
  eventIdOrSlug: string;
  userRole: 'global_owner' | 'event_admin';
  allEventAdmins: Array<{ id: string; name: string; email: string }>;
  initialData: EventPayload;
}) {
  const tFn = useT();
  const t = (key: Parameters<typeof staticT>[0], _loc?: Locale) => tFn(key);
  const [data, setData] = useState<EventPayload>(initialData);
  const [activeTab, setActiveTab] = useState<SectionTab>('overview');
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add/Edit participant state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [clarificationNote, setClarificationNote] = useState('');
  const [editingParticipant, setEditingParticipant] = useState<ParticipantRow | null>(null);

  // Draw & Redraw state
  const [drawLoading, setDrawLoading] = useState(false);
  const [showRedrawConfirm, setShowRedrawConfirm] = useState(false);

  // Excluded pairs builder
  const [pairGiver, setPairGiver] = useState('');
  const [pairRecipient, setPairRecipient] = useState('');

  // Settings form state
  const initialZoned = utcToZonedInputs(initialData.event.exchange_at, initialData.event.timezone);
  const [evName, setEvName] = useState(initialData.event.name);
  const [evDesc, setEvDesc] = useState(initialData.event.description || '');
  const [evDate, setEvDate] = useState(initialZoned.date);
  const [evTime, setEvTime] = useState(initialZoned.time);
  const [evTz, setEvTz] = useState(initialData.event.timezone);
  const [evBudget, setEvBudget] = useState(initialData.event.gift_budget ?? '');
  const [evCurrency, setEvCurrency] = useState(initialData.event.currency);
  const [evImageUrl, setEvImageUrl] = useState(initialData.event.image_url || '');
  const [savingSettings, setSavingSettings] = useState(false);

  // SECRET SANTA lookup modal state
  const [lookupTarget, setLookupTarget] = useState<ParticipantRow | null>(null);
  const [lookupPassword, setLookupPassword] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<{
    giverName: string;
    recipientName: string;
    drawNumber: number;
  } | null>(null);

  // Force early reveal modal state
  const [showForceRevealModal, setShowForceRevealModal] = useState(false);
  const [forceRevealPw, setForceRevealPw] = useState('');
  const [forceRevealLoading, setForceRevealLoading] = useState(false);
  const [forceRevealError, setForceRevealError] = useState<string | null>(null);

  // Add Participant After Draw modal state
  const [showAddAfterModal, setShowAddAfterModal] = useState(false);
  const [addAfterStep, setAddAfterStep] = useState<'form' | 'confirm' | 'success'>('form');
  const [afterFirstName, setAfterFirstName] = useState('');
  const [afterLastName, setAfterLastName] = useState('');
  const [afterNote, setAfterNote] = useState('');
  const [switchParticipantId, setSwitchParticipantId] = useState('');
  const [addAfterLoading, setAddAfterLoading] = useState(false);
  const [addAfterError, setAddAfterError] = useState<string | null>(null);
  const [addAfterResult, setAddAfterResult] = useState<{
    participantCount: number;
    notifications: Array<{
      participantId: string;
      displayName: string;
      type: 'assignment_changed' | 'assignment_ready';
      invitePath: string;
    }>;
  } | null>(null);

  const reload = useCallback(async () => {
    const res = await fetch(`/api/events/${eventIdOrSlug}`);
    if (res.ok) {
      const fresh = (await res.json()) as EventPayload;
      setData(fresh);
      const z = utcToZonedInputs(fresh.event.exchange_at, fresh.event.timezone);
      setEvName(fresh.event.name);
      setEvDesc(fresh.event.description || '');
      setEvDate(z.date);
      setEvTime(z.time);
      setEvTz(fresh.event.timezone);
      setEvBudget(fresh.event.gift_budget ?? '');
      setEvCurrency(fresh.event.currency);
      setEvImageUrl(fresh.event.image_url || '');
    }
  }, [eventIdOrSlug]);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  const ev = data.event;
  const isLockedAfterReveal = ev.status === 'revealed' || ev.status === 'completed';
  const redeemedCount = data.participants.filter((p) => p.invitationStatus === 'redeemed').length;

  async function handleAddOrUpdateParticipant(e: React.FormEvent) {
    e.preventDefault();
    setBannerMsg(null);
    if (editingParticipant) {
      const res = await fetch(
        `/api/events/${ev.id}/participants/${editingParticipant.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            firstName,
            lastName,
            clarificationNote,
            duplicateFlagged: false,
          }),
        }
      );
      if (res.ok) {
        setEditingParticipant(null);
        setFirstName('');
        setLastName('');
        setClarificationNote('');
        await reload();
      }
    } else {
      const res = await fetch(`/api/events/${ev.id}/participants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, clarificationNote }),
      });
      if (res.ok) {
        setFirstName('');
        setLastName('');
        setClarificationNote('');
        await reload();
      }
    }
  }

  async function handleRemoveParticipant(participantId: string) {
    const res = await fetch(`/api/events/${ev.id}/participants/${participantId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await reload();
    } else {
      setBannerMsg({
        type: 'err',
        text: locale === 'ar' ? 'لا يمكن حذف المشارك الآن' : 'Cannot remove participant now',
      });
    }
  }

  async function handleToggleRegistration() {
    setBannerMsg(null);
    const res = await fetch(`/api/events/${ev.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ registrationOpen: !ev.registration_open }),
    });
    if (res.ok) await reload();
  }

  async function handleDraw(mode: 'initial' | 'redraw') {
    setBannerMsg(null);
    setDrawLoading(true);
    try {
      const res = await fetch(`/api/events/${ev.id}/draw`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        let msg = t('draw.impossibleConstraints', locale);
        if (body.error === 'NOT_ENOUGH_PARTICIPANTS') {
          msg = t('draw.notEnoughParticipants', locale);
        } else if (body.error === 'DRAW_LOCKED_AFTER_REVEAL') {
          msg = t('draw.disabledAfterReveal', locale);
        }
        setBannerMsg({ type: 'err', text: msg });
        return;
      }
      setShowRedrawConfirm(false);
      setBannerMsg({
        type: 'ok',
        text:
          locale === 'ar'
            ? `تم إنشاء السحب رقم ${body.draw.drawNumber} وتجهيز روابط الدعوة الخاصة!`
            : `Draw #${body.draw.drawNumber} generated with fresh private links!`,
      });
      await reload();
    } finally {
      setDrawLoading(false);
    }
  }

  async function handleReplaceInvite(participantId: string) {
    if (!window.confirm(t('inv.replaceConfirm', locale))) return;
    const res = await fetch(
      `/api/events/${ev.id}/invitations/${participantId}/replace`,
      { method: 'POST' }
    );
    if (res.ok) {
      setBannerMsg({
        type: 'ok',
        text:
          locale === 'ar'
            ? 'تم إلغاء الرابط القديم وإصدار رابط بديل جديد.'
            : 'Old link revoked and replacement invitation issued.',
      });
      await reload();
    }
  }

  async function handleToggleMutual(checked: boolean) {
    const res = await fetch(`/api/events/${ev.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preventMutualExchanges: checked }),
    });
    if (res.ok) await reload();
  }

  async function handleAddExcludedPair() {
    if (!pairGiver || !pairRecipient || pairGiver === pairRecipient) return;
    const nextPairs = [
      ...(ev.excluded_pairs || []),
      { giverId: pairGiver, recipientId: pairRecipient, bidirectional: true },
    ];
    const res = await fetch(`/api/events/${ev.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ excludedPairs: nextPairs }),
    });
    if (res.ok) {
      setPairGiver('');
      setPairRecipient('');
      await reload();
    }
  }

  async function handleRemoveExcludedPair(index: number) {
    const nextPairs = (ev.excluded_pairs || []).filter((_, i) => i !== index);
    const res = await fetch(`/api/events/${ev.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ excludedPairs: nextPairs }),
    });
    if (res.ok) await reload();
  }

  async function handleSaveEventSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/events/${ev.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: evName,
          description: evDesc || null,
          exchangeDate: isLockedAfterReveal ? undefined : evDate,
          exchangeTime: isLockedAfterReveal ? undefined : evTime,
          timezone: isLockedAfterReveal ? undefined : evTz,
          giftBudget: evBudget !== '' ? Number(evBudget) : null,
          currency: evCurrency,
          imageUrl: evImageUrl || null,
        }),
      });
      if (res.ok) {
        setBannerMsg({
          type: 'ok',
          text:
            locale === 'ar'
              ? 'تم حفظ إعدادات الفعالية وتحديث جدول الكشف التلقائي.'
              : 'Event settings saved and reveal schedule updated.',
        });
        await reload();
      } else {
        setBannerMsg({
          type: 'err',
          text: locale === 'ar' ? 'تعذر حفظ التغييرات' : 'Could not save settings',
        });
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleAssignAdmin(userId: string) {
    if (!userId) return;
    const res = await fetch(`/api/events/${ev.id}/admins`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    if (res.ok) await reload();
  }

  async function handleRemoveAdmin(userId: string) {
    const res = await fetch(`/api/events/${ev.id}/admins?userId=${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
    if (res.ok) await reload();
  }

  async function handleMarkCompleted() {
    const res = await fetch(`/api/events/${ev.id}/complete`, { method: 'POST' });
    if (res.ok) {
      await reload();
    }
  }

  async function handleVerifyLookup(e: React.FormEvent) {
    e.preventDefault();
    if (!lookupTarget) return;
    setLookupError(null);
    setLookupLoading(true);
    try {
      const res = await fetch(`/api/events/${ev.id}/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId: lookupTarget.id,
          password: lookupPassword,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) setLookupError(t('lookup.rateLimited', locale));
        else if (res.status === 404)
          setLookupError(
            locale === 'ar' ? 'لا يوجد سحب نشط لهذا المشارك' : 'No active assignment found'
          );
        else setLookupError(t('lookup.wrongPassword', locale));
        return;
      }
      setLookupResult(body);
      setLookupPassword('');
      await reload();
    } finally {
      setLookupLoading(false);
    }
  }

  function closeLookupModal() {
    setLookupTarget(null);
    setLookupPassword('');
    setLookupError(null);
    setLookupResult(null);
  }

  async function handleForceReveal(e: React.FormEvent) {
    e.preventDefault();
    setForceRevealError(null);
    setForceRevealLoading(true);
    try {
      const res = await fetch(`/api/events/${ev.id}/force-reveal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: forceRevealPw }),
      });
      if (!res.ok) {
        setForceRevealError(
          res.status === 429 ? t('lookup.rateLimited', locale) : t('lookup.wrongPassword', locale)
        );
        return;
      }
      setShowForceRevealModal(false);
      setForceRevealPw('');
      setBannerMsg({ type: 'ok', text: t('reveal.forceSuccess', locale) });
      await reload();
    } finally {
      setForceRevealLoading(false);
    }
  }

  function openAddAfterModal() {
    setShowAddAfterModal(true);
    setAddAfterStep('form');
    setAfterFirstName('');
    setAfterLastName('');
    setAfterNote('');
    setSwitchParticipantId('');
    setAddAfterError(null);
    setAddAfterResult(null);
  }

  function closeAddAfterModal() {
    setShowAddAfterModal(false);
    setAddAfterError(null);
  }

  async function handleConfirmAddAfterDraw() {
    setAddAfterError(null);
    setAddAfterLoading(true);
    try {
      const res = await fetch(`/api/events/${ev.id}/add-after-draw`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          switchParticipantId,
          firstName: afterFirstName,
          lastName: afterLastName,
          clarificationNote: afterNote || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (body.error === 'PARTICIPANT_ALREADY_EXISTS') {
          setAddAfterError(t('draw.addAfterAlreadyExists', locale));
        } else if (body.error === 'DRAW_LOCKED_AFTER_REVEAL') {
          setAddAfterError(t('draw.disabledAfterReveal', locale));
        } else {
          setAddAfterError(body.message || t('val.requiredFields', locale));
        }
        setAddAfterStep('form');
        return;
      }
      setAddAfterResult(body.result);
      setAddAfterStep('success');
      setBannerMsg({ type: 'ok', text: t('draw.addAfterSuccess', locale) });
      await reload();
    } finally {
      setAddAfterLoading(false);
    }
  }

  const navItems: Array<{ id: SectionTab; label: string; icon: typeof Home }> = [
    { id: 'overview', label: t('nav.overview', locale), icon: Home },
    { id: 'participants', label: t('nav.participants', locale), icon: Users },
    { id: 'draw', label: t('nav.draw', locale), icon: Shuffle },
    { id: 'settings', label: t('nav.settings', locale), icon: Settings },
  ];

  const participantNameById = new Map(data.participants.map((p) => [p.id, p.display_name]));

  return (
    <div className="pb-24 sm:pb-8 space-y-5">
      {/* Event Header Card */}
      <div className="ss-card-gold p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[#10271D] truncate">{ev.name}</h1>
              <StatusBadge status={ev.status} locale={locale} />
            </div>
            {ev.description && (
              <p className="text-sm text-[#202622]/75 mt-1">{ev.description}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <CopyButton
              text={`/join/${ev.slug}`}
              locale={locale}
              label={t('event.registrationLink', locale)}
              sharePrefix={
                locale === 'ar'
                  ? `السنة الجديدة قربت، فا ده وقت Secret Santa 🎅🏻🫰🏻\n\nاللي حابب يدخل ويلعب في ${ev.name} يخش يكتب اسمه هنا ❤️`
                  : `New Year is around the corner — it's Secret Santa time! 🎅🏻🫰🏻\n\nWant to join ${ev.name} and play? Enter your name here ❤️`
              }
            />
            <Link
              href={`/event-reveal/${ev.slug}`}
              className="px-3 min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#14532D]/20 bg-white text-[#14532D] text-xs sm:text-sm font-semibold hover:border-[#B91C1C]"
            >
              <Eye className="w-4 h-4 text-[#B91C1C]" />
              <span>{t('nav.reveal', locale)}</span>
            </Link>
            <CopyButton
              text={`/event-reveal/${ev.slug}`}
              locale={locale}
              label={t('event.publicRevealLink', locale)}
            />
            {!isLockedAfterReveal && (
              <button
                type="button"
                onClick={() => setShowForceRevealModal(true)}
                className="px-3 min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#B91C1C] text-white text-xs sm:text-sm font-bold hover:bg-[#991B1B] cursor-pointer"
              >
                <Unlock className="w-4 h-4 text-[#FDE68A]" />
                <span>{t('reveal.forceBtn', locale)}</span>
              </button>
            )}
          </div>
        </div>

        {/* Desktop Section Tabs */}
        <div className="hidden sm:flex items-center gap-2 mt-5 pt-4 border-t border-[#173729]/10">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-4 min-h-[42px] rounded-xl inline-flex items-center gap-2 text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#173729] text-white'
                    : 'bg-[#F5F0E5] text-[#173729] hover:bg-[#EAE2D0]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {bannerMsg && (
        <div
          role="alert"
          className={`p-3.5 rounded-xl border text-sm font-medium flex items-center justify-between gap-2 ${
            bannerMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-[#173729]'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button type="button" onClick={() => setBannerMsg(null)} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="ss-card p-3.5">
              <div className="text-xs text-[#202622]/65">{t('nav.participants', locale)}</div>
              <div className="text-2xl font-bold text-[#173729] mt-1">
                {data.participants.length}
              </div>
            </div>
            <div className="ss-card p-3.5">
              <div className="text-xs text-[#202622]/65">
                {locale === 'ar' ? 'حالة التسجيل' : 'Registration'}
              </div>
              <div className="text-sm font-bold text-[#173729] mt-2">
                {ev.registration_open
                  ? t('status.registration_open', locale)
                  : t('status.registration_closed', locale)}
              </div>
            </div>
            <div className="ss-card p-3.5">
              <div className="text-xs text-[#202622]/65">{t('nav.draw', locale)}</div>
              <div className="text-sm font-bold text-[#173729] mt-2">
                {data.activeDraw
                  ? `${t('draw.activeRun', locale)} ${data.activeDraw.draw_number}`
                  : locale === 'ar'
                    ? 'لم يتم السحب'
                    : 'Not drawn'}
              </div>
            </div>
            <div className="ss-card p-3.5">
              <div className="text-xs text-[#202622]/65">{t('nav.invitations', locale)}</div>
              <div className="text-2xl font-bold text-[#173729] mt-1">
                {redeemedCount}/{data.participants.length}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="ss-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 font-bold text-[#10271D]">
                <CalendarClock className="w-5 h-5 text-[#173729]" />
                <span>{t('event.exchangeDate', locale)}</span>
              </div>
              <p className="text-sm font-semibold text-[#173729]">
                {formatEventDateTime(ev.exchange_at, ev.timezone, locale)} ({ev.timezone})
              </p>
              <div className="text-xs text-[#202622]/70 pt-1">
                {t('event.revealDate', locale)}:{' '}
                <strong className="text-[#10271D]">
                  {formatEventDateTime(ev.reveal_at, ev.timezone, locale)}
                </strong>
              </div>
              {!isLockedAfterReveal && (
                <div className="pt-1">
                  <div className="text-xs font-medium text-[#202622]/70 mb-1.5">
                    {t('reveal.countdownLabel', locale)}
                  </div>
                  <CountdownTimer targetIso={ev.reveal_at} locale={locale} onElapsed={reload} />
                </div>
              )}
            </div>

            <div className="ss-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 font-bold text-[#10271D]">
                <Link2 className="w-5 h-5 text-[#173729]" />
                <span>{t('event.registrationLink', locale)}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F5F0E5] text-xs font-mono break-all" dir="ltr">
                /join/{ev.slug}
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton
                  text={`/join/${ev.slug}`}
                  locale={locale}
                  sharePrefix={
                    locale === 'ar'
                      ? `السنة الجديدة قربت، فا ده وقت Secret Santa 🎅🏻🫰🏻\n\nاللي حابب يدخل ويلعب في ${ev.name} يخش يكتب اسمه هنا ❤️`
                      : `New Year is around the corner — it's Secret Santa time! 🎅🏻🫰🏻\n\nWant to join ${ev.name} and play? Enter your name here ❤️`
                  }
                />
                <CopyButton
                  text={`/event-reveal/${ev.slug}`}
                  locale={locale}
                  label={t('event.publicRevealLink', locale)}
                  sharePrefix={
                    locale === 'ar'
                      ? `أخيراً وقت الحقيقة جه في Secret Santa! 🎅🏻✨\n\nاللي حابب يشوف مين كان بيهادي مين في ${ev.name} يخش هنا ❤️`
                      : `Reveal time is here for Secret Santa! 🎅🏻✨\n\nSee who gifted whom in ${ev.name} here ❤️`
                  }
                />
                {!isLockedAfterReveal && ev.status !== 'drawn' && (
                  <button
                    type="button"
                    onClick={handleToggleRegistration}
                    className="px-3.5 min-h-[42px] rounded-xl border border-[#173729]/20 bg-white text-sm font-semibold text-[#173729] hover:bg-[#F5F0E5] cursor-pointer"
                  >
                    {ev.registration_open
                      ? t('reg.toggleClose', locale)
                      : t('reg.toggleOpen', locale)}
                  </button>
                )}
              </div>
              {ev.gift_budget && (
                <div className="text-xs text-[#202622]/80 pt-1">
                  {t('event.giftBudget', locale)}:{' '}
                  <strong>
                    {ev.gift_budget} {ev.currency}
                  </strong>
                </div>
              )}
            </div>
          </div>

          {/* Guessing Statistics Section */}
          <div className="ss-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[#10271D]">
                <HelpCircle className="w-5 h-5 text-[#B91C1C]" />
                <span>{t('guess.statsTitle', locale)}</span>
              </div>
              {!data.guessingStats.revealed && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{t('guess.lockedUntilReveal', locale)}</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div className="p-3 rounded-xl bg-[#F5F0E5]/70 border border-[#173729]/10">
                <div className="text-[11px] text-[#202622]/70">{t('nav.participants', locale)}</div>
                <div className="text-xl font-bold text-[#173729] mt-0.5">
                  {data.guessingStats.totalParticipants}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F0E5]/70 border border-[#173729]/10">
                <div className="text-[11px] text-[#202622]/70">{t('guess.submittedCount', locale)}</div>
                <div className="text-xl font-bold text-[#173729] mt-0.5">
                  {data.guessingStats.submittedGuessesCount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F0E5]/70 border border-[#173729]/10">
                <div className="text-[11px] text-[#202622]/70">{t('guess.pendingCount', locale)}</div>
                <div className="text-xl font-bold text-[#B91C1C] mt-0.5">
                  {data.guessingStats.notGuessedCount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                <div className="text-[11px] text-emerald-900/75">{t('guess.correctCount', locale)}</div>
                <div className="text-xl font-bold text-emerald-800 mt-0.5">
                  {data.guessingStats.revealed ? data.guessingStats.correctGuessesCount : '🔒'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-red-50/70 border border-red-200/70">
                <div className="text-[11px] text-red-900/75">{t('guess.wrongCount', locale)}</div>
                <div className="text-xl font-bold text-red-800 mt-0.5">
                  {data.guessingStats.revealed ? data.guessingStats.incorrectGuessesCount : '🔒'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/70">
                <div className="text-[11px] text-amber-900/80">{t('guess.accuracy', locale)}</div>
                <div className="text-xl font-bold text-amber-900 mt-0.5">
                  {data.guessingStats.revealed && data.guessingStats.accuracyPercentage !== null
                    ? `${data.guessingStats.accuracyPercentage}%`
                    : '🔒'}
                </div>
              </div>
            </div>

            {data.guessingStats.revealed && data.guessingStats.results.length > 0 && (
              <div className="pt-2 space-y-2.5">
                <h4 className="font-bold text-xs sm:text-sm text-[#10271D]">
                  {t('guess.resultsTableTitle', locale)}
                </h4>

                {/* Mobile cards */}
                <div className="space-y-2 sm:hidden">
                  {data.guessingStats.results.map((row) => (
                    <div
                      key={row.participantId}
                      className="p-3 rounded-xl bg-[#F5F0E5]/60 border border-[#173729]/15 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#10271D] truncate">{row.participantName}</span>
                        {row.isCorrect === true ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t('guess.correctBadge', locale)}</span>
                          </span>
                        ) : row.isCorrect === false ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold shrink-0">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{t('guess.wrongBadge', locale)}</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-stone-200 text-stone-700 font-semibold shrink-0">
                            {t('guess.noGuess', locale)}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#173729]/10">
                        <div className="min-w-0">
                          <div className="text-[#202622]/60">{t('guess.actualCol', locale)}</div>
                          <div className="font-semibold text-[#173729] truncate">
                            {row.actualSantaName || '—'}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[#202622]/60">{t('guess.guessCol', locale)}</div>
                          <div className="font-semibold text-[#10271D] truncate">
                            {row.guessedSantaName || t('guess.noGuess', locale)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop table */}
                <div className="hidden sm:block rounded-xl border border-[#173729]/15 overflow-hidden">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-[#173729]/10 text-[#10271D] font-bold">
                      <tr>
                        <th className="py-2 px-3 text-start">{t('guess.participantCol', locale)}</th>
                        <th className="py-2 px-3 text-start">{t('guess.actualCol', locale)}</th>
                        <th className="py-2 px-3 text-start">{t('guess.guessCol', locale)}</th>
                        <th className="py-2 px-3 text-start">{t('guess.resultCol', locale)}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#173729]/10 bg-white">
                      {data.guessingStats.results.map((row) => (
                        <tr key={row.participantId}>
                          <td className="py-2 px-3 font-bold text-[#10271D]">{row.participantName}</td>
                          <td className="py-2 px-3 font-semibold text-[#173729]">
                            {row.actualSantaName || '—'}
                          </td>
                          <td className="py-2 px-3 text-[#202622]">
                            {row.guessedSantaName || t('guess.noGuess', locale)}
                          </td>
                          <td className="py-2 px-3">
                            {row.isCorrect === true ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{t('guess.correctBadge', locale)}</span>
                              </span>
                            ) : row.isCorrect === false ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold">
                                <XCircle className="w-3.5 h-3.5" />
                                <span>{t('guess.wrongBadge', locale)}</span>
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-semibold">
                                {t('guess.noGuess', locale)}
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

          {/* Reveal Status & Recent Audit Actions */}
          <div className="ss-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[#10271D]">
                <History className="w-5 h-5 text-[#173729]" />
                <span>{t('nav.history', locale)}</span>
              </div>
              {ev.status === 'revealed' && (
                <button
                  type="button"
                  onClick={handleMarkCompleted}
                  className="ss-btn-gold px-4 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t('event.markCompleted', locale)}</span>
                </button>
              )}
            </div>

            {data.revealJob && (
              <div className="text-xs bg-[#F5F0E5]/70 p-3 rounded-xl border border-[#173729]/10 flex flex-wrap items-center justify-between gap-2">
                <span>
                  {t('nav.reveal', locale)}: <strong>{data.revealJob.status}</strong> (
                  {formatEventDateTime(data.revealJob.scheduled_for, ev.timezone, locale)})
                </span>
                <Link
                  href={`/event-reveal/${ev.slug}`}
                  className="text-[#173729] font-semibold underline"
                >
                  /event-reveal/{ev.slug}
                </Link>
              </div>
            )}

            <div className="divide-y divide-[#173729]/10 max-h-56 overflow-y-auto">
              {data.auditLogs.length === 0 ? (
                <p className="text-xs text-[#202622]/60 py-2">—</p>
              ) : (
                data.auditLogs.slice(0, 10).map((log) => (
                  <div key={log.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[#173729]">{log.action}</span>
                      {log.actor_name && (
                        <span className="text-[#202622]/70"> • {log.actor_name}</span>
                      )}
                    </div>
                    <span className="text-[#202622]/60 shrink-0" dir="ltr">
                      {formatEventDateTime(log.created_at, ev.timezone, locale)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PARTICIPANTS & SECRET SANTA LOOKUP */}
      {activeTab === 'participants' && (
        <div className="space-y-4">
          {!isLockedAfterReveal && (
            <form onSubmit={handleAddOrUpdateParticipant} className="ss-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-[#10271D] flex items-center gap-2 text-base">
                  <UserPlus className="w-4 h-4 text-[#173729]" />
                  <span>
                    {editingParticipant ? t('common.edit', locale) : t('part.addManual', locale)}
                  </span>
                </h2>
                {editingParticipant && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingParticipant(null);
                      setFirstName('');
                      setLastName('');
                      setClarificationNote('');
                    }}
                    className="text-xs text-[#173729] underline cursor-pointer"
                  >
                    {t('common.cancel', locale)}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder={t('reg.firstName', locale)}
                  className="min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                />
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder={t('reg.lastName', locale)}
                  className="min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                />
                <input
                  type="text"
                  value={clarificationNote}
                  onChange={(e) => setClarificationNote(e.target.value)}
                  placeholder={`${t('reg.clarificationNote', locale)} (${t('common.optional', locale)})`}
                  className="min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                />
              </div>

              <button type="submit" className="ss-btn-primary px-5 text-sm cursor-pointer">
                {editingParticipant ? t('common.save', locale) : t('part.addManual', locale)}
              </button>
            </form>
          )}

          <div className="ss-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-[#10271D]">
                {t('nav.participants', locale)} ({data.participants.length})
              </h2>
              {data.activeDraw && !isLockedAfterReveal && (
                <button
                  type="button"
                  onClick={openAddAfterModal}
                  className="ss-btn-green px-3.5 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-[#FDE68A]" />
                  <span>{t('draw.addAfterBtn', locale)}</span>
                </button>
              )}
            </div>

            {data.participants.length === 0 ? (
              <p className="text-sm text-[#202622]/70 py-6 text-center">
                {t('part.empty', locale)}
              </p>
            ) : (
              <div className="divide-y divide-[#173729]/10">
                {data.participants.map((p) => (
                  <div
                    key={p.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#10271D] text-base">
                          {p.display_name}
                        </span>
                        {p.duplicate_flagged && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-300">
                            <AlertTriangle className="w-3 h-3" />
                            {t('part.duplicateBadge', locale)}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#202622]/65">
                        {p.source === 'admin_added'
                          ? t('part.adminAdded', locale)
                          : t('part.selfRegistered', locale)}{' '}
                        • {formatEventDateTime(p.registered_at, ev.timezone, locale)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {p.invitePath && (
                        <CopyButton text={p.invitePath} locale={locale} />
                      )}

                      {data.activeDraw && (
                        <button
                          type="button"
                          onClick={() => setLookupTarget(p)}
                          className="px-3 min-h-[42px] rounded-xl bg-[#10271D] text-[#C6A66B] border border-[#C6A66B]/60 text-xs font-bold tracking-wide inline-flex items-center gap-1.5 hover:bg-[#173729] cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>{t('part.secretSantaBtn', locale)}</span>
                        </button>
                      )}

                      {!isLockedAfterReveal && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingParticipant(p);
                              setFirstName(p.first_name);
                              setLastName(p.last_name);
                              setClarificationNote(p.clarification_note || '');
                            }}
                            aria-label={t('common.edit', locale)}
                            className="p-2.5 min-h-[42px] min-w-[42px] rounded-xl border border-[#173729]/20 text-[#173729] hover:bg-[#F5F0E5] cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveParticipant(p.id)}
                            aria-label={t('common.delete', locale)}
                            className="p-2.5 min-h-[42px] min-w-[42px] rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DRAW, REDRAW & INVITATION DISTRIBUTION */}
      {activeTab === 'draw' && (
        <div className="space-y-4">
          {/* Draw Controls */}
          <div className="ss-card-gold p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#10271D]">{t('nav.draw', locale)}</h2>
                <p className="text-xs text-[#202622]/75 mt-0.5">
                  {data.activeDraw
                    ? `${t('draw.activeRun', locale)} ${data.activeDraw.draw_number}`
                    : locale === 'ar'
                      ? 'سيتم إغلاق التسجيل تلقائياً بمجرد إجراء السحب الأول.'
                      : 'Registration closes automatically when the initial draw is generated.'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {!data.activeDraw ? (
                  <button
                    type="button"
                    disabled={drawLoading || isLockedAfterReveal}
                    onClick={() => handleDraw('initial')}
                    className="ss-btn-primary px-5 inline-flex items-center gap-2 text-sm cursor-pointer disabled:opacity-50"
                  >
                    <Shuffle className="w-4 h-4 text-[#C6A66B]" />
                    <span>{t('draw.generate', locale)}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={drawLoading || isLockedAfterReveal}
                      onClick={openAddAfterModal}
                      className="ss-btn-green px-4 text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <UserPlus className="w-4 h-4 text-[#FDE68A]" />
                      <span>{t('draw.addAfterBtn', locale)}</span>
                    </button>
                    <button
                      type="button"
                      disabled={drawLoading || isLockedAfterReveal}
                      onClick={() => setShowRedrawConfirm(true)}
                      className="px-4 min-h-[44px] rounded-xl bg-amber-600 text-white font-semibold text-sm inline-flex items-center gap-2 hover:bg-amber-700 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>{t('draw.redraw', locale)}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {isLockedAfterReveal && (
              <div className="p-3 rounded-xl bg-stone-100 text-xs text-stone-700 font-medium">
                {t('draw.disabledAfterReveal', locale)}
              </div>
            )}

            {/* Restrictions */}
            {!isLockedAfterReveal && (
              <div className="pt-3 border-t border-[#173729]/10 space-y-3">
                <label className="flex items-center gap-2.5 text-sm font-medium text-[#10271D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ev.prevent_mutual_exchanges}
                    onChange={(e) => handleToggleMutual(e.target.checked)}
                    className="w-4 h-4 accent-[#173729]"
                  />
                  <span>{t('event.preventMutual', locale)}</span>
                </label>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#10271D]">
                    {t('event.excludedPairs', locale)}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={pairGiver}
                      onChange={(e) => setPairGiver(e.target.value)}
                      className="flex-1 min-h-[42px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/50 text-xs"
                    >
                      <option value="">{locale === 'ar' ? 'اختر الشخص الأول' : 'Select Person A'}</option>
                      {data.participants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.display_name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={pairRecipient}
                      onChange={(e) => setPairRecipient(e.target.value)}
                      className="flex-1 min-h-[42px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/50 text-xs"
                    >
                      <option value="">{locale === 'ar' ? 'اختر الشخص الثاني' : 'Select Person B'}</option>
                      {data.participants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.display_name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddExcludedPair}
                      className="px-3.5 min-h-[42px] rounded-xl bg-[#173729] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{locale === 'ar' ? 'إضافة استثناء' : 'Exclude Pair'}</span>
                    </button>
                  </div>

                  {(ev.excluded_pairs || []).length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {ev.excluded_pairs.map((pair, idx) => (
                        <span
                          key={`${pair.giverId}-${pair.recipientId}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F5F0E5] border border-[#173729]/15 text-xs"
                        >
                          <span>
                            {participantNameById.get(pair.giverId) || pair.giverId} ↔{' '}
                            {participantNameById.get(pair.recipientId) || pair.recipientId}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveExcludedPair(idx)}
                            className="text-red-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Private Invitation Distribution List */}
          <div className="ss-card p-4 sm:p-5 space-y-3">
            <h3 className="font-bold text-[#10271D]">{t('nav.invitations', locale)}</h3>
            {!data.activeDraw ? (
              <p className="text-sm text-[#202622]/70 py-4">
                {locale === 'ar'
                  ? 'ستظهر روابط الدعوة الخاصة لكل مشارك هنا بعد إجراء السحب.'
                  : 'Private participant invitation links will appear here after generating the draw.'}
              </p>
            ) : (
              <div className="divide-y divide-[#173729]/10">
                {data.participants.map((p) => (
                  <div
                    key={p.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#10271D]">{p.display_name}</div>
                      <div className="text-xs mt-0.5 flex flex-wrap items-center gap-2">
                        {p.invitationStatus === 'pending' && (
                          <span className="text-amber-700 font-semibold">
                            • {t('inv.pending', locale)}
                          </span>
                        )}
                        {p.invitationStatus === 'redeemed' && (
                          <span className="text-emerald-700 font-semibold">
                            • {t('inv.redeemed', locale)}
                          </span>
                        )}
                        {p.invitationStatus === 'revoked' && (
                          <span className="text-red-700 font-semibold">
                            • {t('inv.revoked', locale)}
                          </span>
                        )}
                        <span
                          className={`font-semibold ${
                            p.hasGuessed ? 'text-emerald-700' : 'text-[#202622]/55'
                          }`}
                        >
                          • {p.hasGuessed ? t('guess.guessedStatus', locale) : t('guess.notGuessedStatus', locale)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {p.invitePath ? (
                        <CopyButton
                          text={p.invitePath}
                          locale={locale}
                          sharePrefix={
                            locale === 'ar'
                              ? `أهلاً يا ${p.display_name}! السحب خلص ووقتك جه في Secret Santa 🎅🏻🫰🏻\n\nخش افتح دعوتك الخاصة لوحدك من هنا وشوف هتجيب هدية لمين 🎁❤️`
                              : `Hey ${p.display_name}! The draw is done — it's your Secret Santa moment 🎅🏻🫰🏻\n\nOpen your private invite alone here to see who you're gifting 🎁❤️`
                          }
                        />
                      ) : !isLockedAfterReveal ? (
                        <button
                          type="button"
                          onClick={() => handleReplaceInvite(p.id)}
                          className="px-3 min-h-[42px] rounded-xl border border-[#173729]/20 bg-[#F5F0E5] text-[#173729] text-xs font-semibold hover:border-[#C6A66B] cursor-pointer"
                        >
                          {t('inv.replaceLink', locale)}
                        </button>
                      ) : null}

                      {p.guessPath && (
                        <CopyButton
                          text={p.guessPath}
                          locale={locale}
                          label={t('guess.linkBtn', locale)}
                          sharePrefix={
                            locale === 'ar'
                              ? `أهلاً يا ${p.display_name}! يلا نخمن مين السيكريت سانتا بتاعك 👀🎅🏻\n\nخش اختار تخمينك في فعالية ${ev.name} من هنا قبل ما النتايج تظهر ❤️`
                              : `Hey ${p.display_name}! Time to guess who your Secret Santa is 👀🎅🏻\n\nSubmit your secret guess for ${ev.name} here before the reveal ❤️`
                          }
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => setLookupTarget(p)}
                        className="px-3 min-h-[42px] rounded-xl bg-[#10271D] text-[#C6A66B] border border-[#C6A66B]/60 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>{t('part.secretSantaBtn', locale)}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Draw Run History */}
          {data.drawHistory.length > 0 && (
            <div className="ss-card p-4 sm:p-5 space-y-2">
              <h3 className="font-bold text-sm text-[#10271D]">
                {locale === 'ar' ? 'سجل السحوبات' : 'Draw Run History'}
              </h3>
              <div className="divide-y divide-[#173729]/10 text-xs">
                {data.drawHistory.map((dr) => (
                  <div key={dr.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      #{dr.draw_number} — {dr.status}
                    </span>
                    <span className="text-[#202622]/65" dir="ltr">
                      {formatEventDateTime(dr.created_at, ev.timezone, locale)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SETTINGS & EVENT ADMINS */}
      {activeTab === 'settings' && (
        <div className="space-y-4">
          <form onSubmit={handleSaveEventSettings} className="ss-card p-4 sm:p-5 space-y-4">
            <h2 className="text-lg font-bold text-[#10271D]">{t('nav.settings', locale)}</h2>

            <div>
              <label className="block text-xs font-semibold text-[#10271D] mb-1">
                {t('event.name', locale)}
              </label>
              <input
                type="text"
                required
                value={evName}
                onChange={(e) => setEvName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#10271D] mb-1">
                {t('event.description', locale)}
              </label>
              <textarea
                rows={2}
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
                className="w-full p-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#10271D] mb-1">
                  {t('event.exchangeDate', locale)}
                </label>
                <input
                  type="date"
                  dir="ltr"
                  disabled={isLockedAfterReveal}
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#10271D] mb-1">
                  {t('event.exchangeTime', locale)}
                </label>
                <input
                  type="time"
                  dir="ltr"
                  disabled={isLockedAfterReveal}
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#10271D] mb-1">
                  {t('event.timezone', locale)}
                </label>
                <select
                  dir="ltr"
                  disabled={isLockedAfterReveal}
                  value={evTz}
                  onChange={(e) => setEvTz(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm disabled:opacity-50"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#10271D] mb-1">
                  {t('event.giftBudget', locale)}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  dir="ltr"
                  value={evBudget}
                  onChange={(e) => setEvBudget(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#10271D] mb-1">
                  {t('event.currency', locale)}
                </label>
                <select
                  dir="ltr"
                  value={evCurrency}
                  onChange={(e) => setEvCurrency(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                >
                  {['EGP', 'USD', 'EUR', 'SAR', 'AED', 'GBP'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="ss-btn-primary px-6 text-sm cursor-pointer disabled:opacity-60"
            >
              {savingSettings ? t('common.loading', locale) : t('common.save', locale)}
            </button>
          </form>

          {userRole === 'global_owner' && (
            <div className="ss-card p-4 sm:p-5 space-y-3">
              <h3 className="font-bold text-[#10271D]">{t('nav.admins', locale)}</h3>
              <div className="flex gap-2">
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleAssignAdmin(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  defaultValue=""
                  className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                >
                  <option value="">
                    {locale === 'ar' ? '+ تعيين مشرف للفعالية' : '+ Assign Event Admin'}
                  </option>
                  {allEventAdmins
                    .filter((a) => !data.admins.some((ea) => ea.user_id === a.id))
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.email})
                      </option>
                    ))}
                </select>
              </div>

              <div className="divide-y divide-[#173729]/10">
                {data.admins.length === 0 ? (
                  <p className="text-xs text-[#202622]/60 py-2">
                    {locale === 'ar' ? 'لا يوجد مشرفون مخصصون بعد.' : 'No assigned admins yet.'}
                  </p>
                ) : (
                  data.admins.map((adm) => (
                    <div
                      key={adm.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-sm"
                    >
                      <div>
                        <div className="font-semibold text-[#10271D]">{adm.name}</div>
                        <div className="text-xs text-[#202622]/65" dir="ltr">
                          {adm.email}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAdmin(adm.user_id)}
                        className="px-3 min-h-[36px] rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
                      >
                        {t('common.delete', locale)}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-[#10271D] border-t border-[#C6A66B]/30 grid grid-cols-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
                active ? 'text-[#C6A66B]' : 'text-[#F5F0E5]/75'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Redraw Confirmation Dialog */}
      {showRedrawConfirm && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-700 font-bold text-lg">
              <ShieldAlert className="w-5 h-5" />
              <span>{t('draw.redrawConfirmTitle', locale)}</span>
            </div>
            <p className="text-sm text-[#202622]/85 leading-relaxed">
              {t('draw.redrawConfirmBody', locale)}
            </p>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={drawLoading}
                onClick={() => handleDraw('redraw')}
                className="flex-1 min-h-[44px] rounded-xl bg-amber-600 text-white font-bold text-sm hover:bg-amber-700 cursor-pointer disabled:opacity-60"
              >
                {drawLoading ? t('common.loading', locale) : t('common.confirm', locale)}
              </button>
              <button
                type="button"
                onClick={() => setShowRedrawConfirm(false)}
                className="px-4 min-h-[44px] rounded-xl border border-[#173729]/20 text-sm font-medium cursor-pointer"
              >
                {t('common.cancel', locale)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECRET SANTA Password Verification Lookup Modal */}
      {lookupTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[#10271D]">
                <Lock className="w-5 h-5 text-[#C6A66B]" />
                <span>{t('lookup.title', locale)}</span>
              </div>
              <button type="button" onClick={closeLookupModal} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#F5F0E5] text-sm font-semibold text-[#10271D]">
              {lookupTarget.display_name}
            </div>

            {lookupResult ? (
              <div className="space-y-3 ss-animate-in">
                <div className="p-4 rounded-xl bg-[#10271D] text-white text-center space-y-1">
                  <div className="text-xs text-[#C6A66B]">{t('lookup.givesTo', locale)}</div>
                  <div className="text-xl font-bold">{lookupResult.recipientName}</div>
                </div>
                <button
                  type="button"
                  onClick={closeLookupModal}
                  className="w-full ss-btn-primary text-sm cursor-pointer"
                >
                  {t('common.close', locale)}
                </button>
              </div>
            ) : (
              <form onSubmit={handleVerifyLookup} className="space-y-3">
                <p className="text-xs text-[#202622]/75 leading-relaxed">
                  {t('lookup.prompt', locale)}
                </p>
                {lookupError && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
                    {lookupError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-[#10271D] mb-1">
                    {t('lookup.passwordLabel', locale)}
                  </label>
                  <input
                    type="password"
                    required
                    autoFocus
                    dir="ltr"
                    value={lookupPassword}
                    onChange={(e) => setLookupPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="flex-1 ss-btn-primary text-sm cursor-pointer disabled:opacity-60"
                  >
                    {lookupLoading ? t('common.loading', locale) : t('lookup.verifyBtn', locale)}
                  </button>
                  <button
                    type="button"
                    onClick={closeLookupModal}
                    className="px-4 min-h-[44px] rounded-xl border border-[#173729]/20 text-sm cursor-pointer"
                  >
                    {t('common.cancel', locale)}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Force Early Reveal Modal (with SECRET SANTA Verification Password) */}
      {showForceRevealModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[#B91C1C]">
                <Unlock className="w-5 h-5" />
                <span>{t('reveal.forceTitle', locale)}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowForceRevealModal(false);
                  setForceRevealError(null);
                  setForceRevealPw('');
                }}
                className="p-1.5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[#1E2420]/80 leading-relaxed">
              {t('reveal.forcePrompt', locale)}
            </p>
            {forceRevealError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
                {forceRevealError}
              </div>
            )}
            <form onSubmit={handleForceReveal} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#14532D] mb-1">
                  {t('lookup.passwordLabel', locale)}
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  dir="ltr"
                  value={forceRevealPw}
                  onChange={(e) => setForceRevealPw(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#14532D]/20 bg-[#FBF7F0] text-sm"
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={forceRevealLoading}
                  className="flex-1 ss-btn-primary text-sm cursor-pointer disabled:opacity-60"
                >
                  {forceRevealLoading ? t('common.loading', locale) : t('reveal.forceBtn', locale)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowForceRevealModal(false);
                    setForceRevealError(null);
                    setForceRevealPw('');
                  }}
                  className="px-4 min-h-[44px] rounded-xl border border-[#14532D]/20 text-sm cursor-pointer"
                >
                  {t('common.cancel', locale)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Participant After Draw Modal */}
      {showAddAfterModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[#14532D] text-base sm:text-lg">
                <UserPlus className="w-5 h-5 text-[#B91C1C]" />
                <span>{t('draw.addAfterBtn', locale)}</span>
              </div>
              <button type="button" onClick={closeAddAfterModal} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {addAfterStep === 'form' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!afterFirstName.trim() || !afterLastName.trim() || !switchParticipantId) {
                    setAddAfterError(t('val.requiredFields', locale));
                    return;
                  }
                  setAddAfterError(null);
                  setAddAfterStep('confirm');
                }}
                className="space-y-4"
              >
                <p className="text-xs sm:text-sm text-[#1E2420]/80 leading-relaxed">
                  {t('draw.addAfterSubtitle', locale)}
                </p>

                {addAfterError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm font-medium">
                    {addAfterError}
                  </div>
                )}

                <div className="space-y-2.5 p-3.5 rounded-xl bg-[#FBF7F0] border border-[#14532D]/15">
                  <div className="text-xs font-bold text-[#14532D]">
                    {t('draw.addAfterNewParticipant', locale)}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={afterFirstName}
                      onChange={(e) => setAfterFirstName(e.target.value)}
                      placeholder={`${t('reg.firstName', locale)} *`}
                      className="min-h-[44px] px-3 rounded-xl border border-[#14532D]/20 bg-white text-sm"
                    />
                    <input
                      type="text"
                      required
                      value={afterLastName}
                      onChange={(e) => setAfterLastName(e.target.value)}
                      placeholder={`${t('reg.lastName', locale)} *`}
                      className="min-h-[44px] px-3 rounded-xl border border-[#14532D]/20 bg-white text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    value={afterNote}
                    onChange={(e) => setAfterNote(e.target.value)}
                    placeholder={`${t('reg.clarificationNote', locale)} (${t('common.optional', locale)})`}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#14532D]/20 bg-white text-sm"
                  />
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#14532D]">
                    {t('draw.addAfterSelectExisting', locale)} *
                  </div>
                  <div className="max-h-52 overflow-y-auto divide-y divide-[#14532D]/10 border border-[#14532D]/15 rounded-xl">
                    {data.participants
                      .filter((p) => p.invitationStatus !== 'none')
                      .map((p) => {
                        const selected = switchParticipantId === p.id;
                        return (
                          <label
                            key={p.id}
                            className={`flex items-center justify-between gap-2 p-3 cursor-pointer text-sm transition-colors ${
                              selected ? 'bg-[#14532D]/10 font-bold text-[#0B2E1A]' : 'hover:bg-[#FBF7F0]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="radio"
                                name="switchParticipant"
                                value={p.id}
                                checked={selected}
                                onChange={() => setSwitchParticipantId(p.id)}
                                className="w-4 h-4 accent-[#B91C1C]"
                              />
                              <span className="truncate">{p.display_name}</span>
                            </div>
                          </label>
                        );
                      })}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 ss-btn-primary text-sm cursor-pointer"
                  >
                    {t('common.confirm', locale)}
                  </button>
                  <button
                    type="button"
                    onClick={closeAddAfterModal}
                    className="px-4 min-h-[44px] rounded-xl border border-[#14532D]/20 text-sm cursor-pointer"
                  >
                    {t('common.cancel', locale)}
                  </button>
                </div>
              </form>
            )}

            {addAfterStep === 'confirm' && (
              <div className="space-y-4 ss-animate-in">
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-amber-900 text-sm">
                    <ShieldAlert className="w-5 h-5 shrink-0" />
                    <span>{t('draw.addAfterBtn', locale)}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-amber-950 leading-relaxed font-medium">
                    {t('draw.addAfterConfirmMsg', locale)}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-[#FBF7F0] border border-[#14532D]/15 text-xs sm:text-sm space-y-1.5">
                  <div>
                    <span className="text-[#1E2420]/70">{t('draw.addAfterNewParticipant', locale)}: </span>
                    <strong className="text-[#B91C1C]">
                      {afterNote.trim()
                        ? `${afterFirstName.trim()} ${afterLastName.trim()} (${afterNote.trim()})`
                        : `${afterFirstName.trim()} ${afterLastName.trim()}`}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#1E2420]/70">{t('draw.addAfterSelectExisting', locale)}: </span>
                    <strong className="text-[#14532D]">
                      {participantNameById.get(switchParticipantId) || ''}
                    </strong>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={addAfterLoading}
                    onClick={handleConfirmAddAfterDraw}
                    className="flex-1 ss-btn-primary text-sm cursor-pointer disabled:opacity-60"
                  >
                    {addAfterLoading ? t('common.loading', locale) : t('common.confirm', locale)}
                  </button>
                  <button
                    type="button"
                    disabled={addAfterLoading}
                    onClick={() => setAddAfterStep('form')}
                    className="px-4 min-h-[44px] rounded-xl border border-[#14532D]/20 text-sm cursor-pointer"
                  >
                    {t('common.back', locale)}
                  </button>
                </div>
              </div>
            )}

            {addAfterStep === 'success' && addAfterResult && (
              <div className="space-y-4 ss-animate-in">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-center space-y-1.5">
                  <CheckCircle2 className="w-8 h-8 text-[#15803D] mx-auto" />
                  <div className="font-bold text-sm sm:text-base text-[#0B2E1A]">
                    {t('draw.addAfterSuccess', locale)}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {addAfterResult.notifications.map((n) => (
                    <div
                      key={n.participantId}
                      className="p-3.5 rounded-xl bg-[#FBF7F0] border border-[#14532D]/15 space-y-2"
                    >
                      <div className="text-xs text-[#1E2420]/75">
                        {n.type === 'assignment_changed'
                          ? t('draw.addAfterNotifyChanged', locale)
                          : t('draw.addAfterNotifyReady', locale)}
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-sm text-[#0B2E1A]">{n.displayName}</strong>
                        <CopyButton
                          text={n.invitePath}
                          locale={locale}
                          sharePrefix={
                            locale === 'ar'
                              ? `أهلاً يا ${n.displayName}! ${
                                  n.type === 'assignment_changed'
                                    ? 'تم تحديث دعوتك الخاصة في'
                                    : 'دعوتك الخاصة جاهزة في'
                                } Secret Santa 🎅🏻🫰🏻\n\nخش افتح اللينك لوحدك وشوف هتجيب هدية لمين 🎁❤️`
                              : `Hey ${n.displayName}! ${
                                  n.type === 'assignment_changed'
                                    ? 'Your updated Secret Santa invite is ready'
                                    : 'Your Secret Santa invite is ready'
                                } 🎅🏻🫰🏻\n\nOpen your private link alone to see who you're gifting 🎁❤️`
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={closeAddAfterModal}
                  className="w-full ss-btn-green text-sm cursor-pointer"
                >
                  {t('common.close', locale)}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
