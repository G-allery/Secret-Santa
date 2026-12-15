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
    red: { primary: '#991B1B', pillBg: '#DC2626' },
    green: { primary: '#14532D', pillBg: '#15803D' },
    gold: { primary: '#991B1B', pillBg: '#D97706' },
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
          background: `linear-gradient(135deg, #072213 0%, ${accentColors.primary} 55%, #14532D 100%)`,
          padding: '48px 54px',
          fontFamily: 'sans-serif',
          color: '#FFFDF9',
          position: 'relative',
        }}
      >
        {/* Top festive gold bar */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '12px',
            background: '#FBBF24',
            display: 'flex',
          }}
        />

        {/* Top row: Badge + Christmas Gift Box Artwork */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div
            style={{
              background: accentColors.pillBg,
              border: '2px solid #FDE68A',
              color: '#FFFFFF',
              padding: '10px 26px',
              borderRadius: '999px',
              fontSize: '24px',
              fontWeight: 800,
              display: 'flex',
            }}
          >
            {opts.badge}
          </div>

          {/* Festive Gift Box SVG Illustration */}
          <svg width="88" height="88" viewBox="0 0 64 64" fill="none">
            <rect width="64" height="64" rx="16" fill="#0B2E1A" />
            <rect x="16" y="28" width="32" height="22" rx="4" fill="#DC2626" />
            <rect x="13" y="22" width="38" height="7.5" rx="2.5" fill="#EF4444" />
            <rect x="29" y="22" width="6" height="28" fill="#FBBF24" />
            <rect x="16" y="36" width="32" height="4" fill="#FBBF24" />
            <path d="M32 22C32 22 24 13 20.5 16.2C17.8 18.7 22.5 22 32 22Z" fill="#FBBF24" />
            <path d="M32 22C32 22 40 13 43.5 16.2C46.2 18.7 41.5 22 32 22Z" fill="#FBBF24" />
            <path
              d="M32 6L33.5 9.8L37.5 10.1L34.4 12.7L35.4 16.5L32 14.4L28.6 16.5L29.6 12.7L26.5 10.1L30.5 9.8L32 6Z"
              fill="#FDE68A"
            />
          </svg>
        </div>

        {/* Center Title & Subtitle Card */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            background: 'rgba(255, 253, 249, 0.97)',
            color: '#0B2E1A',
            padding: '40px 46px',
            borderRadius: '28px',
            borderLeft: '14px solid #B91C1C',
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
              fontSize: '27px',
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
            fontWeight: 800,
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
