'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, CheckCheck, KeyRound, Languages, RotateCcw, Save, Search, Shield, UserPlus } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { useT } from './I18nProvider';
import { COMMON_TIMEZONES } from '@/lib/timezone';

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

interface TranslationItem {
  key: string;
  en: string;
  ar: string;
  approved: boolean;
  category: string;
  notes?: string;
  isOverridden?: boolean;
}

export function GlobalSettingsClient({
  locale,
  initialUsers,
  initialTimezone,
  translations: initialTranslations,
}: {
  locale: Locale;
  initialUsers: UserRow[];
  initialTimezone: string;
  translations: TranslationItem[];
}) {
  const router = useRouter();
  const t = useT();
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [userMsg, setUserMsg] = useState<string | null>(null);

  const [currentLookupPw, setCurrentLookupPw] = useState('');
  const [newLookupPw, setNewLookupPw] = useState('');
  const [defaultTimezone, setDefaultTimezone] = useState(initialTimezone);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  // Web-editable & approvable translations state
  const [translations, setTranslations] = useState<TranslationItem[]>(initialTranslations);
  const [drafts, setDrafts] = useState<Record<string, { ar: string; en: string }>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [transSearch, setTransSearch] = useState('');
  const [showUnapprovedOnly, setShowUnapprovedOnly] = useState(false);
  const [transFeedback, setTransFeedback] = useState<string | null>(null);

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    setUserMsg(null);
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: adminName,
        email: adminEmail,
        password: adminPassword,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setUserMsg(
        data.error === 'EMAIL_EXISTS'
          ? locale === 'ar'
            ? 'البريد الإلكتروني مستخدم بالفعل'
            : 'Email already exists'
          : t('val.requiredFields')
      );
      return;
    }
    setUsers((prev) => [...prev, data.user]);
    setAdminName('');
    setAdminEmail('');
    setAdminPassword('');
    setUserMsg(locale === 'ar' ? 'تم إنشاء حساب المشرف بنجاح' : 'Event admin created');
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsMsg(null);
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentLookupPassword: currentLookupPw || undefined,
        newLookupPassword: newLookupPw || undefined,
        defaultTimezone,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSettingsMsg(
        data.error === 'INVALID_CURRENT_PASSWORD'
          ? t('lookup.wrongPassword')
          : locale === 'ar'
            ? 'تعذر حفظ الإعدادات'
            : 'Failed to save settings'
      );
      return;
    }
    setCurrentLookupPw('');
    setNewLookupPw('');
    setSettingsMsg(locale === 'ar' ? 'تم حفظ الإعدادات بنجاح' : 'Settings saved');
  }

  async function updateTranslation(
    key: string,
    payload: { ar?: string; en?: string; approved?: boolean; action?: 'reset' | 'approve_all' }
  ) {
    setSavingKey(key);
    setTransFeedback(null);
    try {
      const res = await fetch('/api/translations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.translations) {
        setTranslations(data.translations);
        setDrafts((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        setTransFeedback(
          locale === 'ar' ? 'تم تحديث الترجمة وتطبيقها على الموقع.' : 'Translation updated live across the site.'
        );
        router.refresh();
      }
    } finally {
      setSavingKey(null);
    }
  }

  const displayedTranslations = translations.filter((item) => {
    if (showUnapprovedOnly && item.approved) return false;
    if (transSearch.trim()) {
      const q = transSearch.trim().toLowerCase();
      return (
        item.key.toLowerCase().includes(q) ||
        item.en.toLowerCase().includes(q) ||
        item.ar.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="ss-card p-5">
        <h1 className="text-2xl font-bold text-[#14532D]">{t('nav.globalSettings')}</h1>
        <p className="text-sm text-[#1E2420]/75 mt-0.5">
          {locale === 'ar'
            ? 'إدارة المشرفين وكلمة مرور التحقق وتعديل واعتماد الترجمات مباشرة من الموقع.'
            : 'Manage event administrators, verification credentials, and edit/approve translations live.'}
        </p>
      </div>

      {/* Create & List Event Admins */}
      <section className="ss-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-[#B91C1C]" />
          <h2 className="text-lg font-bold text-[#14532D]">{t('nav.admins')}</h2>
        </div>

        <form onSubmit={handleCreateAdmin} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
            placeholder={locale === 'ar' ? 'اسم المشرف' : 'Admin Name'}
            className="min-h-[44px] px-3 rounded-xl border border-[#14532D]/20 bg-[#FBF7F0] text-sm"
          />
          <input
            type="email"
            required
            dir="ltr"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            placeholder="admin@example.com"
            className="min-h-[44px] px-3 rounded-xl border border-[#14532D]/20 bg-[#FBF7F0] text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            dir="ltr"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            placeholder={locale === 'ar' ? 'كلمة مرور (8+ أحرف)' : 'Password (8+ chars)'}
            className="min-h-[44px] px-3 rounded-xl border border-[#14532D]/20 bg-[#FBF7F0] text-sm"
          />
          <button type="submit" className="ss-btn-primary px-4 text-sm cursor-pointer">
            {locale === 'ar' ? 'إضافة مشرف' : 'Create Admin'}
          </button>
        </form>
        {userMsg && <p className="text-sm font-medium text-[#14532D]">{userMsg}</p>}

        <div className="divide-y divide-[#14532D]/10">
          {users.map((u) => (
            <div key={u.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
              <div className="min-w-0">
                <div className="font-semibold text-[#14532D] truncate">{u.name}</div>
                <div className="text-xs text-[#1E2420]/65 truncate" dir="ltr">
                  {u.email}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FBF7F0] border border-[#14532D]/15 text-[#14532D]">
                {u.role === 'global_owner' ? t('auth.roleOwner') : t('auth.roleAdmin')}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Lookup Password & Default Timezone */}
      <section className="ss-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-[#B91C1C]" />
          <h2 className="text-lg font-bold text-[#14532D]">
            {locale === 'ar'
              ? 'إعدادات الأمان والمنطقة الزمنية'
              : 'Security Credentials & Default Timezone'}
          </h2>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-3 max-w-xl">
          <div>
            <label className="block text-xs font-semibold text-[#14532D] mb-1">
              {locale === 'ar'
                ? 'كلمة مرور التحقق الحالية (لكشف SECRET SANTA والكشف المبكر)'
                : 'Current SECRET SANTA Verification Password'}
            </label>
            <input
              type="password"
              dir="ltr"
              value={currentLookupPw}
              onChange={(e) => setCurrentLookupPw(e.target.value)}
              placeholder="••••••••"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#14532D]/20 bg-[#FBF7F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14532D] mb-1">
              {locale === 'ar'
                ? 'كلمة مرور التحقق الجديدة (اتركها فارغة إذا لا تريد التغيير)'
                : 'New SECRET SANTA Verification Password (leave blank to keep)'}
            </label>
            <input
              type="password"
              dir="ltr"
              minLength={6}
              value={newLookupPw}
              onChange={(e) => setNewLookupPw(e.target.value)}
              placeholder="••••••••"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#14532D]/20 bg-[#FBF7F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#14532D] mb-1">
              {t('event.timezone')}
            </label>
            <select
              dir="ltr"
              value={defaultTimezone}
              onChange={(e) => setDefaultTimezone(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#14532D]/20 bg-[#FBF7F0] text-sm"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="ss-btn-green px-5 text-sm cursor-pointer">
            {t('common.save')}
          </button>
          {settingsMsg && <p className="text-sm font-medium text-[#14532D]">{settingsMsg}</p>}
        </form>
      </section>

      {/* Editable & Approvable Translations Manager */}
      <section className="ss-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Languages className="w-5 h-5 text-[#B91C1C]" />
            <h2 className="text-lg font-bold text-[#14532D]">
              {locale === 'ar'
                ? 'إدارة واعتماد الترجمات من الويب'
                : 'Web Translation Editor & Approval'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={showUnapprovedOnly}
                onChange={(e) => setShowUnapprovedOnly(e.target.checked)}
                className="accent-[#B91C1C]"
              />
              <span>
                {locale === 'ar' ? 'غير المعتمدة فقط' : 'Provisional only'}
              </span>
            </label>
            <button
              type="button"
              onClick={() => updateTranslation('__all__', { action: 'approve_all' })}
              disabled={savingKey === '__all__'}
              className="px-3 min-h-[38px] rounded-xl bg-[#15803D] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-105 cursor-pointer"
            >
              <CheckCheck className="w-4 h-4" />
              <span>{locale === 'ar' ? 'اعتماد الكل' : 'Approve All'}</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#14532D]/50 absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="search"
            value={transSearch}
            onChange={(e) => setTransSearch(e.target.value)}
            placeholder={locale === 'ar' ? 'ابحث في مفاتيح أو نصوص الترجمة...' : 'Filter translation keys or text...'}
            className="w-full min-h-[42px] ps-10 pe-3 rounded-xl border border-[#14532D]/20 bg-[#FBF7F0] text-sm"
          />
        </div>

        {transFeedback && (
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold">
            {transFeedback}
          </div>
        )}

        <div className="space-y-3 max-h-[600px] overflow-y-auto pe-1">
          {displayedTranslations.map((item) => {
            const draft = drafts[item.key] || { ar: item.ar, en: item.en };
            const isDirty = draft.ar !== item.ar || draft.en !== item.en;
            const busy = savingKey === item.key;

            return (
              <div
                key={item.key}
                className="p-3.5 rounded-xl border border-[#14532D]/15 bg-[#FBF7F0]/70 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#14532D]" dir="ltr">
                    {item.key}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        updateTranslation(item.key, { approved: !item.approved })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                        item.approved
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-400'
                          : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                      }`}
                    >
                      {item.approved ? <Check className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
                      <span>
                        {item.approved
                          ? locale === 'ar'
                            ? 'معتمد (اضغط للإلغاء)'
                            : 'Approved'
                          : locale === 'ar'
                            ? 'مؤقت — اضغط للاعتماد'
                            : 'Provisional — Click to Approve'}
                      </span>
                    </button>

                    {item.isOverridden && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => updateTranslation(item.key, { action: 'reset' })}
                        title={locale === 'ar' ? 'استعادة الافتراضي' : 'Reset to default'}
                        className="p-1.5 rounded-lg border border-[#14532D]/20 bg-white text-[#14532D] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#1E2420]/70 mb-1">
                      العربية
                    </label>
                    <input
                      type="text"
                      dir="rtl"
                      value={draft.ar}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [item.key]: { ar: e.target.value, en: draft.en },
                        }))
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#14532D]/20 bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#1E2420]/70 mb-1">
                      English
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draft.en}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [item.key]: { ar: draft.ar, en: e.target.value },
                        }))
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[#14532D]/20 bg-white text-sm"
                    />
                  </div>
                </div>

                {isDirty && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        updateTranslation(item.key, {
                          ar: draft.ar,
                          en: draft.en,
                          approved: true,
                        })
                      }
                      className="px-3.5 min-h-[36px] rounded-lg bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>
                        {locale === 'ar' ? 'حفظ واعتماد التعديل' : 'Save & Approve'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
