// The Overview in one answer: the Mac asks over a wall, so it asks once for all of it.
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { PieceFeedback } from '../../../data-api/pieceFeedback.ts';
import { readPieceFeedback } from '../../../data-api/pieceFeedback.ts';
import type { HandedInWork } from '../../../data-api/studentHandIns.ts';
import { readHandedIn } from '../../../data-api/studentHandIns.ts';
import type { Overview } from '../model/overview.ts';
import { readOverview } from '../model/overview.ts';
import type { PieceFilter } from '../model/pieces.ts';
import type { OpenPiece } from '../model/yourWork.ts';
import { readYourWork } from '../model/yourWork.ts';

export interface InsidePiece {
  readonly feedback: PieceFeedback;
  /** Null with nothing in. */
  readonly handedIn: HandedInWork | null;
}

interface OverviewPiece extends InsidePiece {
  readonly piece: OpenPiece;
}

interface OverviewTab {
  readonly overview: Overview;
  readonly work: readonly OverviewPiece[];
}

export const insideOf = (classId: ClassId, studentId: StudentId, id: AssessmentId): InsidePiece => ({
  feedback: readPieceFeedback(classId, studentId, id),
  handedIn: readHandedIn(classId, studentId, id),
});

/** `competency`: only the work it was scored on. '' for all. `isWhole`: the class is known to be whole. */
export function readOverviewTab(
  classId: ClassId,
  studentId: StudentId,
  filter: PieceFilter,
  competency: string,
  isWhole: boolean,
): OverviewTab {
  return {
    overview: readOverview(classId, studentId, isWhole ? 'whole' : ''),
    work: readYourWork(classId, studentId, filter, competency).map(piece => {
      const { feedback, handedIn } = insideOf(classId, studentId, piece.id);
      // Missing work has none to show, though some may have been in before.
      return { piece, feedback, handedIn: piece.status === 'missing' ? null : handedIn };
    }),
  };
}
