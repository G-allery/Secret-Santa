import { resolveEventRow } from '@/lib/auth';
import type { EventRecord } from '@/lib/services/events';
import { formatEventDateTime } from '@/lib/timezone';
import { renderChristmasOgCard } from '@/lib/og-card';

export async function GET(
  request: Request,
  context: { params: Promise<{ kind: string }> }
) {
  const { kind } = await context.params;
  const { searchParams } = new URL(request.url);
  const eventParam = searchParams.get('event');

  let res: Response;

  if (kind === 'join') {
    const event = eventParam ? await resolveEventRow<EventRecord>(eventParam).catch(() => null) : null;
    const title = event ? event.name : 'Secret Santa Event';
    const datePart = event
      ? formatEventDateTime(event.exchange_at, event.timezone, 'en')
      : 'Christmas Exchange';
    const budgetPart = event?.gift_budget
      ? ` • Budget: ${event.gift_budget} ${event.currency}`
      : '';
    res = renderChristmasOgCard({
      badge: 'JOIN THE GIFT EXCHANGE',
      title,
      subtitle: `Register now to enter the Secret Santa draw! ${datePart}${budgetPart}`,
      footer: 'Tap to Register Your Name',
      accent: 'green',
    });
  } else if (kind === 'play') {
    res = renderChristmasOgCard({
      badge: 'PRIVATE SECRET SANTA INVITE',
      title: 'Your Gift Match Awaits!',
      subtitle:
        'Open your one-time private link when nobody is looking to reveal your person.',
      footer: 'Tap to Play & Reveal Your Match',
      accent: 'red',
    });
  } else if (kind === 'reveal') {
    const event = eventParam ? await resolveEventRow<EventRecord>(eventParam).catch(() => null) : null;
    const title = event ? event.name : 'Secret Santa Reveal';
    const isPublished =
      event && (event.status === 'revealed' || event.status === 'completed') && event.revealed_at;
    res = renderChristmasOgCard({
      badge: isPublished ? 'PUBLIC REVEAL UNLOCKED' : 'PUBLIC REVEAL COUNTDOWN',
      title,
      subtitle: isPublished
        ? 'The Secret Santa pairs are now live! See who gifted whom.'
        : 'Counting down to the grand reveal — full list unlocks automatically!',
      footer: 'Secret Santa Grand Reveal',
      accent: 'gold',
    });
  } else if (kind === 'guess') {
    res = renderChristmasOgCard({
      badge: 'GUESS YOUR SECRET SANTA',
      title: 'Who Got You a Gift? 👀',
      subtitle: 'Pick who you think is your Secret Santa — results unlock at the grand reveal!',
      footer: 'Tap to Submit Your Guess',
      accent: 'red',
    });
  } else {
    res = renderChristmasOgCard({
      badge: 'CHRISTMAS GIFT EXCHANGE',
      title: 'Secret Santa',
      subtitle: 'Private holiday draws, festive invitations, and automatic reveals.',
      footer: 'Multi-Event Holiday Platform',
      accent: 'red',
    });
  }

  const headers = new Headers(res.headers);
  headers.set('Content-Type', 'image/png');
  headers.set('Cache-Control', 'public, max-age=3600, s-maxage=86400');

  return new Response(res.body, { status: 200, headers });
}
