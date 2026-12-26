// The end of a run through the Inbox: what of it waits to be returned, over the whole class, and returning it.
import { readAssessment } from '../../../data-api/assessments.ts';
import { readRunToReturn, returnRun, returnWords } from '../../../data-api/returns.ts';
import { LABELS } from './labels.ts';
import type { GraderPlace } from './queue.ts';
import type { GraderQuestion } from './returning.ts';

const DOOR = { readAssessment, readRunToReturn, returnRun, returnWords };
type Reads = Omit<typeof DOOR, 'returnRun'>;

interface PieceWaiting {
  readonly title: string;
  readonly count: string;
}

export interface CaughtUp {
  /** Each piece of the run with grades waiting: "Lab Report", "3 graded". */
  readonly pieces: readonly PieceWaiting[];
  /** "Return 4 Graded". Null with nothing waiting. */
  readonly returns: string | null;
  /** Asked before it. */
  readonly question: GraderQuestion | null;
}

const idsIn = ({ run }: GraderPlace) => [...new Set((run?.pieces ?? []).map(({ assessmentId }) => assessmentId))];

export function caughtUp(place: GraderPlace, door: Reads = DOOR): CaughtUp {
  const { classId } = place;
  const { pieces, count, who, leftOut } = door.readRunToReturn(classId, idsIn(place));
  if (!count) return { pieces: [], returns: null, question: null };
  const { label, question } = door.returnWords(count);
  const message = [who, leftOut].filter(Boolean).join(' ');
  return {
    pieces: pieces.map(piece => ({
      title: door.readAssessment(classId, piece.assessmentId)?.title || LABELS.untitled,
      count: `${piece.count} graded`,
    })),
    returns: label,
    question: { title: question, message, yes: label, isDanger: false },
  };
}

/** Yes to it. */
export const runReturned = (place: GraderPlace, door: Pick<typeof DOOR, 'returnRun'> = DOOR): void =>
  door.returnRun(place.classId, idsIn(place));
