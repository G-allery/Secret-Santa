'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { t as staticT } from '@/lib/i18n';
import { useT } from './I18nProvider';

export function LoginFormClient({ locale }: { locale: Locale }) {
  const router = useRouter();
  const tFn = useT();
  const t = (key: Parameters<typeof staticT>[0], _l?: Locale) => tFn(key);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          setErrorMsg(t('lookup.rateLimited', locale));
        } else {
          setErrorMsg(t('auth.invalidCredentials', locale));
        }
        return;
      }

      if (data.user) {
        router.push('/dashboard');
        router.refresh();
      }
    } catch {
      setErrorMsg(t('auth.invalidCredentials', locale));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-medium"
        >
          {errorMsg}
        </div>
      )}

      <div>
        <label className="block text-sm font-semibold text-[#10271D] mb-1.5">
          {t('auth.email', locale)}
        </label>
        <div className="relative">
          <Mail className="w-4 h-4 text-[#173729]/50 absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="email"
            required
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@example.com"
            className="w-full min-h-[46px] ps-10 pe-3.5 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/50 text-[#202622] focus:outline-none focus:border-[#173729] focus:ring-2 focus:ring-[#173729]/15"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-semibold text-[#10271D] mb-1.5">
          {t('auth.password', locale)}
        </label>
        <div className="relative">
          <Lock className="w-4 h-4 text-[#173729]/50 absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="password"
            required
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full min-h-[46px] ps-10 pe-3.5 rounded-xl border border-[#173729]/20 bg-[#F5F0E5]/50 text-[#202622] focus:outline-none focus:border-[#173729] focus:ring-2 focus:ring-[#173729]/15"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full ss-btn-primary text-base disabled:opacity-60 cursor-pointer"
      >
        {loading ? t('common.loading', locale) : t('auth.submit', locale)}
      </button>
    </form>
  );
}
