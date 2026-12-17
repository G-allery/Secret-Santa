import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { ensureDbReady } from '@/lib/db/init';
import { getCurrentUser, resolveEventRow } from '@/lib/auth';
import { processDueReveals } from '@/lib/reveal-scheduler';
import { LOCALE_COOKIE_NAME, normalizeLocale } from '@/lib/i18n';
import { getRequestBaseUrl } from '@/lib/site-url';
import type { EventRecord } from '@/lib/services/events';
import { getEventGuessingStatsAndResults } from '@/lib/services/guesses';
import { PublicRevealClient } from '@/components/PublicRevealClient';

export async function generateMetadata(context: {
  params: Promise<{ eventId: string }>;
}): Promise<Metadata> {
  const { eventId: idOrSlug } = await context.params;
  const event = await resolveEventRow<EventRecord>(idOrSlug);
  const baseUrl = await getRequestBaseUrl();
  const pageUrl = `${baseUrl}/event-reveal/${encodeURIComponent(idOrSlug)}`;
  const ogImageUrl = `${baseUrl}/og/reveal/card.png?event=${encodeURIComponent(idOrSlug)}`;

  if (!event) {
    return {
      title: 'Secret Santa — Public Reveal',
      openGraph: {
        url: pageUrl,
        siteName: 'Secret Santa',
        images: [{ url: ogImageUrl, secureUrl: ogImageUrl, width: 1200, height: 630, type: 'image/png' }],
      },
      twitter: { card: 'summary_large_image', images: [ogImageUrl] },
    };
  }

  const isRevealed =
    (event.status === 'revealed' || event.status === 'completed') && event.revealed_at !== null;
  const title = isRevealed
    ? `أخيراً وقت الحقيقة جه في Secret Santa! 🎅🏻✨`
    : `العد التنازلي شغال.. قربنا نعرف أسرار Secret Santa 🎅🏻⏳`;
  const description = isRevealed
    ? `اللي حابب يشوف مين كان بيهادي مين في يخش هنا ❤️`
    : `القائمة الكاملة لـ ${event.name} هتظهر هنا تلقائياً بعد انتهاء الوقت ❤️`;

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

export default async function PublicRevealPage(context: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId: idOrSlug } = await context.params;
  const resolved = await resolveEventRow<EventRecord>(idOrSlug);
  if (!resolved) {
    notFound();
  }

  await processDueReveals(resolved.id);

  const db = await ensureDbReady();
  const evRes = await db.query<EventRecord>(`SELECT * FROM events WHERE id = $1 LIMIT 1`, [
    resolved.id,
  ]);
  const event = evRes.rows[0];
  if (!event) notFound();

  const cookieStore = await cookies();
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);

  const isRevealed =
    (event.status === 'revealed' || event.status === 'completed') && event.revealed_at !== null;

  // Check if current logged-in user is authorized admin/owner for early force-reveal button
  let canForceReveal = false;
  if (!isRevealed) {
    const user = await getCurrentUser();
    if (user) {
      if (user.role === 'global_owner') {
        canForceReveal = true;
      } else {
        const adm = await db.query<{ id: string }>(
          `SELECT id FROM event_admins WHERE event_id = $1 AND user_id = $2 LIMIT 1`,
          [event.id, user.id]
        );
        canForceReveal = adm.rows.length > 0;
      }
    }
  }

  let assignments: Array<{ giver: string; recipient: string }> = [];
  let guessResults: Awaited<ReturnType<typeof getEventGuessingStatsAndResults>>['results'] = [];
  if (isRevealed) {
    const pairsRes = await db.query<{ giver: string; recipient: string }>(
      `SELECT g.display_name AS giver, r.display_name AS recipient
       FROM assignments a
       JOIN draw_runs dr ON dr.id = a.draw_run_id
       JOIN event_participants g ON g.id = a.giver_participant_id
       JOIN event_participants r ON r.id = a.recipient_participant_id
       WHERE a.event_id = $1 AND dr.status = 'active'
       ORDER BY g.display_name ASC`,
      [event.id]
    );
    assignments = pairsRes.rows;
    const stats = await getEventGuessingStatsAndResults(event.id, true);
    guessResults = stats.results;
  }

  return (
    <PublicRevealClient
      locale={locale}
      revealed={isRevealed}
      canForceReveal={canForceReveal}
      event={{
        id: event.id,
        slug: event.slug,
        name: event.name,
        description: event.description,
        exchange_at: event.exchange_at,
        reveal_at: event.reveal_at,
        timezone: event.timezone,
        status: event.status,
        gift_budget: event.gift_budget,
        currency: event.currency,
      }}
      assignments={assignments}
      guessResults={guessResults}
    />
  );
}
