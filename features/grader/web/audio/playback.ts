import type { SoundPartId } from '../../../../data-api/ids.ts';
import type { RecordingPlayer } from '../../../../data-api/recordingPlayer.ts';
import { openPlayer } from '../../../../data-api/recordingPlayer.ts';
import type { ListeningWays } from '../../../../data-api/recordings.ts';
import {
  keepListeningWays,
  keepSeenParts,
  keepStopped,
  readListeningWays,
  readSeenParts,
} from '../../../../data-api/recordings.ts';
import type { Loop } from '../../model/listening.ts';
import { isWorthKeeping, JUMP, nextLoop, PREVIEW } from '../../model/listening.ts';
import { startOf } from '../../model/moments.ts';
import type { Opened, Store } from './store.ts';
import { makeBell } from './store.ts';

/** Where it is, kept this often as it plays. */
const KEEPS_EVERY = 2000;
/** "Resumed at 5:06" goes once it is this far from there. */
const RESUMED_FOR = 10_000;

/** Where a recording is, and where the teacher left it. The time moves at every frame. */
function makePlace({ cell, recording: { owner }, isFirst, card }: Opened, start: number) {
  const bell = makeBell();
  const length = card?.length ?? 0;
  let [at, kept] = [start, start];
  const keep = () => {
    kept = at;
    keepStopped(cell, owner, isFirst, isWorthKeeping(at, length) ? at : 0);
  };
  return {
    length,
    listen: bell.listen,
    now: () => at,
    keep,
    move: (to: number) => {
      at = to;
      bell.ring();
      if (Math.abs(at - kept) > KEEPS_EVERY) keep();
    },
  };
}

/** The player and all that moves it. Its sound is let go as the page leaves it. */
export function makePlayback(opened: Opened, store: Store) {
  const { cell, isFirst, card } = opened;
  const place = makePlace(opened, store.now().resumed ?? 0);
  const ends = makeBell();
  let player: RecordingPlayer | null = null;
  const onTime = (at: number) => {
    place.move(at);
    const { isPlaying: was, resumed } = store.now();
    const isPlaying = player?.isPlaying() ?? false;
    if (was && !isPlaying) place.keep();
    if (isPlaying !== was) store.set({ isPlaying });
    if (resumed !== null && Math.abs(at - resumed) > RESUMED_FOR) store.set({ resumed: null });
  };
  const onEnd = () => {
    place.keep();
    store.set({ isPlaying: false });
    ends.ring();
  };
  const onFail = (failed: string) => store.set({ failed, isPlaying: false });
  const play = () => {
    store.set({ failed: '', isPlaying: true });
    player?.play();
  };
  /** Somewhere the teacher asked for. */
  const go = (at: number, plays: boolean) => {
    if (store.now().resumed !== null) store.set({ resumed: null });
    player?.seek(Math.max(0, Math.min(place.length, at)));
    if (plays) play();
  };
  return {
    time: place.now,
    times: place.listen,
    ends: ends.listen,
    go,
    /** Answers with what stops it, and keeps its place. */
    open: () => {
      player = card && openPlayer(cell, isFirst, { onTime, onEnd, onFail });
      player?.listen(readListeningWays());
      if (place.now()) player?.seek(place.now());
      return () => {
        if (player) place.keep();
        player?.close();
        player = null;
      };
    },
    toggle: () => (store.now().isPlaying ? player?.pause() : play()),
    ...waysOf(opened, store, go, () => player, place.now),
  };
}

/** The buttons and keys that move it, and how it is listened to. */
function waysOf(
  { cell, card, recording: { owner } }: Opened,
  store: Store,
  go: (at: number, plays: boolean) => void,
  player: () => RecordingPlayer | null,
  now: () => number,
) {
  const playPart = (id: SoundPartId) => {
    const place = card?.parts.findIndex(part => part.id === id) ?? -1;
    if (card && place >= 0) go(startOf(card.parts, place), true);
  };
  const loopTo = (loop: Loop | null) => {
    store.set({ loop });
    const range = loop && loop.to !== null ? { from: loop.from, to: loop.to } : null;
    player()?.loop(range);
    if (range) player()?.seek(range.from);
  };
  return {
    playPart,
    /** From its banner, which goes for good. */
    playAdded: () => {
      const { added } = store.now();
      if (!added) return;
      keepSeenParts(cell, owner, [...(readSeenParts(cell, owner) ?? []), added.id]);
      store.set({ added: null });
      playPart(added.id);
    },
    jump: (way: -1 | 1) => go(now() + way * JUMP, false),
    listenAt: (ways: Partial<ListeningWays>) => {
      keepListeningWays({ ...readListeningWays(), ...ways });
      player()?.listen(readListeningWays());
    },
    nextLoop: () => loopTo(nextLoop(store.now().loop, now())),
    endLoop: () => loopTo(null),
    preview: (at: number) => {
      const length = card?.length ?? 0;
      player()?.preview(Math.max(0, at - PREVIEW.before), Math.min(length, at + PREVIEW.after));
    },
  };
}
