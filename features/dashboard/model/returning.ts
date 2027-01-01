// Returning graded work from the Inbox: one assessment's, or every pile at once. It asks first, and lists what goes and
// whose.
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readInbox } from '../../../data-api/inbox.ts';
import { readToReturn, returnGrades, returnWords, someNames } from '../../../data-api/returns.ts';
import { readStudents } from '../../../data-api/students.ts';

const DOOR = { readInbox, readToReturn, returnGrades, returnWords, readStudents, someNames };

/** One assessment's grades. */
interface Line {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  readonly count: number;
  /** "Avery, Mia, Sam and 1 other". */
  readonly words: string;
  /** Whose grade stays back, and why. '' for nobody. */
  readonly warning: string;
}

interface Question {
  readonly title: string;
  readonly lines: readonly Line[];
  readonly yes: string;
}

const everyoneIn = (classId: ClassId, door: typeof DOOR) => door.readStudents(classId, 'lastName').map(({ id }) => id);

/** The piles there are now: this one, or all of them. */
const pilesOf = (classId: ClassId, assessmentId: AssessmentId | null, door: typeof DOOR) =>
  door.readInbox(classId).piles.filter(pile => assessmentId === null || pile.assessmentId === assessmentId);

/** What to ask before returning one pile, or with no assessment, all. Null with nothing to return. */
export function returnQuestion(classId: ClassId, assessmentId: AssessmentId | null, door = DOOR): Question | null {
  const ids = everyoneIn(classId, door);
  const lines = pilesOf(classId, assessmentId, door).flatMap(({ title, assessmentId: id }) => {
    const waiting = door.readToReturn(classId, id, ids);
    if (!waiting) return [];
    const { students, leftOut } = waiting;
    const words = door.someNames(classId, students);
    return [{ assessmentId: id, title, count: students.length, words, warning: leftOut }];
  });
  if (!lines.length) return null;
  const { question, label } = door.returnWords(lines.reduce((sum, { count }) => sum + count, 0));
  return { title: question, lines, yes: label };
}

/** Yes to it. */
export function returnNow(classId: ClassId, assessmentId: AssessmentId | null, door = DOOR): void {
  const ids = everyoneIn(classId, door);
  for (const pile of pilesOf(classId, assessmentId, door)) door.returnGrades(classId, pile.assessmentId, ids);
}
