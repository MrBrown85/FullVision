import type { MomentId, RowId } from '../../../../data-api/ids.ts';
import { toMomentId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import type { Moment, Recording } from '../../../../data-api/recordings.ts';
import { keepEarlier, MOST_MOMENTS, readEarlier, readMoments, saveMoments } from '../../../../data-api/recordings.ts';
import { levelMarked, momentAdded, momentGone, momentsKept, momentWritten, whereNow } from '../../model/moments.ts';
import type { Opened, Store } from './store.ts';

/** Saved this long after the last key. */
const SAVES_AFTER = 600;

const newId = () => toMomentId(crypto.randomUUID());

/** The comments as the page opens them: the first sending's go to where they fall in the one sent again, once. */
export function readOpened(cell: Cell, { owner, first, parts }: Recording, isFirst: boolean) {
  const kept = readMoments(cell.classId, owner, cell.assessmentId);
  if (!first) return { moments: kept, earlier: [], isMoved: false, savesNow: false };
  const { moments: original, areMoved } = readEarlier(cell, owner, first.sentAt);
  const earlier = original.map(({ id }) => id);
  if (isFirst) return { moments: original, earlier, isMoved: false, savesNow: false };
  if (areMoved) return { moments: kept, earlier, isMoved: false, savesNow: false };
  const savesNow = keepEarlier(cell, owner, first.sentAt, original);
  const moments = original.map(moment => ({ ...moment, at: whereNow(moment.at, first.parts, parts) }));
  return { moments, earlier, isMoved: moments.length > 0, savesNow };
}

/** Saves the comments a moment after the last change, and again with the next one when they were refused. */
function makeSaver({ cell, recording: { owner } }: Opened, now: () => readonly Moment[]) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isDue = false;
  const send = () => {
    clearTimeout(timer);
    if (!isDue) return;
    isDue = false;
    saveMoments(cell, owner, momentsKept(now()))
      .then(isTaken => {
        if (!isTaken) isDue = true;
      })
      .catch(reportError);
  };
  const soon = () => {
    isDue = true;
    clearTimeout(timer);
    timer = setTimeout(send, SAVES_AFTER);
  };
  return { send, soon };
}

/** What is done to the comments. On the first sending's they are only to read. */
export function makeComments(opened: Opened, store: Store, time: () => number, isMoved: boolean) {
  const { send, soon } = makeSaver(opened, () => store.now().moments);
  /** Moved here, and not saved here yet. */
  let isOwed = isMoved;
  const change = (does: (moments: readonly Moment[]) => readonly Moment[]) => {
    if (opened.isFirst) return;
    const now = store.now().moments;
    const next = does(now);
    // One too many would have the whole list refused: a level picked as it plays leaves no mark then.
    if (next.length > Math.max(MOST_MOMENTS, now.length)) return;
    store.set({ moments: next });
    soon();
  };
  return {
    save: send,
    saveSoon: soon,
    /** Grading has begun: those moved from the first sending are saved too. */
    graded: () => {
      if (isOwed) soon();
      isOwed = false;
    },
    /** Answers with the new one's id. */
    add: (at: number, rowId: RowId | null, text = ''): MomentId => {
      const id = newId();
      change(moments => momentAdded(moments, { id, at, rowId, text }));
      return id;
    },
    write: (id: MomentId, text: string) => change(moments => momentWritten(moments, id, text)),
    remove: (id: MomentId) => change(moments => momentGone(moments, id)),
    /** Its box is left: with no words and no criterion it goes. */
    leave: (id: MomentId) => {
      const own = store.now().moments.filter(moment => moment.id === id);
      if (own.length && !momentsKept(own).length) change(moments => momentGone(moments, id));
    },
    /** A level was picked on this criterion: marked, while it plays. */
    mark: (rowId: RowId) => {
      if (store.now().isPlaying) change(moments => levelMarked(moments, rowId, time(), newId()));
    },
  };
}
