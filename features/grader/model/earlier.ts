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
  /** They have just gone to where they fall now, and are to be saved there. */
  readonly isMoved: boolean;
}

/** The comments as the page opens them: the first sending's go to where they fall in the one sent again, once. */
export function readOpened(
  cell: Cell,
  { owner, first, parts }: Recording,
  isFirst: boolean,
  door: typeof DOOR = DOOR,
): OpenedMoments {
  const kept = door.readMoments(cell.classId, owner, cell.assessmentId);
  if (!first) return { moments: kept, earlier: [], isMoved: false };
  const was = door.readEarlier(cell, owner);
  const isKnown = was?.sentAt === first.sentAt;
  const original = isKnown ? was.moments : kept;
  if (!isKnown) door.keepEarlier(cell, owner, { sentAt: first.sentAt, moments: original });
  const earlier = original.map(({ id }) => id);
  if (isFirst) return { moments: original, earlier, isMoved: false };
  const moved = isKnown ? kept : kept.map(moment => ({ ...moment, at: whereNow(moment.at, first.parts, parts) }));
  return { moments: moved, earlier, isMoved: !isKnown };
}
