// What shared/audio-squeeze*.js set for other files to use (docs/plans/audio-submissions-plan.md, slice A12).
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
interface Window {
  // The page's half (shared/audio-squeeze.js).
  AudioSqueeze: {
    supported(): boolean;
    squeeze(file: Blob, opts?: AudioSqueezeOpts): Promise<AudioSqueezeResult>;
    isOpus(mime: string | undefined): boolean;
    canUnpack(mime: string | undefined): boolean;
    toWav(blob: Blob): Promise<Blob>;
    headerOf(file: Blob): Promise<any>;
    small(): boolean;
    isIpad(): boolean;
    MAX_MS: number;
  };
  // Pure parts, loaded by the page and the worker (shared/audio-squeeze-pcm.js, -stream.js, -webm.js, -read.js).
  AudioSqueezePcm: any;
  AudioSqueezeStream: any;
  AudioSqueezeWebm: any;
  AudioSqueezeRead: any;
  AudioSqueezeResample: any;
}
