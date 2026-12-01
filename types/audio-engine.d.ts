// Globals for the audio-engine slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.

/** A kept range of one part's file, placed on the whole timeline (RecordingModel.segments). */
interface AudioSegment {
  part: any;
  from: number;
  to: number;
  offset: number;
}

type AudioRecErrorCode = 'blocked' | 'none' | 'busy';

interface AudioRecHandle {
  readonly state: 'starting' | 'recording' | 'paused' | 'stopped';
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
  on(name: 'time' | 'part' | 'end' | 'error', fn: (...args: any[]) => void): () => void;
  mediaSession(info: { title: string; artist?: string }): void;
  destroy(): void;
}

interface AudioWavePin {
  id: string;
  at: number;
  label: string;
  name?: string;
}

interface Window {
  // Timeline maths for the player (shared/audio-timeline.js).
  AudioTimeline: {
    KEEP: number;
    partId(part: any): string;
    total(segments: AudioSegment[]): number;
    clamp(ms: number, lo: number, hi: number): number;
    locate(segments: AudioSegment[], ms: number): { index: number; file: number } | null;
    toTimeline(segments: AudioSegment[], index: number, fileMs: number): number;
    silencesIn(silences: number[][], from: number, to: number): number[][];
    skipTarget(silences: number[][], fileMs: number): number | null;
    segmentSilences(segments: AudioSegment[], byPart: Record<string, number[][]>): number[][][];
    range(a: number, b: number, end: number): number[] | null;
    CATCH: number;
    pace(clock: number, sound: number, drift: number, was: number): number;
  };
  // Peaks, silences, decoding and WAV (shared/audio-peaks.js).
  AudioPeaks: {
    SILENCE_MS: number;
    fromBlob(blob: Blob, bars?: number): Promise<AudioPeaksResult>;
    fromBuffer(buf: AudioBufferLike, bars?: number): AudioPeaksResult;
    decode(blob: Blob): Promise<AudioBuffer>;
    wav(buf: AudioBufferLike): Blob;
  };
  // A recording's pieces in IndexedDB while it records (shared/audio-rec-store.js).
  AudioRecStore: {
    put(key: string, n: number, blob: Blob, mime: string, ms: number): Promise<boolean>;
    pieces(key: string): Promise<{ key: string; n: number; blob: Blob; mime: string; ms: number; at: number }[]>;
    clear(key: string): Promise<void>;
    keys(): Promise<string[]>;
  };
  // One recording in progress (shared/audio-rec-session.js); AudioRecorder.start makes it.
  AudioRecSession: { create(opts: AudioRecStartOpts, mime: string, cfg: any): any };
  // The microphone (shared/audio-recorder.js).
  AudioRecorder: {
    TYPES: string[];
    support(): { record: boolean; mime: string | null; wakeLock: boolean; mics: boolean };
    mics(): Promise<{ deviceId: string; label: string }[]>;
    start(opts: AudioRecStartOpts): Promise<AudioRecHandle>;
    recover(key: string): Promise<{ blob: Blob; mime: string; ms: number; at: number } | null>;
    discard(key: string): Promise<void>;
    pending(): Promise<string[]>;
    pickMime(can: (type: string) => boolean): string | null;
    errorCode(err: any): AudioRecErrorCode;
    levelOf(frame: Uint8Array): number;
  };
  // The device's side of playback: WAV fallback, Boost, lock screen (shared/audio-output.js).
  AudioOutput: {
    canPlay(mime: string | undefined): boolean;
    playable(src: string | Blob, mime: string | undefined, made: (url: string) => void): Promise<string>;
    setRate(el: HTMLMediaElement, rate: number): void;
    makeBoost(): {
      adopt(el: HTMLMediaElement): void;
      set(on: boolean, els: HTMLMediaElement[]): boolean;
      close(): void;
      on: boolean;
    };
    lockScreen(
      player: { play(): any; pause(): void; seek(ms: number): void; time(): number },
      info: { title: string; artist?: string },
    ): () => void;
    position(t: number, total: number, rate: number): void;
    /** Says which Blob an object URL stands for, so the WAV fallback can decode it; gives back the URL. */
    remember(url: string, blob: Blob): string;
    forget(url: string): void;
    blobOf(url: string): Blob | null;
  };
  // Several files played as one timeline (shared/audio-player.js).
  AudioPlayer: {
    /** urlOf may resolve to an address or to the file itself (a Blob; needed for the WAV fallback). */
    create(opts: {
      segments: AudioSegment[];
      urlOf: (part: any) => Promise<string | Blob> | string | Blob;
    }): AudioPlayerApi;
    RATES: number[];
    remember(url: string, blob: Blob): string;
    forget(url: string): void;
  };
  // The waveform (shared/audio-wave.js, shared/audio-wave.css).
  AudioWave: {
    html(peaks: number[], opts?: { height?: number }): string;
    paint(
      el: Element,
      state: {
        played?: number;
        boundaries?: number[];
        pins?: AudioWavePin[];
        loop?: number[] | null;
        trimmed?: number[][];
      },
    ): void;
    at(el: Element, clientX: number): number;
  };
}
