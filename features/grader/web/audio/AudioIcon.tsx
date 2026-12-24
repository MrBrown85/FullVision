/** A recording's own icons: the lines of each on a square of 24. */
const LINES = {
  back: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5',
  forward: 'M21 12a9 9 0 1 1-3-6.7M21 4v5h-5',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  loop: 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  pause: 'M9 5v14M15 5v14',
  play: 'M7 4.5v15l13-7.5z',
} as const;

export const AudioIcon = ({ name, size = 18 }: { readonly name: keyof typeof LINES; readonly size?: number }) => (
  <svg
    aria-hidden="true"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={name === 'play' ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={LINES[name]} />
  </svg>
);
