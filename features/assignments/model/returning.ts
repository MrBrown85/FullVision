// Returning from the Assignments page, in a class that holds grades: a card's Return N Graded, a block's own Return, and
// the row under each card while one student is picked.
import type { Block } from '../../../data-api/blocks.ts';
import { readGivenTo } from '../../../data-api/blocks.ts';
import { kept } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { RETURN_WAITS, returnNow, returnSoon } from '../../../data-api/returnSoon.ts';
import {
  readReturned,
  readReturnState,
  readToReturn,
  returnGrade,
  returnGrades,
  returnWords,
  takeBackGrades,
} from '../../../data-api/returns.ts';
import { readStudents } from '../../../data-api/students.ts';
import { holdsGrades } from '../../../data-api/waiting.ts';
import { LABELS } from './labels.ts';
import type { Told } from './told.ts';
import { done } from './told.ts';

interface CardReturnQuestion {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
  readonly isDanger: boolean;
}

/** A card's Return N Graded, with the whole class on the page. */
export interface CardReturn {
  readonly label: string;
  /** Names the students. */
  readonly tip: string;
  readonly question: CardReturnQuestion;
}

const askFor = (classId: ClassId, assessmentId: AssessmentId, students: readonly StudentId[]): CardReturn | null => {
  const waiting = holdsGrades(classId) ? readToReturn(classId, assessmentId, students) : null;
  if (!waiting) return null;
  const { label, question } = returnWords(waiting.students.length);
  const message = [waiting.who, waiting.leftOut].filter(Boolean).join(' ');
  return { label, tip: waiting.who, question: { title: question, message, yes: label, isDanger: false } };
};

/** Null while nothing waits. */
export const readCardReturn = kept((classId: ClassId, assessmentId: AssessmentId): CardReturn | null =>
  askFor(classId, assessmentId, readGivenTo(classId, assessmentId)),
);

/** Yes to its question. What waits is counted again, so only that goes. A block's Return still waiting goes too. */
export function cardReturned(classId: ClassId, assessmentId: AssessmentId): void {
  returnNow();
  returnGrades(classId, assessmentId, readGivenTo(classId, assessmentId));
}

/** A block's own Return. It asks nothing, and can be undone until it goes. */
export const blockReturned = (
  classId: ClassId,
  assessmentId: AssessmentId,
  { studentId, graded }: Block,
  called: string,
): Told | null => {
  const told = done(`Returning to ${called}`, returnSoon(classId, assessmentId, studentId, graded), RETURN_WAITS);
  return told && { ...told, isReturn: true };
};

/** Asked before the Return of one quiz grade with an answer still to assess, here and on the phone. */
export const askUnassessed = (called: string): CardReturnQuestion => ({
  title: 'Return This Grade Now?',
  message: `${called} has an answer still to assess.`,
  yes: LABELS.returnOne,
  isDanger: false,
});

/** Under each card while one student is picked. */
export interface OneReturn {
  readonly mark: string;
  /** "Saved. Not returned yet." or "Returned Nov 3". */
  readonly words: string;
  /** "Maya still sees the grade you returned Nov 3." '' for nothing. */
  readonly stillSees: string;
  readonly canReturn: boolean;
  /** Asked first where an answer is still to assess, or someone else's draft goes with it. */
  readonly question: CardReturnQuestion | null;
}

export const readOneReturn = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): OneReturn | null => {
    const state = holdsGrades(classId) ? readReturnState(classId, studentId, assessmentId) : null;
    if (state?.stands !== 'draft' && state?.stands !== 'returned') return null;
    const isDraft = state.stands === 'draft';
    const name = readStudents(classId, 'lastName').find(({ id }) => id === studentId)?.shortName ?? '';
    const onDay = (words: string) => [words, state.day].filter(Boolean).join(' ');
    const isShared = isDraft && (readToReturn(classId, assessmentId, [studentId])?.students.length ?? 0) > 1;
    const askShared = () => (isShared ? (askFor(classId, assessmentId, [studentId])?.question ?? null) : null);
    return {
      mark: isDraft ? LABELS.draft : '',
      words: isDraft ? LABELS.notReturned : onDay(LABELS.returned),
      stillSees: isDraft && state.isGiven ? `${onDay(`${name} still sees the grade you returned`)}.` : '',
      canReturn: isDraft,
      question: isDraft && state.isUnassessed ? askUnassessed(name) : askShared(),
    };
  },
);

/** At once, with an answer still to assess too: the teacher has been asked. A block's Return still waiting goes too. */
export function oneReturned(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): void {
  returnNow();
  returnGrade({ classId, assessmentId, studentId });
}

/** Take Back Returned Work…, from a card's menu. Null when nobody has a grade to take back. */
export function askTakeBack(classId: ClassId, assessmentId: AssessmentId): CardReturnQuestion | null {
  const { names } = readReturned(classId, assessmentId, readGivenTo(classId, assessmentId));
  if (!names.length) return null;
  const count = names.length;
  return {
    title: `Take Back ${count} ${count === 1 ? 'Grade' : 'Grades'}?`,
    message: `${names.join(', ')}. They won’t see these grades or feedback until you return them again.`,
    yes: `Take Back ${count}`,
    isDanger: true,
  };
}

export function takenBack(classId: ClassId, assessmentId: AssessmentId): void {
  const { students } = readReturned(classId, assessmentId, readGivenTo(classId, assessmentId));
  takeBackGrades(classId, assessmentId, students);
}
