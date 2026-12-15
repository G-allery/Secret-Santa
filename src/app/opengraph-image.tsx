import { OG_SIZE, renderChristmasOgCard } from '@/lib/og-card';

export const size = OG_SIZE;
export const contentType = 'image/png';
export const alt = 'Secret Santa Gift Exchange Platform';

export default function RootOgImage() {
  return renderChristmasOgCard({
    badge: 'CHRISTMAS GIFT EXCHANGE',
    title: 'Secret Santa',
    subtitle: 'Private holiday draws, festive invitations, and automatic reveals.',
    footer: 'Multi-Event Holiday Platform',
    accent: 'red',
  });
}
