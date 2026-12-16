'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { t as staticT } from '@/lib/i18n';
import { useT } from './I18nProvider';
import type { EventSummary } from '@/lib/services/events';
import { COMMON_TIMEZONES, DEFAULT_TIMEZONE, formatEventDateTime } from '@/lib/timezone';
import { StatusBadge } from './StatusBadge';
import { CopyButton } from './CopyButton';

interface AdminOption {
  id: string;
  name: string;
  email: string;
  role: string;
}

export function GlobalDashboardClient({
  locale,
  userRole,
  initialEvents,
  adminUsers,
  defaultTimezone,
}: {
  locale: Locale;
  userRole: 'global_owner' | 'event_admin';
  initialEvents: EventSummary[];
  adminUsers: AdminOption[];
  defaultTimezone?: string;
}) {
  const router = useRouter();
  const tFn = useT();
  const t = (key: Parameters<typeof staticT>[0], _l?: Locale) => tFn(key);
  const [events, setEvents] = useState<EventSummary[]>(initialEvents);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create Event Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [exchangeDate, setExchangeDate] = useState('2026-12-25');
  const [exchangeTime, setExchangeTime] = useState('20:00');
  const [timezone, setTimezone] = useState(defaultTimezone || DEFAULT_TIMEZONE);
  const [giftBudget, setGiftBudget] = useState('');
  const [currency, setCurrency] = useState('EGP');
  const [imageUrl, setImageUrl] = useState('');
  const [preventMutual, setPreventMutual] = useState(false);
  const [selectedAdmins, setSelectedAdmins] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const stats = useMemo(() => {
    const total = events.length;
    const completed = events.filter((e) => e.status === 'completed').length;
    const active = events.filter((e) => e.status !== 'completed' && e.status !== 'draft').length;
    const totalParticipants = events.reduce((acc, e) => acc + Number(e.participant_count || 0), 0);
    const upcomingReveals = events.filter(
      (e) => e.status !== 'revealed' && e.status !== 'completed' && new Date(e.reveal_at) > new Date()
    ).length;
    return { total, active, completed, totalParticipants, upcomingReveals };
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter !== 'all' && ev.status !== statusFilter) return false;
      if (q) {
        const hay = `${ev.name} ${ev.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, search, statusFilter]);

  async function refreshEvents() {
    const res = await fetch('/api/events');
    if (res.ok) {
      const data = await res.json();
      setEvents(data.events || []);
    }
    router.refresh();
  }

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description: description || null,
          exchangeDate,
          exchangeTime,
          timezone,
          giftBudget: giftBudget ? Number(giftBudget) : null,
          currency,
          imageUrl: imageUrl || null,
          preventMutualExchanges: preventMutual,
          adminUserIds: selectedAdmins,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCreateError(data.message || t('val.requiredFields', locale));
        return;
      }
      setShowCreateModal(false);
      setName('');
      setDescription('');
      setGiftBudget('');
      setImageUrl('');
      setSelectedAdmins([]);
      await refreshEvents();
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteEvent(eventId: string) {
    if (!window.confirm(t('event.deleteConfirm', locale))) return;
    const res = await fetch(`/api/events/${eventId}`, { method: 'DELETE' });
    if (res.ok) {
      setEvents((prev) => prev.filter((e) => e.id !== eventId));
      router.refresh();
    }
  }

  const filterChips = [
    'all',
    'registration_open',
    'registration_closed',
    'drawn',
    'revealed',
    'completed',
  ] as const;

  return (
    <div className="space-y-6">
      {/* Page Title & Create CTA */}
      <div className="ss-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B2E1A]">
            {t('nav.myEvents', locale)}
          </h1>
          <p className="text-sm text-[#1E2420]/75 mt-0.5">{t('app.subtitle', locale)}</p>
        </div>
        {userRole === 'global_owner' && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="ss-btn-primary px-4 py-2.5 inline-flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#FDE68A]" />
            <span>{t('dashboard.createEvent', locale)}</span>
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="ss-card p-3.5">
          <div className="text-xs text-[#202622]/65">{t('dashboard.totalEvents', locale)}</div>
          <div className="text-2xl font-bold text-[#173729] mt-1">{stats.total}</div>
        </div>
        <div className="ss-card p-3.5">
          <div className="text-xs text-[#202622]/65">{t('dashboard.activeEvents', locale)}</div>
          <div className="text-2xl font-bold text-[#173729] mt-1">{stats.active}</div>
        </div>
        <div className="ss-card p-3.5">
          <div className="text-xs text-[#202622]/65">{t('dashboard.completedEvents', locale)}</div>
          <div className="text-2xl font-bold text-[#10271D] mt-1">{stats.completed}</div>
        </div>
        <div className="ss-card p-3.5">
          <div className="text-xs text-[#202622]/65">{t('dashboard.totalParticipants', locale)}</div>
          <div className="text-2xl font-bold text-[#173729] mt-1">{stats.totalParticipants}</div>
        </div>
        <div className="ss-card p-3.5 col-span-2 sm:col-span-1">
          <div className="text-xs text-[#202622]/65">{t('dashboard.upcomingReveals', locale)}</div>
          <div className="text-2xl font-bold text-[#C6A66B] mt-1">{stats.upcomingReveals}</div>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="ss-card p-3.5 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#173729]/50 absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('common.search', locale)}
            className="w-full min-h-[44px] ps-10 pe-3.5 rounded-xl border border-[#173729]/15 bg-[#F5F0E5]/50 text-sm focus:outline-none focus:border-[#173729]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {filterChips.map((chip) => {
            const active = statusFilter === chip;
            const label =
              chip === 'all'
                ? t('common.all', locale)
                : t(`status.${chip}` as Parameters<typeof t>[0], locale);
            return (
              <button
                key={chip}
                type="button"
                onClick={() => setStatusFilter(chip)}
                className={`px-3 min-h-[36px] rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#173729] text-white border-[#173729]'
                    : 'bg-[#F5F0E5]/60 text-[#202622] border-[#173729]/15 hover:border-[#C6A66B]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Event Cards Grid */}
      {filteredEvents.length === 0 ? (
        <div className="ss-card p-10 text-center text-[#202622]/70">
          {t('dashboard.noEvents', locale)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEvents.map((ev) => (
            <article key={ev.id} className="ss-card-gold p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-[#10271D] truncate">{ev.name}</h2>
                    {ev.description && (
                      <p className="text-xs sm:text-sm text-[#202622]/75 line-clamp-2 mt-0.5">
                        {ev.description}
                      </p>
                    )}
                  </div>
                  <StatusBadge status={ev.status} locale={locale} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#202622]/80 bg-[#F5F0E5]/70 p-3 rounded-xl border border-[#173729]/10">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#173729] shrink-0" />
                    <span className="truncate">
                      {formatEventDateTime(ev.exchange_at, ev.timezone, locale)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#C6A66B] shrink-0" />
                    <span className="truncate">
                      {formatEventDateTime(ev.reveal_at, ev.timezone, locale)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#173729] shrink-0" />
                    <span>
                      {ev.participant_count} {t('nav.participants', locale)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#173729] shrink-0" />
                    <span>
                      {ev.active_draw_number
                        ? `${t('draw.activeRun', locale)} ${ev.active_draw_number} (${ev.redeemed_count}/${ev.participant_count})`
                        : locale === 'ar'
                          ? 'لم يتم السحب بعد'
                          : 'No draw yet'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  href={`/events/${ev.slug}`}
                  className="flex-1 min-w-[140px] ss-btn-primary px-3.5 py-2 inline-flex items-center justify-center gap-1.5 text-sm"
                >
                  <span>{t('dashboard.openEvent', locale)}</span>
                </Link>
                <CopyButton
                  text={`/join/${ev.slug}`}
                  locale={locale}
                  label={locale === 'ar' ? 'رابط التسجيل' : 'Join Link'}
                />
                <CopyButton
                  text={`/event-reveal/${ev.slug}`}
                  locale={locale}
                  label={locale === 'ar' ? 'رابط الكشف' : 'Reveal Link'}
                />
                <Link
                  href={`/event-reveal/${ev.slug}`}
                  title={t('event.publicRevealLink', locale)}
                  className="p-2.5 min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl border border-[#173729]/20 bg-[#F5F0E5] text-[#173729] hover:border-[#C6A66B]"
                >
                  <ExternalLink className="w-4 h-4" />
                </Link>
                {userRole === 'global_owner' && (
                  <button
                    type="button"
                    onClick={() => handleDeleteEvent(ev.id)}
                    aria-label={t('common.delete', locale)}
                    className="p-2.5 min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create Event Modal (Global Owner) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[#10271D]">
                {t('dashboard.createEvent', locale)}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-2 rounded-xl hover:bg-[#F5F0E5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-4">
              {createError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-[#10271D] mb-1">
                  {t('event.name', locale)} *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={locale === 'ar' ? 'مثلاً: سيكرت سانتا الأصدقاء' : 'e.g. Friends Secret Santa'}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#10271D] mb-1">
                  {t('event.description', locale)} ({t('common.optional', locale)})
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#10271D] mb-1">
                    {t('event.exchangeDate', locale)} *
                  </label>
                  <input
                    type="date"
                    required
                    dir="ltr"
                    value={exchangeDate}
                    onChange={(e) => setExchangeDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#10271D] mb-1">
                    {t('event.exchangeTime', locale)} *
                  </label>
                  <input
                    type="time"
                    required
                    dir="ltr"
                    value={exchangeTime}
                    onChange={(e) => setExchangeTime(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#10271D] mb-1">
                  {t('event.timezone', locale)} *
                </label>
                <select
                  dir="ltr"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#10271D] mb-1">
                    {t('event.giftBudget', locale)} ({t('common.optional', locale)})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    dir="ltr"
                    value={giftBudget}
                    onChange={(e) => setGiftBudget(e.target.value)}
                    placeholder="500"
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/40 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#10271D] mb-1">
                    {t('event.currency', locale)}
                  </label>
                  <select
                    dir="ltr"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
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

              <label className="flex items-center gap-2.5 text-sm text-[#10271D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={preventMutual}
                  onChange={(e) => setPreventMutual(e.target.checked)}
                  className="w-4 h-4 accent-[#173729]"
                />
                <span>{t('event.preventMutual', locale)}</span>
              </label>

              {adminUsers.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#10271D] mb-1.5">
                    {t('nav.admins', locale)} ({t('common.optional', locale)})
                  </label>
                  <div className="max-h-32 overflow-y-auto space-y-1.5 border border-[#173729]/15 rounded-xl p-2.5 bg-[#F5F0E5]/30">
                    {adminUsers.map((adm) => (
                      <label key={adm.id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedAdmins.includes(adm.id)}
                          onChange={(e) =>
                            setSelectedAdmins((prev) =>
                              e.target.checked
                                ? [...prev, adm.id]
                                : prev.filter((id) => id !== adm.id)
                            )
                          }
                          className="accent-[#173729]"
                        />
                        <span className="font-medium">{adm.name}</span>
                        <span className="text-[#202622]/60" dir="ltr">
                          ({adm.email})
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={creating}
                  className="flex-1 ss-btn-primary text-sm cursor-pointer disabled:opacity-60"
                >
                  {creating ? t('common.loading', locale) : t('dashboard.createEvent', locale)}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 min-h-[44px] rounded-xl border border-[#173729]/20 text-sm font-medium cursor-pointer"
                >
                  {t('common.cancel', locale)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
