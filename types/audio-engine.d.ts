// Globals for the audio-engine slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.

/** A kept range of one part's file, placed on the whole timeline (RecordingModel.segments). */
interface AudioSegment {
  part: RecPart;
  from: number;
  to: number;
  offset: number;
}

interface AudioRecHandle {
  readonly state: 'starting' | 'ready' | 'recording' | 'paused' | 'stopped';
  readonly mime: string;
  /** ms recorded so far, not counting pauses. */
  time(): number;
  pause(): void;
  resume(): void;
  stop(): Promise<{ blob: Blob; mime: string; ms: number }>;
}

interface AudioPlayerApi {
  play(): Promise<void>;
  pause(): void;
  toggle(): Promise<void>;
  seek(ms: number): void;
  time(): number;
  duration(): number;
  playing(): boolean;
  rate(r: 1 | 1.5 | 2 | number): number;
  skipSilence(on: boolean, silencesByPart?: Record<string, number[][]>): void;
  boost(on: boolean): boolean;
  loop(a: number | null, b?: number): number[] | null;
  preview(a: number, b: number): void;
  on(name: 'time', fn: (ms: number) => void): () => void;
  on(name: 'part', fn: (index: number, segment: AudioSegment) => void): () => void;
  on(name: 'end', fn: () => void): () => void;
  on(name: 'error', fn: (err: unknown) => void): () => void;
  mediaSession(info: { title: string; artist?: string }): void;
  destroy(): void;
}
