import type { ReactNode } from 'react';

interface Drawing {
  readonly size: number;
  readonly line: number;
  readonly shape: ReactNode;
}

/** The one set of line icons, drawn in the colour of the words beside them. */
const DRAWINGS = {
  sidebar: {
    size: 16,
    line: 1.25,
    shape: (
      <>
        <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
        <path d="M5.5 2.5v11" />
      </>
    ),
  },
  help: {
    size: 16,
    line: 1.3,
    shape: (
      <>
        <circle cx="8" cy="8" r="6.5" />
        <path d="M6.2 6.2a1.9 1.9 0 0 1 3.6.7c0 1.3-1.8 1.6-1.8 2.7" />
        <circle cx="8" cy="11.6" r="0.4" fill="currentColor" />
      </>
    ),
  },
  person: {
    size: 16,
    line: 1.3,
    shape: (
      <>
        <circle cx="8" cy="5" r="3" />
        <path d="M2 14c0-3 2.5-5 6-5s6 2 6 5" />
      </>
    ),
  },
  letter: {
    size: 24,
    line: 1.6,
    shape: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path d="m3.5 7 8.5 6 8.5-6" />
      </>
    ),
  },
  chevron: { size: 10, line: 1.5, shape: <path d="M2 3.5l3 3 3-3" /> },
  chevronSmall: { size: 10, line: 1.3, shape: <path d="M2.5 4l2.5 2.5L7.5 4" /> },
  sort: { size: 12, line: 1.3, shape: <path d="M3.5 1.5v9M1.5 8.5l2 2 2-2M8.5 10.5v-9M6.5 3.5l2-2 2 2" /> },
  eye: {
    size: 12,
    line: 1.3,
    shape: (
      <>
        <path d="M1 6s1.8-3.5 5-3.5S11 6 11 6 9.2 9.5 6 9.5 1 6 1 6z" />
        <circle cx="6" cy="6" r="1.5" />
      </>
    ),
  },
} satisfies Record<string, Drawing>;

export function Icon({ name }: { readonly name: keyof typeof DRAWINGS }) {
  const { size, line, shape } = DRAWINGS[name];
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={line}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shape}
    </svg>
  );
}
