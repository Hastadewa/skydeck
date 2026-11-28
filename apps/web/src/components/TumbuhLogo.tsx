import type { ReactNode } from 'react';

/**
 * Logo default resmi Tumbuh (buku terbuka + tunas hijau + bintang koral).
 */
export function TumbuhLogo({
  size = 36,
  className = '',
  decorative = false,
}: {
  size?: number;
  className?: string;
  decorative?: boolean;
}): ReactNode {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden={decorative ? 'true' : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'Logo Tumbuh'}
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill="#FFF7E2"
        stroke="#F0D89C"
        strokeWidth="2"
      />
      <circle cx="32" cy="24" r="15" fill="#FFE6A3" opacity="0.55" />

      <path
        d="M11 36.8C17 34.8 25 35.8 32 39.8V52.5C25 49 17 48.5 11 50.5V36.8Z"
        fill="#F5B935"
      />
      <path
        d="M53 36.8C47 34.8 39 35.8 32 39.8V52.5C39 49 47 48.5 53 50.5V36.8Z"
        fill="#E39E1F"
      />

      <path
        d="M14 34.2C19.6 32.7 26.2 33.7 32 37.6V49.4C26.2 46.2 19.6 45.8 14 47.2V34.2Z"
        fill="#FFFDF9"
        stroke="#D6B16A"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M50 34.2C44.4 32.7 37.8 33.7 32 37.6V49.4C37.8 46.2 44.4 45.8 50 47.2V34.2Z"
        fill="#FFF7E6"
        stroke="#D6B16A"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />

      <path
        d="M18.2 39.2C21.8 38.7 25.4 39.3 28.2 40.7"
        stroke="#DFC694"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M18.2 43.1C21.4 42.7 24.4 43.1 26.8 44.1"
        stroke="#E8D5AE"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M45.8 39.2C42.2 38.7 38.6 39.3 35.8 40.7"
        stroke="#DFC694"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M45.8 43.1C42.6 42.7 39.6 43.1 37.2 44.1"
        stroke="#E8D5AE"
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      <path d="M32 37.2V26.2" stroke="#0A6E52" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M32 30C24.2 30 17.8 24.4 18.4 16.8C25.6 16.2 31.6 21.4 32 30Z" fill="#06D6A0" />
      <path
        d="M22.4 20.6C25.8 22.6 28.9 25.5 31.1 28.6"
        stroke="#0A6E52"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <path
        d="M32 26.8C32.5 18.2 38.8 12.8 46.2 13.8C46.7 21.4 40.2 26.8 32 26.8Z"
        fill="#0B8A66"
      />
      <path
        d="M42.2 17.4C38.7 19.3 35.4 22.2 32.9 25.4"
        stroke="#9BF4D8"
        strokeWidth="1.3"
        strokeLinecap="round"
      />

      <path
        d="M32 7.2L33.15 10.15L36.1 11.3L33.15 12.45L32 15.4L30.85 12.45L27.9 11.3L30.85 10.15L32 7.2Z"
        fill="#FF8C7A"
      />
    </svg>
  );
}
