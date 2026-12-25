export const PlayIcon = ({ isPlaying }: { readonly isPlaying: boolean }) => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill={isPlaying ? 'none' : 'currentColor'}
    stroke={isPlaying ? 'currentColor' : 'none'}
    strokeWidth="3"
    strokeLinecap="round"
  >
    <path d={isPlaying ? 'M9 5v14M15 5v14' : 'M7 4.5v15l13-7.5z'} />
  </svg>
);
