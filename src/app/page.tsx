import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Gift, ShieldCheck, Sparkles, CalendarClock } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { LOCALE_COOKIE_NAME, normalizeLocale } from '@/lib/i18n';
import { getResolvedDictionary } from '@/lib/i18n/server';
import { TopBar } from '@/components/TopBar';
import { HollyCorner, PineDivider } from '@/components/SantaMotif';

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) {
    redirect('/dashboard');
  }

  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  const dict = await getResolvedDictionary(locale);
  const t = (key: keyof typeof dict) => dict[key];

  const features =
    locale === 'ar'
      ? [
          {
            icon: Gift,
            title: 'فعاليات متعددة ومعزولة تماماً',
            desc: 'إدارة فعاليات الأصدقاء والعائلة والكنيسة والجامعة والعمل في وقت واحد بدون أي تداخل.',
          },
          {
            icon: ShieldCheck,
            title: 'روابط دعوة خاصة لمرة واحدة',
            desc: 'سحب عشوائي آمن من الخادم مع روابط مشفرة تُفتح مرة واحدة وترتبط بمتصفح المشارك.',
          },
          {
            icon: CalendarClock,
            title: 'كشف تلقائي بعد 24 ساعة',
            desc: 'يُفتح الكشف العام تلقائياً بعد مرور 24 ساعة على موعد تبادل الهدايا حسب المنطقة الزمنية.',
          },
        ]
      : [
          {
            icon: Gift,
            title: 'Isolated Multi-Event Platform',
            desc: 'Run Friends, Church, Family, University, and Work Secret Santa exchanges simultaneously.',
          },
          {
            icon: ShieldCheck,
            title: 'One-Time Private Invitations',
            desc: 'Cryptographically random server-side draws with single-use links bound to the participant session.',
          },
          {
            icon: CalendarClock,
            title: 'Automatic 24h Public Reveal',
            desc: 'Timezone-aware reveal schedules publish the full exchange list automatically 24 hours after the exchange.',
          },
        ];

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar locale={locale} user={null} />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8 sm:py-14">
        <section className="ss-card-gold p-6 sm:p-10 text-center ss-animate-in relative overflow-hidden">
          <HollyCorner className="w-14 h-14 absolute top-2 end-2 opacity-90 pointer-events-none" />
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#B91C1C]/10 text-[#B91C1C] text-xs font-bold mb-4">
            <Sparkles className="w-3.5 h-3.5 text-[#B91C1C]" />
            <span>{t('app.subtitle')}</span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-bold text-[#0B2E1A] leading-snug">
            {t('app.title')}
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#1E2420]/80 max-w-xl mx-auto leading-relaxed">
            {locale === 'ar'
              ? 'منصة متكاملة لتنظيم تبادل هدايا الكريسماس بسرية تامة، من التسجيل العام وحتى السحب العشوائي والكشف التلقائي.'
              : 'A complete, private multi-event Secret Santa platform from public registration to encrypted invitations and scheduled reveals.'}
          </p>

          <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <Link
              href="/login"
              className="ss-btn-primary px-6 py-3 inline-flex items-center justify-center text-sm sm:text-base"
            >
              {t('nav.login')}
            </Link>
          </div>
        </section>

        <PineDivider />

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {features.map((f, idx) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="ss-card p-5 flex flex-col gap-2.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center text-white ${
                    idx % 2 === 0 ? 'bg-[#B91C1C]' : 'bg-[#15803D]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="font-bold text-base text-[#0B2E1A]">{f.title}</h2>
                <p className="text-sm text-[#1E2420]/75 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
