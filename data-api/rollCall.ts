// One assessment's roll call: whose work is in, and marking work handed in on paper.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { gradedWith } from './groups.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { sentOf } from './sentWork.ts';
import { markOn } from './separate.ts';
import { isIn } from './showLists.ts';
import { readStudents } from './students.ts';
import type { WorkState } from './waiting.ts';
import { takesWork, workStateOf } from './waiting.ts';
import { countsOn } from './workCounts.ts';

export interface RollAssessment {
  readonly id: AssessmentId;
  readonly title: string;
  readonly toGrade: number;
}

/** Where one student's work stands. `begun`: graded and not returned, or grading has started. */
export interface RollStudent {
  readonly id: StudentId;
  readonly stands: 'toGrade' | 'begun' | 'returned' | 'missing' | 'notIn' | 'excused';
  readonly isIn: boolean;
  readonly isOnPaper: boolean;
  readonly isLate: boolean;
  /** Their group, when the work in is one of the others'. */
  readonly mates: readonly StudentId[];
}

/** Every assessment that takes work or has some in, the newest first. */
export const readRollAssessments = kept((classId: ClassId): readonly RollAssessment[] => {
  const { things, work } = layer();
  const withWork = new Set(things.list(classId, 'handin').map(sent => sent.work));
  return work
    .list(classId)
    .filter(({ id, scoring }) => scoring !== 'reading' && (takesWork(classId, id) || withWork.has(id)))
    .map(({ id, title, assigned, due }) => ({
      day: assigned || (due ?? ''),
      row: { id, title: title || 'Untitled', toGrade: countsOn(classId, id).toGrade },
    }))
    .sort((a, b) => b.day.localeCompare(a.day) || (a.row.title < b.row.title ? -1 : 1))
    .map(({ row }) => row);
});

function standsFor(state: WorkState, status: unknown, isWorkIn: boolean): RollStudent['stands'] {
  if (status === 'excused') return 'excused';
  if (state === 'returned') return 'returned';
  if (!isWorkIn && state !== 'toReturn') return status === 'missing' ? 'missing' : 'notIn';
  return state === 'toGrade' ? 'toGrade' : 'begun';
}

function rollOf(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): RollStudent {
  const cell = { classId, studentId, assessmentId };
  const isWorkIn = isIn(classId, assessmentId, studentId);
  const sent = isWorkIn ? sentOf(cell) : [];
  const own = sent.find(({ student }) => student === studentId);
  const work = own ?? sent[0];
  const status = markOn(cell).parts['status/']?.put;
  return {
    id: studentId,
    stands: standsFor(workStateOf(classId, studentId, assessmentId), status, isWorkIn),
    isIn: isWorkIn,
    isOnPaper: work?.onPaper ?? false,
    isLate: work?.isLate ?? false,
    mates: isWorkIn && !own ? gradedWith(cell).filter(id => id !== studentId) : [],
  };
}

/** By last name. */
export const readRollCall = kept((classId: ClassId, assessmentId: AssessmentId): readonly RollStudent[] =>
  readStudents(classId, 'lastName').map(({ id }) => rollOf(classId, assessmentId, id)),
);

/** Marks their work handed in on paper. One that can't be saved shows on the sync dot. */
export function markOnPaper(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): Promise<void> {
  if (may(classId, 'edit')) layer().handins.onPaper(classId, assessmentId, [studentId]);
  return Promise.resolve();
}
