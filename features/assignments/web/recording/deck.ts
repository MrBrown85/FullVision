import type { AssessmentId, ClassId, StudentId } from '../../../../data-api/ids.ts';
import type { RecordingPlayer } from '../../../../data-api/recordingPlayer.ts';
import { openPlayer } from '../../../../data-api/recordingPlayer.ts';
import { readListeningWays } from '../../../../data-api/recordings.ts';

/** One recording of the page: a group's is under one of its members. */
export interface Reel {
  readonly assessmentId: AssessmentId;
  readonly owner: StudentId;
}

export interface DeckNow {
  /** The one on. It stays on while it is paused. */
  readonly reel: Reel | null;
  readonly isPlaying: boolean;
  /** Listen to All: whose are left to hear, and which of them is on. */
  readonly all: { readonly owners: readonly StudentId[]; readonly at: number } | null;
  /** Why it can't be played. '' for nothing. */
  readonly failed: string;
}

const keyOf = ({ assessmentId, owner }: Reel): string => `${assessmentId}|${owner}`;

function makeBell() {
  const all = new Set<() => void>();
  const listen = (heard: () => void) => {
    all.add(heard);
    return () => void all.delete(heard);
  };
  return { listen, ring: () => all.forEach(heard => heard()) };
}

/** What is on, and where each recording was left. */
function makeStore() {
  const [changes, times] = [makeBell(), makeBell()];
  const places = new Map<string, number>();
  let now: DeckNow = { reel: null, isPlaying: false, all: null, failed: '' };
  return {
    listen: changes.listen,
    now: () => now,
    set: (next: Partial<DeckNow>) => {
      now = { ...now, ...next };
      changes.ring();
    },
    times: times.listen,
    timeOf: (reel: Reel) => places.get(keyOf(reel)) ?? 0,
    put: (reel: Reel, at: number) => {
      places.set(keyOf(reel), at);
      times.ring();
    },
  };
}

/** What the page hears of a recording as it plays. */
const heardOn = (
  { now, set, put }: ReturnType<typeof makeStore>,
  reel: Reel,
  readPlaying: () => boolean,
  onEnd: () => void,
) => ({
  onTime: (at: number) => {
    put(reel, at);
    const isPlaying = readPlaying();
    if (isPlaying !== now().isPlaying) set({ isPlaying });
  },
  onEnd: () => {
    put(reel, 0);
    set({ isPlaying: false });
    onEnd();
  },
  onFail: (failed: string) => set({ failed, isPlaying: false }),
});

/** The one player there is. `onEnd` hears when a recording has played to its end. */
function makeTurntable(classId: ClassId, onEnd: () => void) {
  const store = makeStore();
  const { now, set, put, timeOf } = store;
  let player: RecordingPlayer | null = null;
  const isOn = (reel: Reel) => {
    const { reel: on } = now();
    return player !== null && on !== null && keyOf(on) === keyOf(reel);
  };
  const letGo = () => {
    player?.close();
    player = null;
  };
  /** Lets go of the one on, and puts this one there. */
  const take = (reel: Reel) => {
    if (isOn(reel)) return;
    letGo();
    const cell = { classId, studentId: reel.owner, assessmentId: reel.assessmentId };
    player = openPlayer(
      cell,
      false,
      heardOn(store, reel, () => player?.isPlaying() ?? false, onEnd),
    );
    player?.listen(readListeningWays());
    if (timeOf(reel)) player?.seek(timeOf(reel));
    set({ reel });
  };
  return {
    ...store,
    isOn,
    letGo,
    play: (reel: Reel) => {
      take(reel);
      set({ isPlaying: true, failed: '' });
      player?.play();
    },
    pause: () => {
      player?.pause();
      set({ isPlaying: false });
    },
    seek: (reel: Reel, at: number, length: number) => {
      const to = Math.max(0, Math.min(length, at));
      if (isOn(reel)) player?.seek(to);
      put(reel, to);
    },
    /** After the speed was changed. */
    listenAgain: () => player?.listen(readListeningWays()),
  };
}

/** What plays the page's recordings, one at a time. Each keeps its place until the page is left. */
export function makeDeck(classId: ClassId) {
  const table = makeTurntable(classId, () => table.now().all && step());
  const { now, set, isOn, letGo, play, pause } = table;

  /** This one of Listen to All, from its start. */
  function hear(assessmentId: AssessmentId, owners: readonly StudentId[], at: number): void {
    const owner = owners[at];
    if (!owner) return closeAll();
    set({ all: { owners, at } });
    letGo();
    table.seek({ assessmentId, owner }, 0, 0);
    play({ assessmentId, owner });
  }

  /** To the next. After the last it is over. */
  function step(): void {
    const { all, reel } = now();
    if (all && reel) hear(reel.assessmentId, all.owners, all.at + 1);
  }

  function closeAll(): void {
    pause();
    set({ all: null });
  }

  return {
    ...table,
    step,
    closeAll,
    /** A press on Play leaves Listen to All, unless it is the one that is on. */
    toggle: (reel: Reel) => {
      if (isOn(reel) && now().isPlaying) return pause();
      if (!isOn(reel)) set({ all: null });
      play(reel);
    },
    listenToAll: (assessmentId: AssessmentId, owners: readonly StudentId[]) => hear(assessmentId, owners, 0),
    close: () => {
      letGo();
      set({ reel: null, isPlaying: false, all: null });
    },
  };
}

export type Deck = ReturnType<typeof makeDeck>;
