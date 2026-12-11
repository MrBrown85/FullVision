// What shared/audio-squeeze.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var AudioSqueeze: typeof import('../../../shared/audio-squeeze.js').AudioSqueeze;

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
  // Pure parts, loaded by the page and the worker (shared/audio-squeeze-pcm.js, -stream.js, -webm.js, -read.js).
  AudioSqueezePcm: any;
  AudioSqueezeStream: any;
  AudioSqueezeWebm: any;
  AudioSqueezeRead: any;
  AudioSqueezeResample: any;
}
