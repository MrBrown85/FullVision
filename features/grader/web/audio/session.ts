import type { Cell } from '../../../../data-api/marks.ts';
import type { Recording } from '../../../../data-api/recordings.ts';
import { keepSeenParts, readSeenParts, readStopped } from '../../../../data-api/recordings.ts';
import { readOpened } from '../../model/earlier.ts';
import { isWorthKeeping } from '../../model/listening.ts';
import { partAdded, recordingCard } from '../../model/recording.ts';
import { makeComments } from './comments.ts';
import { makePlayback } from './playback.ts';
import { makeStore } from './store.ts';

/** One recording, open: its player, where it is, and its comments. The parts of the page that show it listen to it
    (useListening.ts): time moves at every frame, and only what shows it is drawn again. */
export function makeSession(cell: Cell, recording: Recording, isFirst: boolean) {
  const { owner, parts, first } = recording;
  const card = recordingCard(recording, isFirst);
  const opened = { cell, recording, isFirst, card };
  const { moments, earlier, isMoved, savesNow } = readOpened(cell, recording, isFirst);
  const [stopped, seen] = [readStopped(cell, owner, isFirst), readSeenParts(cell, owner)];
  const store = makeStore({
    isPlaying: false,
    resumed: isWorthKeeping(stopped, card?.length ?? 0) ? stopped : null,
    loop: null,
    failed: '',
    moments,
    earlier,
    added: first || isFirst ? null : partAdded(parts, seen),
  });
  const playback = makePlayback(opened, store);
  const comments = makeComments(opened, store, playback.time, isMoved);
  return {
    ...opened,
    ...playback,
    comments,
    changes: store.listen,
    now: store.now,
    /** Answers with what lets the sound go, and saves what is left to. */
    open: () => {
      const close = playback.open();
      if (savesNow) comments.saveSoon();
      if (!seen && !isFirst)
        keepSeenParts(
          cell,
          owner,
          parts.map(({ id }) => id),
        );
      return () => {
        comments.save();
        close();
      };
    },
  };
}

export type Session = ReturnType<typeof makeSession>;
