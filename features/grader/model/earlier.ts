// The comments on a recording as it is opened: where those made on the first sending go, once it is sent again.
import type { MomentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { Moment, Recording } from '../../../data-api/recordings.ts';
import { keepEarlier, readEarlier, readMoments } from '../../../data-api/recordings.ts';
import { whereNow } from './moments.ts';

const DOOR = { keepEarlier, readEarlier, readMoments };

export interface OpenedMoments {
  readonly moments: readonly Moment[];
  /** Made on the first sending. */
  readonly earlier: readonly MomentId[];
  /** They have just gone to where they fall now. */
  readonly isMoved: boolean;
  /** They are to be saved there at once, and not with the teacher's first change (data-api/recordings.ts, keepEarlier). */
  readonly savesNow: boolean;
}

/** The comments as the page opens them: the first sending's go to where they fall in the one sent again, once. */
export function readOpened(
  cell: Cell,
  { owner, first, parts }: Recording,
  isFirst: boolean,
  door: typeof DOOR = DOOR,
): OpenedMoments {
  const kept = door.readMoments(cell.classId, owner, cell.assessmentId);
  if (!first && !isFirst) return { moments: kept, earlier: [], isMoved: false, savesNow: false };
  const { moments: original, areMoved } = door.readEarlier(cell, owner, first?.sentAt ?? '');
  const earlier = original.map(({ id }) => id);
  if (isFirst || !first) return { moments: original, earlier, isMoved: false, savesNow: false };
  if (areMoved) return { moments: kept, earlier, isMoved: false, savesNow: false };
  const savesNow = door.keepEarlier(cell, owner, first.sentAt, original);
  const moments = original.map(moment => ({ ...moment, at: whereNow(moment.at, first.parts, parts) }));
  return { moments, earlier, isMoved: moments.length > 0, savesNow };
}
