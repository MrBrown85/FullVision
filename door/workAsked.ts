// What an assessment asks students to send, and until when: the Student Work card of the form.
import type { Way } from '../data-api/assessmentFields.ts';
import type { HandInAsked, WorkKind, WorkOffer, WorkWas } from '../data-api/workAsked.ts';
import { FIRST_WORK, KINDS } from '../data-api/handInKinds.ts';
import type { Fields } from '../layer/fields.ts';
import { changedIn, storedPiece } from './assessmentFields.ts';
import { kept } from './changes.ts';
import { hasQuiz } from './grading.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { termEndOf } from './lateWork.ts';
import { layer } from './parts.ts';
import { classTakesWork } from './showLists.ts';

export { FIRST_WORK, KINDS } from '../data-api/handInKinds.ts';
export type { HandInAsked, WorkKind, WorkOffer, WorkWas } from '../data-api/workAsked.ts';

export const readWorkOffer = kept((classId: ClassId): WorkOffer => ({
  isOffered: classTakesWork(classId),
  hasRecording: true,
  hasEachKind: true,
  hasOwnGroups: true,
}));

/** The last day of the term that holds this day. '' when none does. */
export const termEnd = (classId: ClassId, day: string): string => termEndOf(classId, day);

export const readWorkAsked = kept((classId: ClassId, id: AssessmentId): HandInAsked => {
  const work = layer().work.read(classId, id);
  if (!work) return FIRST_WORK;
  const { afterDue, takes } = work;
  return {
    takes: takes.length > 0,
    kinds: takes.length ? KINDS.filter(kind => takes.includes(kind)) : FIRST_WORK.kinds,
    minutes: work.recordingMinutes,
    isEach: work.recordingPer === 'each',
    takesLate: afterDue !== 'stop',
    late: afterDue === 'stop' ? 'keep' : afterDue,
    until: work.acceptUntil ?? '',
    showsFeedback: work.showsMarkup,
    ownGroups: work.selfGroups,
    ownMost: work.selfGroupMax,
  };
});

type Asked = Pick<
  Fields<'assessment'>,
  | 'takes'
  | 'afterDue'
  | 'acceptUntil'
  | 'showsMarkup'
  | 'recordingMinutes'
  | 'recordingPer'
  | 'selfGroups'
  | 'selfGroupMax'
  | 'groupWork'
>;

function fieldsOf(asked: HandInAsked, way: Way, due: string | null, isShared: boolean): Asked {
  const kinds: readonly WorkKind[] = asked.takes ? KINDS.filter(kind => asked.kinds.includes(kind)) : [];
  const isUntil = asked.late === 'until' && asked.until !== '' && asked.until >= (due ?? '');
  const late = asked.late === 'until' && !isUntil ? 'keep' : asked.late;
  return {
    takes: kinds,
    afterDue: asked.takesLate ? late : 'stop',
    acceptUntil: asked.takesLate && late === 'until' ? asked.until : null,
    showsMarkup: asked.showsFeedback,
    recordingMinutes: asked.minutes,
    recordingPer: asked.isEach ? 'each' : 'all',
    selfGroups: asked.ownGroups,
    selfGroupMax: way === 'pair' ? null : asked.ownMost,
    groupWork: way !== 'individual' && isShared ? 'group' : 'each',
  };
}

/** Keeps the card's answers, and sends what changed. Nothing in a class that doesn't take work. */
export function saveWorkAsked(classId: ClassId, id: AssessmentId, asked: HandInAsked, way: Way, was: WorkWas): void {
  const work = layer().work.read(classId, id);
  const stored = storedPiece(classId, id);
  if (!work || !stored || !classTakesWork(classId) || hasQuiz(classId, id)) return;
  // Group work is shared: one sends for all of them. A piece kept as Each Student stays so.
  const isShared = !was.way || was.way === 'individual' || work.groupWork === 'group';
  const puts = changedIn(stored, { ...stored, ...fieldsOf(asked, way, work.due, isShared) });
  if (Object.keys(puts).length) layer().work.set(classId, id, puts);
}
