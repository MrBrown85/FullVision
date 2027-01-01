// How much of each assessment waits, over the whole class: whose work is to grade, to return and not in, and since when.
// The Dashboard's number, its Inbox and Roll Call all count from here, so they agree.
import { readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import { readGradeUnits } from './groups.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { idsIn } from './overall.ts';
import { layer } from './parts.ts';
import type { Handin } from './sentWork.ts';
import { sentOf } from './sentWork.ts';
import { revisionState } from './standing.ts';
import type { WorkState } from './waiting.ts';
import { thoseAt, unitsOf } from './waiting.ts';

interface WorkCounts {
  readonly id: AssessmentId;
  readonly title: string;
  readonly isQuiz: boolean;
  /** Whoever sent theirs first comes first, a student with none of their own goes by their group's, and a tie keeps the
      class list's order. */
  readonly waiting: readonly StudentId[];
  /** A pair or group graded together counts once. */
  readonly toGrade: number;
  /** Of those, the pairs and groups, and the work sent in again. */
  readonly groups: number;
  readonly revised: number;
  readonly toReturn: number;
  /** Whose grades those are, in the class list's order. */
  readonly drafts: readonly StudentId[];
  readonly returned: number;
  readonly notIn: readonly StudentId[];
  /** When the first of what waits came. '' for none. */
  readonly oldest: string;
}

/** What a student sent themselves, the latest. */
export const ownSent = (classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): Handin | null =>
  sentOf({ classId, studentId, assessmentId, isOwn: true })[0] ?? null;

const firstOf = (times: readonly (string | null)[]): string =>
  times.reduce<string>((first, at) => (at && (!first || at < first) ? at : first), '');

function inOrderSent(classId: ClassId, assessmentId: AssessmentId, students: readonly StudentId[]) {
  const place = layer()
    .students.list(classId)
    .map(({ id }) => id);
  const placed = students.map(studentId => {
    const all = sentOf({ classId, studentId, assessmentId }).map(({ at }) => at);
    return { studentId, first: firstOf(all), at: ownSent(classId, assessmentId, studentId)?.at || firstOf(all) };
  });
  // Work with no time waits behind all the rest.
  const timeOf = ({ at }: (typeof placed)[number]): number => (at ? Date.parse(at) : Number.MAX_SAFE_INTEGER);
  placed.sort((a, b) => timeOf(a) - timeOf(b) || place.indexOf(a.studentId) - place.indexOf(b.studentId));
  return { waiting: placed.map(({ studentId }) => studentId), oldest: firstOf(placed.map(({ first }) => first)) };
}

export const countsOn = kept((classId: ClassId, assessmentId: AssessmentId): WorkCounts => {
  const at = (state: WorkState) => thoseAt(classId, assessmentId, idsIn(classId), state);
  const work = layer().work.read(classId, assessmentId);
  const toGrade = at('toGrade');
  const drafts = at('toReturn');
  const units = toGrade.length ? (readGradeUnits(classId, assessmentId) ?? []) : [];
  return {
    id: assessmentId,
    title: work?.title || 'Untitled',
    isQuiz: Boolean(work?.quiz),
    ...inOrderSent(classId, assessmentId, toGrade),
    toGrade: unitsOf(classId, assessmentId, toGrade),
    groups: units.filter(({ group, members }) => group && members.some(id => toGrade.includes(id))).length,
    revised: toGrade.filter(studentId => revisionState({ classId, studentId, assessmentId }) === 'sent').length,
    toReturn: drafts.length,
    drafts,
    returned: at('returned').length,
    notIn: at('notIn'),
  };
});

/** Of every assessment that isn't a Draft or a reading benchmark, in the class's own order. */
export const classCounts = kept((classId: ClassId): readonly WorkCounts[] =>
  readAssessments(classId)
    .filter(({ scoring }) => scoring !== 'dibels')
    .map(({ id }) => countsOn(classId, id)),
);
