import { useId, type ReactNode } from 'react';

/**
 * Logo resmi Control Tower: menara pengawas ATC modern dengan kabin kaca panorama,
 * suar status aktif hijau emerald, dan gelombang radar di puncak.
 */
export function ControlTowerLogo({
  size = 32,
  className = '',
  decorative = false,
}: {
  size?: number;
  className?: string;
  decorative?: boolean;
}): ReactNode {
  const uid = useId();
  const bgId = `ct-bg-${uid}`;
  const glassId = `ct-glass-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden={decorative ? 'true' : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'Logo Control Tower'}
      className={className}
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E1B4B" />
          <stop offset="55%" stopColor="#312E81" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
        <linearGradient id={glassId} x1="21" y1="25" x2="43" y2="33" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="55%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>

      {/* Badge squircle */}
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill={`url(#${bgId})`}
        stroke="#818CF8"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />

      {/* Subtle radar ambient glow */}
      <circle cx="32" cy="18" r="15" fill="#38BDF8" opacity="0.16" />

      {/* Radar waves */}
      <path
        d="M24.2 10.2A8.5 8.5 0 0 0 24.2 17.6"
        stroke="#38BDF8"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M39.8 10.2A8.5 8.5 0 0 1 39.8 17.6"
        stroke="#38BDF8"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M19.4 7.3A14.2 14.2 0 0 0 19.4 20.4"
        stroke="#A5B4FC"
        strokeOpacity="0.72"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M44.6 7.3A14.2 14.2 0 0 1 44.6 20.4"
        stroke="#A5B4FC"
        strokeOpacity="0.72"
        strokeWidth="1.9"
        strokeLinecap="round"
      />

      {/* Antenna mast & active emerald beacon */}
      <path d="M32 14.5V21" stroke="#E0E7FF" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="32" cy="13.5" r="5.2" fill="#4ADE80" opacity="0.25" />
      <circle cx="32" cy="13.5" r="2.8" fill="#4ADE80" />

      {/* Observation cab roof */}
      <rect x="17" y="20.5" width="30" height="2.8" rx="1.4" fill="#E0E7FF" />

      {/* Observation cab trapezoid body */}
      <path d="M18.5 23.2H45.5L41.6 34.8H22.4L18.5 23.2Z" fill="#F8FAFC" />

      {/* Panoramic cyan glass window */}
      <path d="M21.2 25.3H42.8L40.2 32.5H23.8L21.2 25.3Z" fill={`url(#${glassId})`} />

      {/* Angled ATC window mullions */}
      <path d="M28.2 25.1L29.1 32.7" stroke="#1E1B4B" strokeWidth="1.5" />
      <path d="M35.8 25.1L34.9 32.7" stroke="#1E1B4B" strokeWidth="1.5" />

      {/* Observation deck collar */}
      <rect x="21" y="34.8" width="22" height="3.2" rx="1.4" fill="#C7D2FE" />

      {/* Tapered tower shaft */}
      <path d="M26 38H38L40.4 51.8H23.6L26 38Z" fill="#E0E7FF" />

      {/* Control deck structural windows */}
      <rect x="28.5" y="41.8" width="7" height="2.2" rx="1.1" fill="#312E81" opacity="0.45" />
      <rect x="28" y="46.2" width="8" height="2.2" rx="1.1" fill="#312E81" opacity="0.45" />

      {/* Base platform */}
      <rect x="17" y="51.6" width="30" height="3.8" rx="1.9" fill="#818CF8" />
    </svg>
  );
}
