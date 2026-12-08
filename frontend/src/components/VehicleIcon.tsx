import React from 'react';
import type { CategoryCode } from '../domain/types';

export const VehicleIllustration: React.FC<{
  category: CategoryCode;
  className?: string;
}> = ({ category, className = 'w-10 h-10' }) => {
  if (category === 'MOTOR') {
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <rect width="48" height="48" rx="10" fill="#F1F5F9" />
        <circle cx="14" cy="31" r="5.5" stroke="#0F172A" strokeWidth="2.2" />
        <circle cx="34" cy="31" r="5.5" stroke="#0F172A" strokeWidth="2.2" />
        <path
          d="M14 31l5-10h7l4 6h4M24 21l-2-5h5M30 27l4 4"
          stroke="#0F766E"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (category === 'BUS') {
    return (
      <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
        <rect width="48" height="48" rx="10" fill="#F1F5F9" />
        <rect x="9" y="14" width="30" height="17" rx="3" stroke="#0F172A" strokeWidth="2.2" />
        <path d="M9 24h30M17 14v10M26 14v10" stroke="#0F766E" strokeWidth="2" />
        <circle cx="15.5" cy="33.5" r="2.5" fill="#0F172A" />
        <circle cx="32.5" cy="33.5" r="2.5" fill="#0F172A" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect width="48" height="48" rx="10" fill="#F1F5F9" />
      <path
        d="M10 27l3.5-8.5A3 3 0 0116.3 16.5h15.4a3 3 0 012.8 2L38 27v5a1.5 1.5 0 01-1.5 1.5h-2a1.5 1.5 0 01-1.5-1.5v-1H15v1a1.5 1.5 0 01-1.5 1.5h-2A1.5 1.5 0 0110 32v-5z"
        stroke="#0F172A"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M12.5 25h23" stroke="#0F766E" strokeWidth="2" />
      <circle cx="15.5" cy="28" r="1.5" fill="#0F766E" />
      <circle cx="32.5" cy="28" r="1.5" fill="#0F766E" />
    </svg>
  );
};
