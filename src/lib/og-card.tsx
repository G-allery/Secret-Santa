import { ImageResponse } from 'next/og';

export const OG_SIZE = { width: 1200, height: 630 };

export function renderChristmasOgCard(opts: {
  badge: string;
  title: string;
  subtitle: string;
  footer: string;
  accent: 'red' | 'green' | 'gold';
}) {
  const accentColors = {
    red: { primary: '#B91C1C', secondary: '#14532D', pillBg: '#DC2626' },
    green: { primary: '#14532D', secondary: '#991B1B', pillBg: '#15803D' },
    gold: { primary: '#991B1B', secondary: '#14532D', pillBg: '#D97706' },
  }[opts.accent];

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: `linear-gradient(135deg, #0B2E1A 0%, ${accentColors.primary} 55%, #14532D 100%)`,
          padding: '52px',
          fontFamily: 'sans-serif',
          color: '#FFFDF9',
          position: 'relative',
        }}
      >
        {/* Top festive border bar */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '12px',
            background: '#D4AF37',
            display: 'flex',
          }}
        />

        {/* Decorative snow dots */}
        <div
          style={{
            position: 'absolute',
            top: '48px',
            right: '64px',
            width: '18px',
            height: '18px',
            borderRadius: '999px',
            background: 'rgba(255,255,255,0.45)',
            display: 'flex',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: '120px',
            right: '140px',
            width: '10px',
            height: '10px',
            borderRadius: '999px',
            background: 'rgba(253,230,138,0.65)',
            display: 'flex',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: '110px',
            right: '88px',
            width: '14px',
            height: '14px',
            borderRadius: '999px',
            background: 'rgba(255,255,255,0.35)',
            display: 'flex',
          }}
        />

        {/* Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              background: accentColors.pillBg,
              border: '2px solid #FDE68A',
              color: '#FFFFFF',
              padding: '10px 24px',
              borderRadius: '999px',
              fontSize: '24px',
              fontWeight: 700,
              display: 'flex',
            }}
          >
            {opts.badge}
          </div>
        </div>

        {/* Center Title & Subtitle */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
            background: 'rgba(255, 253, 249, 0.96)',
            color: '#0B2E1A',
            padding: '42px 46px',
            borderRadius: '28px',
            borderLeft: '12px solid #B91C1C',
            boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
          }}
        >
          <div
            style={{
              fontSize: '52px',
              fontWeight: 800,
              lineHeight: 1.15,
              color: '#0B2E1A',
              display: 'flex',
            }}
          >
            {opts.title}
          </div>
          <div
            style={{
              fontSize: '28px',
              fontWeight: 500,
              color: '#374151',
              lineHeight: 1.35,
              display: 'flex',
            }}
          >
            {opts.subtitle}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '24px',
            color: '#FDE68A',
            fontWeight: 700,
          }}
        >
          <div style={{ display: 'flex' }}>SECRET SANTA</div>
          <div style={{ display: 'flex', color: '#FFFFFF' }}>{opts.footer}</div>
        </div>
      </div>
    ),
    OG_SIZE
  );
}
