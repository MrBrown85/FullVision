import type { MomentId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import type { Moment, Recording } from '../../../../data-api/recordings.ts';
import type { Loop } from '../../model/listening.ts';
import type { partAdded, RecordingCard } from '../../model/recording.ts';

/** What can change while a recording is open, but the time. */
export interface Listening {
  readonly isPlaying: boolean;
  /** Where the teacher left it, while that is said. */
  readonly resumed: number | null;
  readonly loop: Loop | null;
  /** Why it can't be played. '' for nothing. */
  readonly failed: string;
  readonly moments: readonly Moment[];
  /** Made on the first sending, and moved here. */
  readonly earlier: readonly MomentId[];
  /** A part that came after the teacher first opened it. */
  readonly added: ReturnType<typeof partAdded>;
}

/** The recording that is open. */
export interface Opened {
  readonly cell: Cell;
  readonly recording: Recording;
  /** The one sent the first time, to look back at. */
  readonly isFirst: boolean;
  /** Null for a link. */
  readonly card: RecordingCard | null;
}

/** Calls everyone who asked to hear. */
export function makeBell() {
  const all = new Set<() => void>();
  const listen = (heard: () => void) => {
    all.add(heard);
    return () => {
      all.delete(heard);
    };
  };
  return { listen, ring: () => all.forEach(heard => heard()) };
}

export function makeStore(start: Listening) {
  const bell = makeBell();
  let now = start;
  return {
    listen: bell.listen,
    now: () => now,
    set: (next: Partial<Listening>) => {
      now = { ...now, ...next };
      bell.ring();
    },
  };
}

export type Store = ReturnType<typeof makeStore>;
