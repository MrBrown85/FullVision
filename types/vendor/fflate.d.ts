// The part of fflate (vendor/fflate/fflate.min.js) the handout viewer and the Word reader call.
interface FflateLib {
  unzipSync(
    bytes: Uint8Array,
    opts?: { filter?: (f: { name: string; originalSize: number }) => boolean },
  ): Record<string, Uint8Array>;
  zipSync(files: Record<string, Uint8Array>): Uint8Array;
}

interface Window {
  fflate?: FflateLib;
}
