import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { resolveEventRow } from '@/lib/auth';
import { LOCALE_COOKIE_NAME, normalizeLocale } from '@/lib/i18n';
import { formatEventDateTime } from '@/lib/timezone';
import { getRequestBaseUrl } from '@/lib/site-url';
import { isDeviceAlreadyRegistered } from '@/lib/services/participants';
import type { EventRecord } from '@/lib/services/events';
import { PublicJoinClient } from '@/components/PublicJoinClient';

export async function generateMetadata(context: {
  params: Promise<{ eventId: string }>;
}): Promise<Metadata> {
  const { eventId: idOrSlug } = await context.params;
  const event = await resolveEventRow<EventRecord>(idOrSlug);
  const baseUrl = await getRequestBaseUrl();
  const pageUrl = `${baseUrl}/join/${encodeURIComponent(idOrSlug)}`;
  const ogImageUrl = `${baseUrl}/og/join/card.png?event=${encodeURIComponent(idOrSlug)}`;

  if (!event) {
    return {
      title: 'Secret Santa — Join Event',
      openGraph: {
        url: pageUrl,
        siteName: 'Secret Santa',
        images: [{ url: ogImageUrl, secureUrl: ogImageUrl, width: 1200, height: 630, type: 'image/png' }],
      },
      twitter: { card: 'summary_large_image', images: [ogImageUrl] },
    };
  }

  const dateText = formatEventDateTime(event.exchange_at, event.timezone, 'ar');
  const budgetText = event.gift_budget ? ` | الميزانية: ${event.gift_budget} ${event.currency}` : '';
  const title = `🎄 انضم لفعالية ${event.name} — سيكرت سانتا | Join ${event.name}`;
  const description = `سجّل اسمك دلوقتي في تبادل هدايا ${event.name}! الموعد: ${dateText}${budgetText} 🎁 Register now to join the Secret Santa gift exchange!`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: pageUrl,
      siteName: 'Secret Santa',
      type: 'website',
      images: [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          width: 1200,
          height: 630,
          type: 'image/png',
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function JoinEventPage(context: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId: idOrSlug } = await context.params;
  const event = await resolveEventRow<EventRecord>(idOrSlug);
  if (!event) {
    notFound();
  }

  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  const regCookie = cookieStore.get(`ss_reg_${event.id}`)?.value || null;
  const initialDeviceLocked = await isDeviceAlreadyRegistered(event.id, regCookie, null);

  const isRegistrationOpen =
    event.registration_open &&
    event.status !== 'drawn' &&
    event.status !== 'revealed' &&
    event.status !== 'completed';

  return (
    <PublicJoinClient
      locale={locale}
      initialDeviceLocked={initialDeviceLocked}
      event={{
        id: event.id,
        slug: event.slug,
        name: event.name,
        description: event.description,
        exchange_at: event.exchange_at,
        timezone: event.timezone,
        gift_budget: event.gift_budget,
        currency: event.currency,
        registration_open: isRegistrationOpen,
      }}
    />
  );
}
