import { resolveEventRow } from '@/lib/auth';
import type { EventRecord } from '@/lib/services/events';
import { formatEventDateTime } from '@/lib/timezone';
import { OG_SIZE, renderChristmasOgCard } from '@/lib/og-card';

export const size = OG_SIZE;
export const contentType = 'image/png';
export const alt = 'Join Secret Santa Event';

export default async function JoinOgImage(context: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await context.params;
  const event = await resolveEventRow<EventRecord>(eventId);

  const title = event ? event.name : 'Secret Santa Event';
  const datePart = event
    ? formatEventDateTime(event.exchange_at, event.timezone, 'en')
    : 'Christmas Exchange';
  const budgetPart = event?.gift_budget
    ? ` • Budget: ${event.gift_budget} ${event.currency}`
    : '';

  return renderChristmasOgCard({
    badge: 'JOIN THE GIFT EXCHANGE',
    title,
    subtitle: `Register now to enter the Secret Santa draw! ${datePart}${budgetPart}`,
    footer: 'Tap to Register Your Name',
    accent: 'green',
  });
}
