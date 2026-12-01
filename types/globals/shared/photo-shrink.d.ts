// What shared/photo-shrink.js sets for other files to use, as the type check sees it.
declare var PhotoShrink: { prepare(file: unknown, opts?: unknown): Promise<any>; REASONS: Record<string, string> };
interface Window {
  PhotoShrink?: typeof PhotoShrink;
}
