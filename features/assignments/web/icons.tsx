import type { ReactNode } from 'react';

/** The page's own line icons, drawn as those every page shares are (ui/Icon.tsx). */
const drawn = (shape: ReactNode) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {shape}
  </svg>
);

export const ICONS = {
  assess: drawn(
    <path d="M3.7 2.5h8.6a1.2 1.2 0 0 1 1.2 1.2v2.1a1.2 1.2 0 0 1-1.2 1.2H3.7a1.2 1.2 0 0 1-1.2-1.2V3.7a1.2 1.2 0 0 1 1.2-1.2z M3.7 9h8.6a1.2 1.2 0 0 1 1.2 1.2v2.1a1.2 1.2 0 0 1-1.2 1.2H3.7a1.2 1.2 0 0 1-1.2-1.2v-2.1A1.2 1.2 0 0 1 3.7 9z" />,
  ),
  bringIn: drawn(<path d="M9.5 2h3a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-3 M2 8h8.5M7.5 5l3 3-3 3" />),
  calendar: drawn(
    <path d="M3.5 3h9A1.5 1.5 0 0 1 14 4.5v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-8A1.5 1.5 0 0 1 3.5 3z M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />,
  ),
  clip: drawn(
    <path d="M14 8l-5.7 5.7a4 4 0 0 1-5.6-5.7l6-6a2.7 2.7 0 0 1 3.8 3.8l-6 6a1.3 1.3 0 0 1-1.9-1.9l5.6-5.5" />,
  ),
  checklist: drawn(<path d="M1.5 4.5l1.5 1.5 2.5-3 M1.5 11l1.5 1.5 2.5-3 M8 4.5h6.5M8 11h6.5" />),
  collapse: drawn(<path d="M5 2.5l3 3 3-3 M5 13.5l3-3 3 3" />),
  expand: drawn(<path d="M5 6l3-3 3 3 M5 10l3 3 3-3" />),
  open: drawn(<path d="M10 2h4v4M6.7 9.3L14 2M14 9.3V14H2V2h4.7" />),
  quiz: drawn(
    <>
      <circle cx="8" cy="8" r="6.5" />
      <path d="M6.1 6.2a2 2 0 0 1 3.8.8c0 1.3-1.9 1.6-1.9 2.8 M8 11.9v.1" />
    </>,
  ),
} as const;
