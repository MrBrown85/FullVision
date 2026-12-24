// Returning graded work from the Inbox: one assessment's, or every pile at once. It asks first, and says who.
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readInbox } from '../../../data-api/inbox.ts';
import { readToReturn, returnGrades, returnWords } from '../../../data-api/returns.ts';
import { readStudents } from '../../../data-api/students.ts';

const DOOR = { readInbox, readToReturn, returnGrades, returnWords, readStudents };

interface Question {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
  /** Yes loses something. */
  readonly isDanger: boolean;
}

const everyoneIn = (classId: ClassId, door: typeof DOOR) => door.readStudents(classId, 'lastName').map(({ id }) => id);

/** The piles there are now: this one, or all of them. */
const pilesOf = (classId: ClassId, assessmentId: AssessmentId | null, door: typeof DOOR) =>
  door.readInbox(classId).piles.filter(pile => assessmentId === null || pile.assessmentId === assessmentId);

/** What to ask before returning one pile, or with no assessment, all. Null with nothing to return. */
export function returnQuestion(classId: ClassId, assessmentId: AssessmentId | null, door = DOOR): Question | null {
  const ids = everyoneIn(classId, door);
  const found = pilesOf(classId, assessmentId, door).flatMap(({ title, assessmentId: id }) => {
    const waiting = door.readToReturn(classId, id, ids);
    return waiting ? [{ title, waiting }] : [];
  });
  if (!found.length) return null;
  const count = found.reduce((sum, { waiting }) => sum + waiting.students.length, 0);
  const said = found.map(({ title, waiting: { who, leftOut } }) =>
    [found.length > 1 && `${title}:`, who, leftOut].filter(Boolean).join(' '),
  );
  const { question, label } = door.returnWords(count);
  return { title: question, message: said.join(' '), yes: label, isDanger: false };
}

/** Yes to it. */
export function returnNow(classId: ClassId, assessmentId: AssessmentId | null, door = DOOR): void {
  const ids = everyoneIn(classId, door);
  for (const pile of pilesOf(classId, assessmentId, door)) door.returnGrades(classId, pile.assessmentId, ids);
}
