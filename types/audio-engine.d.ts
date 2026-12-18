// Globals for the audio-engine slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.

/** A kept range of one part's file, placed on the whole timeline (RecordingModel.segments). */
interface AudioSegment {
  part: RecPart;
  from: number;
  to: number;
  offset: number;
}

type AudioRecErrorCode = 'blocked' | 'none' | 'busy';

interface AudioRecHandle {
  readonly state: 'starting' | 'ready' | 'recording' | 'paused' | 'stopped';
  readonly mime: string;
  /** ms recorded so far, not counting pauses. */
  time(): number;
  pause(): void;
  resume(): void;
  stop(): Promise<{ blob: Blob; mime: string; ms: number }>;
}

interface AudioRecStartOpts {
  key: string;
  deviceId?: string;
  onLevel?: (level: number) => void;
  onSilent?: () => void;
  onStopped?: (info: { ms: number; reason: string }) => void;
}

interface AudioPeaksResult {
  ms: number;
  peaks: number[];
  silences: number[][];
  lead: number;
  tail: number;
}

interface AudioBufferLike {
  sampleRate: number;
  length: number;
  numberOfChannels: number;
  getChannelData(channel: number): Float32Array;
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

interface AudioWavePin {
  id: string;
  at: number;
  label: string;
  name?: string;
}
