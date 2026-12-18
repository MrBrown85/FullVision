// What shared/audio-squeeze.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var AudioSqueeze: typeof import('../../../shared/audio-squeeze.ts').AudioSqueeze;

interface AudioSqueezeResult {
  blob: Blob;
  mime: 'audio/webm';
  ms: number;
  peaks: number[];
  bytesIn: number;
  bytesOut: number;
  encoder: 'webcodecs' | 'wasm';
  /** How long the worker itself took, in ms. */
  workMs: number;
}
interface AudioSqueezeOpts {
  onProgress?: (fraction: number) => void;
  onPiece?: (piece: Uint8Array) => void;
  signal?: AbortSignal;
  always?: boolean;
  forceWasm?: boolean;
  /** Tests only: how long a silent worker is waited for (15 s). */
  stallMs?: number;
}
/** A WAV or AIFF header (shared/audio-squeeze-pcm.js). `guessed`: the file did not say how long its sound is. */
interface AudioSqueezePcmHeader {
  container: 'wav' | 'aiff';
  format: 'int' | 'float';
  bits: number;
  channels: number;
  rate: number;
  little: boolean;
  signed8: boolean;
  block: number;
  dataStart: number;
  dataBytes: number;
  frames: number;
  guessed: boolean;
}
interface Window {
  // Pure parts, loaded by the page and the worker (shared/audio-squeeze-pcm.js, -stream.js); -webm.js, -read.js and
  // -resample.js run in the worker only.
  AudioSqueezePcm: {
    /** null: not a WAV or AIFF this can read. `more`: the header goes on past the bytes given. */
    parse(head: Uint8Array, fileSize: number): AudioSqueezePcmHeader | { more: number } | null;
    trimTail(h: AudioSqueezePcmHeader, tail: Uint8Array, tailStart: number, fileSize: number): AudioSqueezePcmHeader;
  };
  AudioSqueezeStream: {
    budget(deviceMemoryGb: number | undefined): number;
    isSmall(deviceMemoryGb: number | undefined): boolean;
    fitsWhole(fileBytes: number, ms: number, limit: number, channels?: number): boolean;
    keepSmaller(bytesIn: number, bytesOut: number): 'squeezed' | 'original';
  };
}
