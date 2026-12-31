// An open card's grading: a block for each student, pair or group it is for, and what each says.
import type { Scoring } from '../../../data-api/assessments.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import type { Block } from '../../../data-api/blocks.ts';
import { readBlocks } from '../../../data-api/blocks.ts';
import { kept } from '../../../data-api/changes.ts';
import type { ScoreBox } from '../../../data-api/grading.ts';
import { readGiven, readScoreBox } from '../../../data-api/grading.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { MarkingLevel } from '../../../data-api/marking.ts';
import { readBoxes, readMarking } from '../../../data-api/marking.ts';
import type { Cell, Status } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import { isReturning } from '../../../data-api/returnSoon.ts';
import type { ReturnState } from '../../../data-api/returns.ts';
import { readReturnState, readToReturn } from '../../../data-api/returns.ts';
import { readStudents } from '../../../data-api/students.ts';
import { holdsGrades, readCellWaiting, takesWork } from '../../../data-api/waiting.ts';
import { LABELS } from './labels.ts';
import type { Row } from './lines.ts';
import { extraRowsOf, rowsOf } from './lines.ts';

/** Who the card is graded for, in order. */
export interface CardGrading {
  readonly scoring: Scoring;
  readonly blocks: readonly Block[];
  /** The levels Set Everyone To and Fill Row offer. None on points, Complete/Incomplete and a reading benchmark. */
  readonly levels: readonly Pick<MarkingLevel, 'key' | 'name' | 'level'>[];
}

interface Member {
  readonly studentId: StudentId;
  readonly name: string;
  readonly status: Status | null;
  readonly isSeparate: boolean;
}

/** wait: on its way, and can still be undone. */
type BlockReturn = 'none' | 'return' | 'wait';

export interface BlockShown {
  /** "Hannah Lee", or "Group 1". */
  readonly name: string;
  /** "Hannah", or "Group 1": who its Overall Comment and its messages name. */
  readonly called: string;
  /** Null on a group, whose members each have their own. */
  readonly status: Status | null;
  readonly isGroup: boolean;
  readonly isLocked: boolean;
  readonly members: readonly Member[];
  /** "Graded Separately From Group 1". '' for anyone else. */
  readonly separateFrom: string;
  /** "Draft" while a grade waits, "Returned Nov 3" once given. '' for neither, and in a class that returns by itself. */
  readonly mark: string;
  readonly isDraft: boolean;
  /** "Excused · Extending (4.0)": what they had, while Missing or Excused stands over it. '' for nothing given. */
  readonly under: string;
  readonly comment: string;
  /** See the Work, or the + that attaches some. Null on a group, and on work students send nothing for. */
  readonly work: 'see' | 'attach' | null;
  /** The block's own Return. Null in a class that holds no grades. */
  readonly returns: BlockReturn | null;
  /** On points. */
  readonly score: ScoreBox | null;
  /** On Complete/Incomplete work. */
  readonly complete: boolean | null;
  /** On work marked with levels. */
  readonly rows: readonly Row[];
  /** Competencies on the work that its rubric doesn't score. */
  readonly extra: readonly Row[];
}

/** `students`: those Show leaves, or null for all. A group shows while any of its members would. */
export const readCardGrading = kept(
  (classId: ClassId, assessmentId: AssessmentId, students: readonly StudentId[]): CardGrading | null => {
    const scoring = readAssessment(classId, assessmentId)?.scoring;
    if (!scoring) return null;
    const isIn = ({ graded, members }: Block) =>
      graded.some(id => students.includes(id)) || members.some(({ studentId }) => students.includes(studentId));
    const levels = readMarking(classId, assessmentId)?.levels ?? [];
    return {
      scoring,
      blocks: readBlocks(classId, assessmentId).filter(isIn),
      levels: levels.map(({ key, name, level }) => ({ key, name, level })),
    };
  },
);

const markOf = (state: ReturnState | null): string => {
  if (state?.stands === 'draft') return LABELS.draft;
  return state?.stands === 'returned' ? [LABELS.returned, state.day].filter(Boolean).join(' ') : '';
};

function underOf({ classId, studentId, assessmentId }: Cell, status: Status | null): string {
  if (status !== 'missing' && status !== 'excused') return '';
  const given = readGiven(classId, studentId, assessmentId);
  return given ? `${LABELS[status]} · ${given.words}` : '';
}

function returnsOf(classId: ClassId, assessmentId: AssessmentId, { studentId, graded }: Block): BlockReturn {
  if (isReturning(classId, assessmentId, studentId)) return 'wait';
  return readToReturn(classId, assessmentId, graded) ? 'return' : 'none';
}

/** The block `studentId` names (`Block.studentId`), as it stands. Null once it is gone. */
export const readBlock = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentId: StudentId, byCompetency: string): BlockShown | null => {
    const block = readBlocks(classId, assessmentId).find(each => each.studentId === studentId);
    const scoring = readAssessment(classId, assessmentId)?.scoring;
    const students = readStudents(classId, 'lastName');
    const student = students.find(({ id }) => id === studentId);
    if (!block || !student || !scoring) return null;
    const cell = { classId, studentId, assessmentId };
    const mark = readMark(cell);
    const isGroup = block.group !== '';
    const holds = holdsGrades(classId) && scoring !== 'dibels';
    const state = holds ? readReturnState(classId, studentId, assessmentId) : null;
    const isSent = readCellWaiting(classId, studentId, assessmentId).cameIn !== null;
    return {
      name: isGroup ? block.group : student.name,
      called: isGroup ? block.group : student.shortName,
      status: isGroup ? null : mark.status,
      isGroup,
      isLocked: mark.locked,
      members: block.members.map(member => ({
        ...member,
        name: students.find(({ id }) => id === member.studentId)?.name ?? '',
        status: readMark({ ...cell, studentId: member.studentId }).status,
      })),
      separateFrom: block.separateFrom && `Graded Separately From ${block.separateFrom}`,
      mark: markOf(state),
      isDraft: state?.stands === 'draft',
      under: isGroup ? '' : underOf(cell, mark.status),
      comment: readBoxes(classId, studentId, assessmentId).comment,
      work: isGroup || !takesWork(classId, assessmentId) ? null : isSent ? 'see' : 'attach',
      returns: holds ? returnsOf(classId, assessmentId, block) : null,
      score: scoring === 'points' ? readScoreBox(classId, studentId, assessmentId) : null,
      complete: mark.complete,
      rows: scoring === 'levels' ? rowsOf(classId, assessmentId, block, byCompetency !== '') : [],
      extra: scoring === 'levels' && !byCompetency ? extraRowsOf(classId, assessmentId, block) : [],
    };
  },
);
