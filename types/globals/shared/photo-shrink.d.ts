// What shared/photo-shrink.js sets for other files to use, as the type check sees it.
declare var PhotoShrink: {
  /** px, the long side of a thumbnail. */
  THUMB_LONG_SIDE: number;
  prepare(file: unknown, opts?: unknown): Promise<any>;
  REASONS: Record<string, string>;
  sniff(bytes: Uint8Array): string | null;
  classify(file: unknown): { ok: boolean; kind?: string; reason?: string };
  stripMetadata(bytes: Uint8Array): Uint8Array;
};
interface Window {
  PhotoShrink?: typeof PhotoShrink;
}
