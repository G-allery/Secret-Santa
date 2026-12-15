import { resolveEventRow } from '@/lib/auth';
import type { EventRecord } from '@/lib/services/events';
import { OG_SIZE, renderChristmasOgCard } from '@/lib/og-card';

export const size = OG_SIZE;
export const contentType = 'image/png';
export const alt = 'Secret Santa Public Reveal';

export default async function PublicRevealOgImage(context: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await context.params;
  const event = await resolveEventRow<EventRecord>(eventId);
  const title = event ? event.name : 'Secret Santa Reveal';
  const isPublished =
    event && (event.status === 'revealed' || event.status === 'completed') && event.revealed_at;

  return renderChristmasOgCard({
    badge: isPublished ? 'PUBLIC REVEAL UNLOCKED' : 'PUBLIC REVEAL COUNTDOWN',
    title,
    subtitle: isPublished
      ? 'The Secret Santa pairs are now live! See who gifted whom.'
      : 'Counting down to the grand reveal — full list unlocks automatically!',
    footer: 'Secret Santa Grand Reveal',
    accent: 'gold',
  });
}
