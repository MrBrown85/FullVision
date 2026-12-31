import type { ReactNode } from 'react';

interface Drawing {
  readonly size: number;
  /** The square it is drawn on, when not its own size. */
  readonly on?: number;
  readonly line: number;
  readonly shape: ReactNode;
}

/** One line on a square of 16, as most are. */
const plain = (d: string): Drawing => ({ size: 14, on: 16, line: 1.5, shape: <path d={d} /> });

/** The one set of line icons, drawn in the colour of the words beside them. In order of name. */
const DRAWINGS = {
  again: { size: 14, on: 24, line: 2, shape: <path d="M21 12a9 9 0 1 1-3-6.7 M21 4v5h-5" /> },
  archive: plain('M1.5 2.5h13v3h-13z M2.5 5.5v8h11v-8M6.5 8.5h3'),
  arrowDown: { size: 14, on: 16, line: 1.8, shape: <path d="M8 2.5v11M3.5 9 8 13.5 12.5 9" /> },
  arrowRight: {
    size: 14,
    on: 16,
    line: 1.8,
    shape: <path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" />,
  },
  arrowUp: { size: 14, on: 16, line: 1.8, shape: <path d="M8 13.5v-11M3.5 7 8 2.5 12.5 7" /> },
  assign: plain(
    'M5.5 2.5H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-10a1 1 0 0 0-1-1h-1.5 M5.5 1.5h5v2.5h-5z M5.8 9.3l1.7 1.7 3-3.4',
  ),
  bell: plain('M4 7a4 4 0 0 1 8 0c0 3.5 1.5 4.5 1.5 4.5h-11S4 10.5 4 7z M6.7 14h2.6'),
  book: {
    size: 14,
    on: 24,
    line: 2,
    shape: <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" />,
  },
  calendar: plain(
    'M3.5 3h9A1.5 1.5 0 0 1 14 4.5v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-8A1.5 1.5 0 0 1 3.5 3z M2 6.5h12M5.5 1.5v3M10.5 1.5v3',
  ),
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
  checklist: plain('M1.5 4.5l1.5 1.5 2.5-3 M1.5 11l1.5 1.5 2.5-3 M8 4.5h6.5M8 11h6.5'),
  chevron: { size: 10, line: 1.5, shape: <path d="M2 3.5l3 3 3-3" /> },
  chevronSmall: { size: 10, line: 1.3, shape: <path d="M2.5 4l2.5 2.5L7.5 4" /> },
  clear: plain('M8 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12z M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4'),
  close: { size: 11, on: 24, line: 3, shape: <path d="M6 6l12 12M18 6L6 18" /> },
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
  dateEarlier: plain(
    'M3.5 3h9A1.5 1.5 0 0 1 14 4.5v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-8A1.5 1.5 0 0 1 3.5 3z M2 6.5h12M5.5 1.5v3M10.5 1.5v3 M9 8.3l-2 2 2 2',
  ),
  dateLater: plain(
    'M3.5 3h9A1.5 1.5 0 0 1 14 4.5v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-8A1.5 1.5 0 0 1 3.5 3z M2 6.5h12M5.5 1.5v3M10.5 1.5v3 M7 8.3l2 2-2 2',
  ),
  dateNone: plain(
    'M3.5 3h9A1.5 1.5 0 0 1 14 4.5v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-8A1.5 1.5 0 0 1 3.5 3z M2 6.5h12M5.5 1.5v3M10.5 1.5v3 M6.3 8.6l3.4 3.4M9.7 8.6l-3.4 3.4',
  ),
  download: plain('M8 1.5v8.5M4.5 6.5 8 10l3.5-3.5M2 11v3h12v-3'),
  dropDown: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <rect x="1.5" y="4" width="13" height="8" rx="1.5" />
        <path d="M8.5 7.2l1.8 1.8 1.8-1.8" />
      </>
    ),
  },
  edit: plain('M11.5 1.5l3 3L5 14H2v-3L11.5 1.5z'),
  everyone: plain('M1 8.5l3 3 6-7 M7.5 11l.5.5 6-7'),
  excused: plain('M8 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12z M3.8 12.2l8.4-8.4'),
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
  file: plain('M9.5 1.5H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5z M9.5 1.5V5H13 M5.5 8.5h5M5.5 11h3.5'),
  filter: { size: 14, on: 24, line: 2.2, shape: <path d="M4 6h16M7 12h10M10 18h4" /> },
  flag: plain('M3 14.5v-13M3 2.5h9.5l-2.5 3.25 2.5 3.25H3'),
  folder: plain('M1.5 4.5a1 1 0 0 1 1-1H6l1.5 2h6a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z'),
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
  heading: plain('M4 2.5v11M12 2.5v11M4 8h8'),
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
  hide: plain(
    'M6.3 3.8A6.5 6.5 0 0 1 8 3.5C12 3.5 14.5 8 14.5 8a11 11 0 0 1-1.9 2.4M9.4 9.4A2 2 0 0 1 6.6 6.6M4 4.9A11 11 0 0 0 1.5 8S4 12.5 8 12.5a6.5 6.5 0 0 0 2.9-.7M2 2l12 12',
  ),
  info: plain('M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z M8 7.3V11M8 4.9v.1'),
  late: plain('M8 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12z M8 4.5V8l2.5 1.5'),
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
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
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
  missing: plain(
    'M9.5 1.5H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5z M9.5 1.5V5H13 M6.5 8.5l3 3M9.5 8.5l-3 3',
  ),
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
  onlyOne: plain('M2 3h12l-4.5 5.5V13l-3 1.5V8.5z'),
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
  play: { size: 14, on: 24, line: 2, shape: <path d="M7 4l13 8-13 8z" fill="currentColor" /> },
  plus: { size: 14, on: 24, line: 2.4, shape: <path d="M12 5v14M5 12h14" /> },
  popOut: { size: 14, on: 16, line: 1.6, shape: <path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" /> },
  print: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <path d="M4.5 6V2h7v4M4.5 9.5h7V14h-7z" />
        <rect x="1.5" y="6" width="13" height="5.5" rx="1" />
      </>
    ),
  },
  results: plain('M3 13.5V11M6.5 13.5V8M10 13.5V5.5M13.5 13.5v-11'),
  revise: {
    size: 11,
    on: 24,
    line: 2.6,
    shape: <path d="M4 12a8 8 0 1 0 2.4-5.7 M4 3v5h5" />,
  },
  rubric: {
    size: 11,
    on: 24,
    line: 2.2,
    shape: <path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z M4 19V5" />,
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
  send: plain('M14.5 1.5L7 9 M14.5 1.5l-4.5 13-3-5.5-5.5-3z'),
  settings: plain(
    'M6.9 3.4 7.0 1.6 9.0 1.6 9.1 3.4 10.5 4.0 11.8 2.7 13.3 4.2 12.0 5.5 12.6 6.9 14.4 7.0 14.4 9.0 12.6 9.1 12.0 10.5 13.3 11.8 11.8 13.3 10.5 12.0 9.1 12.6 9.0 14.4 7.0 14.4 6.9 12.6 5.5 12.0 4.2 13.3 2.7 11.8 4.0 10.5 3.4 9.1 1.6 9.0 1.6 7.0 3.4 6.9 4.0 5.5 2.7 4.2 4.2 2.7 5.5 4.0z M8 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  ),
  share: plain(
    'M5.8 7l4.4-2.5M5.8 9l4.4 2.5 M12 1.7a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z M4 6.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z M12 10.7a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z',
  ),
  shuffle: plain('M1.5 4.5h2.5c3.5 0 4 7 7.5 7h3M1.5 11.5h2.5c3.5 0 4-7 7.5-7h3M12.5 2.5l2 2-2 2M12.5 9.5l2 2-2 2'),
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
  signOut: plain('M6.5 2h-3A1.5 1.5 0 0 0 2 3.5v9A1.5 1.5 0 0 0 3.5 14h3 M6 8h8.5M11.5 5l3 3-3 3'),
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
  subtitle: plain('M2 4h12M2 8h8M2 12h5'),
  trash: plain('M2 4h12M5.5 4V2.5h5V4M3.5 4l.8 9.5h7.4l.8-9.5'),
  tray: {
    size: 13,
    on: 24,
    line: 2.4,
    shape: <path d="M3 13h5l1.5 2.5h5L16 13h5 M6 5h12l3 8v6H3v-6z" />,
  },
  unassign: plain(
    'M5.5 2.5H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-10a1 1 0 0 0-1-1h-1.5 M5.5 1.5h5v2.5h-5z M6.3 7.8l3.4 3.4M9.7 7.8l-3.4 3.4',
  ),
  undo: plain('M5.5 3L2.5 6l3 3 M2.5 6h7a4 4 0 0 1 0 8H7'),
  unlock: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <rect x="3" y="7" width="10" height="7" rx="1.5" />
        <path d="M5.5 7V4.5a2.5 2.5 0 0 1 4.8-1" />
      </>
    ),
  },
  upload: {
    size: 26,
    on: 24,
    line: 1.8,
    shape: <path d="M12 15V4M7 9l5-5 5 5 M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />,
  },
  wall: {
    size: 14,
    on: 16,
    line: 1.5,
    shape: (
      <>
        <rect x="1.5" y="2" width="5.5" height="5.5" rx="1" />
        <rect x="9" y="2" width="5.5" height="5.5" rx="1" />
        <rect x="1.5" y="9" width="5.5" height="5" rx="1" />
        <rect x="9" y="9" width="5.5" height="5" rx="1" />
      </>
    ),
  },
  warning: {
    size: 12,
    on: 24,
    line: 2.2,
    shape: <path d="M12 3l9.5 17h-19z M12 10v4M12 17v.5" />,
  },
  withdraw: plain('M6 2.5a2.75 2.75 0 1 1 0 5.5 2.75 2.75 0 0 1 0-5.5z M1 14a5 5 0 0 1 10 0M11 6h4'),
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
