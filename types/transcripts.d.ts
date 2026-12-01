// Globals for the transcripts slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.

type TranscribePart = { id: string; name?: string; url?: string; blob?: Blob; keep?: number[][]; ms: number };
type TranscribeProgress =
  | { stage: 'model'; loaded: number; total: number; label: string }
  | { stage: 'part'; index: number; count: number; label: string };
type TranscribeCode =
  'unsupported' | 'device' | 'not-available' | 'download' | 'space' | 'audio' | 'busy' | 'cancelled' | 'failed';
type TranscribeError = Error & { code: TranscribeCode; detail?: string };

// The on-device transcript engine (shared/transcribe.js). Audio and words never leave the device.
declare var Transcriber: {
  VERSION: string;
  supported(): boolean;
  ready(): Promise<boolean>;
  run(
    parts: TranscribePart[],
    opts?: { lang?: string; title?: string; by?: 'students' | 'teacher'; onProgress?: (p: TranscribeProgress) => void },
  ): Promise<RecTranscript>;
  cancel(): void;
  label(p: any, title?: string): string;
  message(code: string): string;
  jobs(
    parts: TranscribePart[],
  ): { part: TranscribePart; from: number; to: number; offset: number; index: number; count: number }[];
  toLines(job: any, chunks: { s: number; e?: number | null; text: string }[]): RecTranscript['lines'];
  monoAt16k(buf: AudioBuffer): Float32Array;
  _useWorker(fn: () => Worker): void;
};
interface Window {
  Transcriber: typeof Transcriber;
}
