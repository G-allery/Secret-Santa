import React from 'react';

export function GiftCrest({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="4" y="4" width="32" height="32" rx="10" fill="#991B1B" />
      <rect x="11" y="18" width="18" height="11" rx="2.2" fill="#DC2626" stroke="#FDE68A" strokeWidth="1.4" />
      <rect x="9.5" y="14.5" width="21" height="4" rx="1.2" fill="#FBBF24" />
      <path d="M20 14.5V29" stroke="#FDE68A" strokeWidth="2" />
      <path
        d="M20 14.5C20 14.5 16.5 10.2 14.5 11.6C12.8 12.8 14.5 14.5 20 14.5Z"
        fill="#FBBF24"
      />
      <path
        d="M20 14.5C20 14.5 23.5 10.2 25.5 11.6C27.2 12.8 25.5 14.5 20 14.5Z"
        fill="#FBBF24"
      />
    </svg>
  );
}

export function PineDivider() {
  return (
    <div className="flex items-center gap-3 my-4" aria-hidden="true">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#166534]/30 to-[#B91C1C]/35" />
      <div className="flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-[#B91C1C]" />
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path
            d="M10 2L12.1 7.2L17.5 7.6L13.3 11.1L14.6 16.5L10 13.5L5.4 16.5L6.7 11.1L2.5 7.6L7.9 7.2L10 2Z"
            stroke="#D97706"
            strokeWidth="1.4"
            fill="#FBBF24"
            fillOpacity="0.45"
          />
        </svg>
        <span className="w-2 h-2 rounded-full bg-[#15803D]" />
      </div>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#166534]/30 to-[#B91C1C]/35" />
    </div>
  );
}

export function HollyCorner({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M8 24C14 14 24 12 28 20C20 24 14 26 8 24Z"
        fill="#15803D"
      />
      <path
        d="M24 8C34 14 36 24 28 28C24 20 22 14 24 8Z"
        fill="#166534"
      />
      <circle cx="26" cy="22" r="3.5" fill="#DC2626" />
      <circle cx="21" cy="26" r="3" fill="#B91C1C" />
      <circle cx="29" cy="27" r="2.8" fill="#EF4444" />
    </svg>
  );
}
