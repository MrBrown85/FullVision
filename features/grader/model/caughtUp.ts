// The end of a run through the Inbox: what of it waits to be returned, over the whole class, and returning it.
import { readAssessment } from '../../../data-api/assessments.ts';
import { readRunToReturn, readToReturn, returnRun, returnWords } from '../../../data-api/returns.ts';
import { BLANKS_DOOR, countSaid, withBlanks } from './blanks.ts';
import { LABELS } from './labels.ts';
import type { GraderPlace } from './queue.ts';
import type { GraderQuestion } from './returning.ts';

const DOOR = { ...BLANKS_DOOR, readAssessment, readRunToReturn, readToReturn, returnRun, returnWords };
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

/** How many of the class have a rubric with some criteria blank among what waits. */
function blanksIn(place: GraderPlace, door: Reads): number {
  const { classId } = place;
  const everyone = door.readStudents(classId, 'lastName').map(({ id }) => id);
  const found = idsIn(place).flatMap(assessmentId => {
    const waiting = door.readToReturn(classId, assessmentId, everyone)?.students ?? [];
    return withBlanks({ classId, assessmentId }, waiting, door);
  });
  return new Set(found).size;
}

export function caughtUp(place: GraderPlace, door: Reads = DOOR): CaughtUp {
  const { classId } = place;
  const { pieces, count, who, leftOut } = door.readRunToReturn(classId, idsIn(place));
  if (!count) return { pieces: [], returns: null, question: null };
  const { label, question } = door.returnWords(count);
  const message = [who, leftOut, countSaid(blanksIn(place, door))].filter(Boolean).join(' ');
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
