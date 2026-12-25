// CommentWho needs a look, and the one most pressing reason, for the student list. It is worked out a student at a time, so a big
// class doesn't hold the page up.
import { kept } from '../../../data-api/changes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import { commentBank } from '../../../data-api/commentEngine.ts';
import { readClassComments, readFactsState } from '../../../data-api/commentFacts.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { CommentPlace } from '../../../data-api/commentSaved.ts';
import { marksVersion, readSavedComment } from '../../../data-api/commentSaved.ts';
import { readChecked } from './checks.ts';
import { OUT_OF_DATE } from './comments.ts';
import { deadlineOf } from './deadline.ts';
import { readDesk } from './desk.ts';
import { ratingOf } from './habits.ts';
import { isNoteSettled, TOO_ALIKE } from './notes.ts';

const NEXT_STEPS = ['nextStep', 'goWords', 'home'];
/** An IE comment's plan is its next step (docs/decisions/2026-12-24-an-ie-plan-is-the-next-step.md). */
const IE_NEXT_STEPS = ['iePlan'];

/** Each student's classmate with five or more of the same sentences, by first name. */
const readAlike = kept((classId: ClassId, report: string): Readonly<Record<string, string>> => {
  const students = readStudents(classId, 'lastName');
  const firstOf = (id: string) => students.find(student => student.id === id)?.firstName ?? '';
  const alike: Record<string, string> = {};
  const comments = [...readClassComments(classId, report)];
  for (const { a, b } of commentBank().nearIdentical(comments, { cid: classId, min: TOO_ALIKE })) {
    alike[a] ??= firstOf(b);
    alike[b] ??= firstOf(a);
  }
  return alike;
});

/** What a student's own comment gives reason for, before and after the classmates' are looked at. */
interface Reasons {
  readonly first: string;
  readonly last: string;
}

function reasonsOf(place: CommentPlace): Reasons {
  const desk = readDesk(place);
  if (!desk?.words) return { first: '', last: '' };
  const { path, facts, isApproved, words, rows } = desk;
  const isOnTime = ratingOf(desk, 'completes') >= 3 && /\bhands?\s+in\b/i.test(withoutMissing(rows, words));
  const reasons = [
    path === 'ie' && !deadlineOf(desk) && 'IE Needs a Date',
    isApproved && readChecked(place).changes.length > 0 && OUT_OF_DATE,
    isOnTime && facts.notHandedIn.count > 0 && !isNoteSettled(desk) && 'Habits and Missing Work Disagree',
  ];
  // Approving a comment is the teacher's word that it is done without one.
  const isFromBank = rows.some(({ sentence }) => sentence !== null);
  const steps = path === 'ie' ? IE_NEXT_STEPS : NEXT_STEPS;
  const hasStep = rows.some(({ step }) => steps.includes(step ?? ''));
  const isWithout = isFromBank && !isApproved && !hasStep;
  return { first: reasons.find(Boolean) || '', last: isWithout ? 'No Next Step' : '' };
}

const found = new Map<string, { readonly from: string; readonly reasons: Reasons }>();

/** Whether a student's reason is known as things stand. Working one out takes a moment. */
const sayingOf = (place: CommentPlace): string =>
  [marksVersion(), readToday(place.classId), JSON.stringify(readSavedComment(place))].join('|');
const keyOf = ({ classId, studentId, report }: CommentPlace): string => `${classId}|${studentId}|${report}`;

/** Whether `workOutLook` has more to do for a student. */
export const isLookDue = (place: CommentPlace): boolean =>
  readFactsState(place.classId) === 'here' && found.get(keyOf(place))?.from !== sayingOf(place);

export const workOutLook = (place: CommentPlace): void =>
  void found.set(keyOf(place), { from: sayingOf(place), reasons: reasonsOf(place) });

/** The missing-work sentence says "hand in" itself, and disagrees with nothing. */
const withoutMissing = (
  rows: readonly { readonly step: string | null; readonly text: string }[],
  words: string,
): string => rows.filter(({ step }) => step === 'notHandedIn').reduce((text, row) => text.replace(row.text, ''), words);

/** The reason last worked out, '' for none. */
export function lookOf(place: CommentPlace): string {
  const { first, last } = found.get(keyOf(place))?.reasons ?? { first: '', last: '' };
  if (first || readFactsState(place.classId) !== 'here') return first;
  const alike = readAlike(place.classId, String(place.report))[place.studentId];
  return alike ? `Same as ${alike}` : last;
}
