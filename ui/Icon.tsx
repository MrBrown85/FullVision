import type { ReactNode } from 'react';

interface Drawing {
  readonly size: number;
  /** The square it is drawn on, when not its own size. */
  readonly on?: number;
  readonly line: number;
  readonly shape: ReactNode;
}

/** The one set of line icons, drawn in the colour of the words beside them. In order of name. */
const DRAWINGS = {
  accept: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <circle cx="8" cy="8" r="6" />
        <path d="M5.5 8.2l1.8 1.8 3.2-3.5" />
      </>
    ),
  },
  back: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <path d="M5.5 3L2.5 6l3 3" />
        <path d="M2.5 6h7a4 4 0 0 1 0 8H7" />
      </>
    ),
  },
  calendar: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <rect x="2" y="3" width="12" height="11" rx="1.5" />
        <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
      </>
    ),
  },
  camera: {
    size: 11,
    on: 24,
    line: 2.4,
    shape: (
      <>
        <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
        <circle cx="12" cy="13" r="3.5" />
      </>
    ),
  },
  check: { size: 12, on: 24, line: 3, shape: <path d="M5 12.5l5 5L19.5 7" /> },
  chevron: { size: 10, line: 1.5, shape: <path d="M2 3.5l3 3 3-3" /> },
  chevronSmall: { size: 10, line: 1.3, shape: <path d="M2.5 4l2.5 2.5L7.5 4" /> },
  clear: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <circle cx="8" cy="8" r="6" />
        <path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" />
      </>
    ),
  },
  clock: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <circle cx="8" cy="8" r="6" />
        <path d="M8 4.8V8l2.2 1.4" />
      </>
    ),
  },
  close: { size: 11, on: 24, line: 3, shape: <path d="M6 6l12 12M18 6L6 18" /> },
  comment: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" />
        <path d="M5.5 7h5" />
      </>
    ),
  },
  copy: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5" />
        <path d="M10.5 5.5V3a1.5 1.5 0 0 0-1.5-1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h2.5" />
      </>
    ),
  },
  drop: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <path d="M3.5 3.5l9 9" />
        <path d="M12.5 3.5l-9 9" />
      </>
    ),
  },
  edit: { size: 14, on: 16, line: 1.5, shape: <path d="M11.5 1.5l3 3L5 14H2v-3L11.5 1.5z" /> },
  excused: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <circle cx="8" cy="8" r="6" />
        <path d="M3.8 12.2l8.4-8.4" />
      </>
    ),
  },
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
  file: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <path d="M9.5 1.5H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5z" />
        <path d="M9.5 1.5V5H13" />
        <path d="M5.5 8.5h5M5.5 11h3.5" />
      </>
    ),
  },
  filter: { size: 14, on: 24, line: 2.2, shape: <path d="M4 6h16M7 12h10M10 18h4" /> },
  grade: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <rect x="2" y="2" width="12" height="12" rx="2.5" />
        <path d="M5 8.2l2 2 4-4.4" />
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
  late: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <circle cx="8" cy="8" r="6" />
        <path d="M8 4.5V8l2.5 1.5" />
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
  link: {
    size: 20,
    on: 24,
    line: 2,
    shape: (
      <>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </>
    ),
  },
  lock: {
    size: 10,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <rect x="3" y="7" width="10" height="7" rx="1.5" />
        <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
      </>
    ),
  },
  microphone: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <rect x="6" y="1.5" width="4" height="8" rx="2" />
        <path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5" />
      </>
    ),
  },
  missing: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <path d="M9.5 1.5H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5z" />
        <path d="M9.5 1.5V5H13" />
        <path d="M6.5 8.5l3 3M9.5 8.5l-3 3" />
      </>
    ),
  },
  more: {
    size: 16,
    on: 24,
    line: 0,
    shape: (
      <g fill="currentColor">
        <circle cx="5" cy="12" r="1.8" />
        <circle cx="12" cy="12" r="1.8" />
        <circle cx="19" cy="12" r="1.8" />
      </g>
    ),
  },
  next: { size: 12, on: 24, line: 2.8, shape: <path d="M9 18l6-6-6-6" /> },
  observe: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
        <circle cx="8" cy="8" r="2" />
      </>
    ),
  },
  onlyOne: { size: 14, on: 16, line: 1.5, shape: <path d="M2 3h12l-4.5 5.5V13l-3 1.5V8.5z" /> },
  opensList: { size: 14, on: 16, line: 2, shape: <path d="M6 3l5 5-5 5" /> },
  people: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <circle cx="6" cy="5.5" r="2.5" />
        <path d="M1.5 13.5a4.5 4.5 0 0 1 9 0M10.5 3.2a2.5 2.5 0 0 1 0 4.6M12 9.6a4.5 4.5 0 0 1 2.5 3.9" />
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
  photo: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <rect x="1.5" y="2.5" width="13" height="11" rx="1.5" />
        <circle cx="5.5" cy="6.5" r="1.25" />
        <path d="M14.5 10.5l-3.5-3.5-6.5 6.5" />
      </>
    ),
  },
  pin: {
    size: 14,
    on: 24,
    line: 0,
    shape: <path fill="currentColor" d="M16 3l5 5-3 1-4 4 1 5-2 2-4-4-5 5-1-1 5-5-4-4 2-2 5 1 4-4z" />,
  },
  print: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <path d="M4.5 5.5v-4h7v4M4.5 11.5h-3v-6h13v6h-3" />
        <path d="M4.5 9.5h7v5h-7z" />
      </>
    ),
  },
  results: { size: 14, on: 16, line: 1.5, shape: <path d="M3 13.5V11M6.5 13.5V8M10 13.5V5.5M13.5 13.5v-11" /> },
  revise: {
    size: 11,
    on: 24,
    line: 2.6,
    shape: (
      <>
        <path d="M4 12a8 8 0 1 0 2.4-5.7" />
        <path d="M4 3v5h5" />
      </>
    ),
  },
  rubric: {
    size: 11,
    on: 24,
    line: 2.2,
    shape: (
      <>
        <path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z" />
        <path d="M4 19V5" />
      </>
    ),
  },
  search: {
    size: 14,
    on: 24,
    line: 2.4,
    shape: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </>
    ),
  },
  send: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <path d="M14.5 1.5L7 9" />
        <path d="M14.5 1.5l-4.5 13-3-5.5-5.5-3z" />
      </>
    ),
  },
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
  sort: { size: 12, line: 1.3, shape: <path d="M3.5 1.5v9M1.5 8.5l2 2 2-2M8.5 10.5v-9M6.5 3.5l2-2 2 2" /> },
  student: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <circle cx="8" cy="5.25" r="2.75" />
        <path d="M2.5 14a5.5 5.5 0 0 1 11 0" />
      </>
    ),
  },
  tray: {
    size: 13,
    on: 24,
    line: 2.4,
    shape: (
      <>
        <path d="M3 13h5l1.5 2.5h5L16 13h5" />
        <path d="M6 5h12l3 8v6H3v-6z" />
      </>
    ),
  },
  undo: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <path d="M5.5 3L2.5 6l3 3" />
        <path d="M2.5 6h7a4 4 0 0 1 0 8H7" />
      </>
    ),
  },
  upload: {
    size: 26,
    on: 24,
    line: 1.8,
    shape: (
      <>
        <path d="M12 15V4M7 9l5-5 5 5" />
        <path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
      </>
    ),
  },
  warning: {
    size: 12,
    on: 24,
    line: 2.2,
    shape: (
      <>
        <path d="M12 3l9.5 17h-19z" />
        <path d="M12 10v4M12 17v.5" />
      </>
    ),
  },
} satisfies Record<string, Drawing>;

export function Icon({ name }: { readonly name: keyof typeof DRAWINGS }) {
  const { size, on = size, line, shape }: Drawing = DRAWINGS[name];
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox={`0 0 ${on} ${on}`}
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
