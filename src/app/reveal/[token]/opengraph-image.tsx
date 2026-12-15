import { OG_SIZE, renderChristmasOgCard } from '@/lib/og-card';

export const size = OG_SIZE;
export const contentType = 'image/png';
export const alt = 'Private Secret Santa Invitation';

export default function PlayInviteOgImage() {
  // Strictly never exposes participant or recipient identity in social previews!
  return renderChristmasOgCard({
    badge: 'PRIVATE SECRET SANTA INVITE',
    title: 'Your Gift Match Awaits!',
    subtitle: 'Open your one-time private link when nobody is looking to reveal your person.',
    footer: 'Tap to Play & Reveal Your Match',
    accent: 'red',
  });
}
