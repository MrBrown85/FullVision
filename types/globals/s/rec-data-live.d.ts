// s/rec-data-live.js (audio submissions, slice A9): RecData's calls on the server. Types from types/recordings-seam.d.ts.
declare var RecDataLive: Omit<typeof RecData, 'demo' | 'presets'> & {
  _baseType(mime: string): string;
  ROUTES: Record<string, 1>;
};
