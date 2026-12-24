// Roll Call: the whole class for one assessment, and where each student's work stands.
import { kept } from '../../../data-api/changes.ts';
import { readClassChoice } from '../../../data-api/dashboardChoices.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Taking } from '../../../data-api/inbox.ts';
import type { RollAssessment, RollStudent } from '../../../data-api/rollCall.ts';
import { readRollAssessments, readRollCall } from '../../../data-api/rollCall.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { GradeAsk } from './inbox.ts';
import { LABELS } from './labels.ts';

/** The mark beside a name. `plain`: in, and neither to grade nor returned. */
export type RollMark = 'toGrade' | 'returned' | 'notIn' | 'plain';

export interface RollName {
  readonly id: StudentId;
  readonly name: string;
  readonly mark: RollMark;
  /** "Ana Ruiz: Assessed, returned, On Paper, with Ben Lee" */
  readonly spoken: string;
}

interface RollCounts {
  readonly toGrade: number;
  readonly returned: number;
  readonly notIn: number;
}

export interface RollShown {
  readonly assessments: readonly RollAssessment[];
  /** Null when nothing takes work. */
  readonly now: RollAssessment | null;
  /** The next newer and the next older, null at each end. */
  readonly newer: AssessmentId | null;
  readonly older: AssessmentId | null;
  readonly names: readonly RollName[];
  readonly counts: RollCounts;
}

const MARKS: Readonly<Record<RollStudent['stands'], RollMark>> = {
  toGrade: 'toGrade',
  returned: 'returned',
  missing: 'notIn',
  notIn: 'notIn',
  begun: 'plain',
  excused: 'plain',
};
const WORDS: Readonly<Record<RollStudent['stands'], string>> = {
  toGrade: 'To Grade',
  returned: 'Assessed',
  missing: 'Missing',
  notIn: 'Not In Yet',
  begun: 'Assessed',
  excused: 'Excused',
};

export function rollName(student: RollStudent, nameOf: (id: StudentId) => string): RollName {
  const { id, stands, isIn, isOnPaper, isLate, mates } = student;
  const said = [
    WORDS[stands] + (stands === 'returned' && isIn ? ', returned' : ''),
    isOnPaper && 'On Paper',
    isLate && 'Late',
    mates.length > 0 && `with ${mates.map(nameOf).join(' and ')}`,
  ];
  return { id, name: nameOf(id), mark: MARKS[stands], spoken: `${nameOf(id)}: ${said.filter(Boolean).join(', ')}` };
}

/** The one the teacher picked last in this class, else the newest with work to grade, else the newest. */
export const pickedFrom = (assessments: readonly RollAssessment[], picked: string): RollAssessment | null =>
  assessments.find(({ id }) => id === picked) ??
  assessments.find(({ toGrade }) => toGrade > 0) ??
  assessments[0] ??
  null;

export const readRollShown = kept((classId: ClassId): RollShown => {
  const assessments = readRollAssessments(classId);
  const now = pickedFrom(assessments, readClassChoice('inbox-rollpiece', classId));
  const at = now ? assessments.indexOf(now) : -1;
  const known = new Map(readStudents(classId, 'lastName').map(({ id, name }) => [id, name]));
  const names = now ? readRollCall(classId, now.id).map(each => rollName(each, id => known.get(id) ?? '')) : [];
  const count = (mark: RollMark) => names.filter(each => each.mark === mark).length;
  return {
    assessments,
    now,
    newer: assessments[at - 1]?.id ?? null,
    older: at < 0 ? null : (assessments[at + 1]?.id ?? null),
    names,
    counts: { toGrade: count('toGrade'), returned: count('returned'), notIn: count('notIn') },
  };
});

export interface RollCover {
  readonly title: string;
  readonly hint: string;
}

/** What files held over Roll Call are told: the assessment they would go to, or that nothing takes work. Null when only the
 * one shown takes none: there are no words for that yet, and it is refused by the pointer alone. */
export function coverFor(
  now: Pick<RollAssessment, 'id' | 'title'> | null,
  taking: readonly Pick<Taking, 'assessmentId'>[],
): RollCover | null {
  if (now && taking.some(({ assessmentId }) => assessmentId === now.id))
    return { title: `Drop to Add to ${now.title}`, hint: LABELS.filesHint };
  return taking.length ? null : { title: LABELS.nowhere, hint: '' };
}

/** Where a press on a name starts grading: through everyone whose work is in or graded, or for adding a scan, everyone
 * whose isn't. An excused student opens alone. */
export function gradeFrom(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): GradeAsk {
  const roll = readRollCall(classId, assessmentId);
  const isOut = (stands: RollStudent['stands']) => MARKS[stands] === 'notIn';
  const own = roll.find(({ id }) => id === studentId)?.stands ?? 'excused';
  const order = roll.filter(({ stands }) => stands !== 'excused' && isOut(stands) === isOut(own)).map(({ id }) => id);
  return { assessmentId, studentId, studentIds: own === 'excused' ? [studentId] : order, run: null };
}

/** Names across: four, or as many as are 132 px. */
export const rollColumns = (across: number): number => Math.max(2, Math.min(4, Math.floor((across + 10) / 142)));

/** Which name an arrow, Home or End goes to. The names run down the columns. */
export function rollStep(key: string, at: number, count: number, columns: number): number | null {
  const rows = Math.max(1, Math.ceil(count / columns));
  const by: Readonly<Record<string, number>> = {
    ArrowDown: at + 1,
    ArrowUp: at - 1,
    ArrowRight: at + rows,
    ArrowLeft: at - rows,
    Home: 0,
    End: count - 1,
  };
  const to = by[key];
  return to === undefined || to < 0 || to >= count ? null : to;
}
