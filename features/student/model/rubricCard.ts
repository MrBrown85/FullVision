// How a piece was scored, beside its card on the Work tab: its rubric, with the student's levels and the comments, or its
// score. The teacher's own view, so a grade that isn't returned is there and says so.
import { readAssessment } from '../../../data-api/assessments.ts';
import { kept } from '../../../data-api/changes.ts';
import type { AssessmentId, CheckId, ClassId, RowId, StudentId } from '../../../data-api/ids.ts';
import type { Marking, MarkingLevel } from '../../../data-api/marking.ts';
import { readMarked, readMarking } from '../../../data-api/marking.ts';
import { readMark } from '../../../data-api/marks.ts';
import { isWaiting, readGivenOn } from '../../../data-api/studentHandIns.ts';
import { readPieces } from '../../../data-api/studentPieces.ts';
import { LABELS } from './labels.ts';
import { shortDay } from './words.ts';

interface CardCheck {
  readonly id: CheckId;
  readonly words: string;
  readonly isTicked: boolean;
}

interface RubricCardCell {
  readonly key: number;
  readonly words: string;
  /** The student is here. */
  readonly isOn: boolean;
  readonly checks: readonly CardCheck[];
}

interface RubricCardRow {
  readonly id: RowId;
  readonly name: string;
  /** What each level says, in the order of `levels`. */
  readonly cells: readonly RubricCardCell[];
  readonly comment: string;
  readonly beyond: string;
}

export interface RubricCard {
  readonly title: string;
  /** "Oct 4 · Late". */
  readonly about: string;
  /** "To Grade", "3+", "65/80". '' for none. */
  readonly mark: string;
  /** What the mark is of: "Overall", or "Score" for points. */
  readonly markOf: string;
  readonly isToGrade: boolean;
  readonly level: number;
  /** Under points: the percent. */
  readonly percent: string;
  readonly isDraft: boolean;
  /** "Not graded yet.", and nothing more. '' when it is graded. */
  readonly notGraded: string;
  readonly isSinglePoint: boolean;
  /** None for work scored some other way. */
  readonly levels: readonly MarkingLevel[];
  readonly rubric: string;
  readonly rows: readonly RubricCardRow[];
  readonly feedback: string;
}

const MARK_OF = {
  levels: LABELS.overall,
  points: LABELS.score,
  complete: LABELS.mark,
  dibels: LABELS.overall,
} as const;

function rowsOf(classId: ClassId, studentId: StudentId, id: AssessmentId, marking: Marking): readonly RubricCardRow[] {
  const { keys, ticked, comments } = readMarked(classId, studentId, id);
  return marking.rows.map(({ id: rowId, name, levels }) => {
    const said = comments[rowId];
    return {
      id: rowId,
      name,
      cells: levels.map(({ key, words, checks }) => ({
        key,
        words,
        isOn: keys[rowId] === key,
        checks: checks.map(check => ({ ...check, isTicked: ticked.includes(check.id) })),
      })),
      comment: [said?.comment, said?.own].filter(Boolean).join(' '),
      beyond: said?.wentBeyond ?? '',
    };
  });
}

export const readRubricCard = kept((classId: ClassId, studentId: StudentId, id: AssessmentId): RubricCard | null => {
  const handIn = readGivenOn(classId, studentId, id);
  const piece = readPieces(classId, studentId).find(each => each.id === id);
  if (!handIn || !piece) return null;
  const isGraded = handIn.state !== 'toGrade' && handIn.mark !== '';
  const isToGrade = isWaiting(classId, studentId, id);
  const marking = isGraded && piece.isScored ? readMarking(classId, id) : null;
  return {
    title: handIn.title,
    about: [shortDay(handIn.day), piece.status === 'late' && LABELS.late].filter(Boolean).join(' · '),
    mark: isToGrade ? LABELS.toGrade : handIn.mark,
    markOf: MARK_OF[readAssessment(classId, id)?.scoring ?? 'levels'],
    isToGrade,
    level: handIn.level,
    percent: isGraded && piece.points ? piece.score : '',
    isDraft: handIn.isDraft,
    notGraded: isGraded ? '' : LABELS.notGradedYet,
    isSinglePoint: marking?.kind === 'singlePoint',
    levels: marking?.levels ?? [],
    rubric: marking?.name ?? '',
    rows: marking ? rowsOf(classId, studentId, id, marking) : [],
    feedback: isGraded ? readMark({ classId, studentId, assessmentId: id }).comment : '',
  };
});
