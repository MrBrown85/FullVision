// What shared/scan-label-look.js sets on the page: the picture as pixels, and the sticker read from them.
interface ScanLabelLookApi {
  pixels(picture: unknown): Promise<{ width: number; height: number; data: Uint8ClampedArray }>;
  look(
    jsQR: (data: Uint8ClampedArray, width: number, height: number) => unknown,
    px: { width: number; height: number; data: Uint8ClampedArray },
    pause?: () => Promise<unknown>,
  ): Promise<import('../../../shared/scan-label-pool.ts').ScanFound | null>;
  stickerCode(text: unknown): string;
  turnOf(location: unknown): number;
  MAX_LOOKS: number;
  TILES: number;
  SMALL: number;
}

declare var ScanLabelLook: ScanLabelLookApi;
