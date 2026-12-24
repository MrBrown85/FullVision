// One assessment's roll call: whose work is in, by shared/grader.ts's rules, and marking work handed in on paper.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toStudentId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { getAssignmentStatus } from '../shared/data-scoring.ts';
import { getGroupSubmissions, getStudentWorkGroup, markStudentWorkOnPaper } from '../shared/data-student-work.ts';
import { GraderWork } from '../shared/grader.ts';
import { everyone, readStudents } from './students.ts';

export interface RollAssessment {
  readonly id: AssessmentId;
  readonly title: string;
  readonly toGrade: number;
}

/** Every assessment that takes work or has some in, the newest first. */
export const readRollAssessments = kept((classId: ClassId): readonly RollAssessment[] => {
  const ids = everyone(classId).map(({ id }) => id);
  const { pieces } = GraderWork.classWorkCounts(classId, ids);
  const toGrade = new Map(pieces.map(({ aid, tograde }) => [aid, tograde]));
  return listOf(getAssessments(classId))
    .filter(piece => GraderWork.workShown(classId, piece))
    .map(piece => {
      const { id, title, date, dueDate } = fieldsOf(piece);
      return {
        day: textOf(date) || textOf(dueDate),
        row: {
          id: toAssessmentId(id),
          title: textOf(title) || 'Untitled',
          toGrade: toGrade.get(textOf(id)) ?? 0,
        },
      };
    })
    .sort((a, b) => b.day.localeCompare(a.day) || (a.row.title < b.row.title ? -1 : 1))
    .map(({ row }) => row);
});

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

function standsFor(state: unknown, status: unknown, isIn: boolean): RollStudent['stands'] {
  if (status === 'EXC') return 'excused';
  if (state === 'returned') return 'returned';
  if (!isIn && state !== 'toreturn') return status === 'NS' ? 'missing' : 'notIn';
  return state === 'tograde' ? 'toGrade' : 'begun';
}

/** By last name. */
export const readRollCall = kept((classId: ClassId, assessmentId: AssessmentId): readonly RollStudent[] => {
  const students = readStudents(classId, 'lastName');
  const all = students.map(({ id }) => id);
  const isInFor = new Set(listOf(GraderWork.workInIds(classId, assessmentId, all)).map(textOf));
  return students.map(({ id }) => {
    const isIn = isInFor.has(id);
    const sent = isIn ? listOf(getGroupSubmissions(classId, id, assessmentId)).map(fieldsOf) : [];
    const own = sent.find(each => each['enrollment_id'] === id);
    const work = own ?? sent[0] ?? {};
    const group = isIn && !own ? fieldsOf(getStudentWorkGroup(classId, id, assessmentId)) : {};
    return {
      id,
      stands: standsFor(
        GraderWork.workStateOf(classId, assessmentId, id),
        getAssignmentStatus(classId, id, assessmentId),
        isIn,
      ),
      isIn,
      isOnPaper: Boolean(work['on_paper']),
      isLate: Boolean(work['is_late']),
      mates: listOf(group['members'])
        .map(toStudentId)
        .filter(mate => mate !== id && all.includes(mate)),
    };
  });
});

/** Marks their work handed in on paper. One that can't be saved shows on the sync dot. */
export async function markOnPaper(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): Promise<void> {
  if (!may(classId, 'edit')) return;
  await markStudentWorkOnPaper(classId, assessmentId, [studentId]).catch(() => null);
  noteChoice();
}
