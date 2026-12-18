// The part of jsQR (vendor/jsqr/jsQR.js) the sticker reader calls: pixels in, a found code (or null) out.
interface Window {
  jsQR?: (data: Uint8ClampedArray, width: number, height: number) => unknown;
}
