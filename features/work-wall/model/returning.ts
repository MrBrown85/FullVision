// Return N Graded on the Work Wall: every grade waiting on this work, whichever of them the wall shows.
import { readGivenTo } from '../../../data-api/blocks.ts';
import { kept } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readToReturn, returnGrades, returnWords, someNames } from '../../../data-api/returns.ts';

interface WallReturn {
  /** "Return 4 Graded". */
  readonly label: string;
  readonly question: {
    readonly title: string;
    readonly yes: string;
    readonly lines: readonly {
      readonly title: string;
      readonly count: number;
      readonly words: string;
      readonly warning: string;
    }[];
  };
}

/** Null while nothing waits. */
export const wallReturn = kept((classId: ClassId, id: AssessmentId, title: string): WallReturn | null => {
  const waiting = readToReturn(classId, id, readGivenTo(classId, id));
  if (!waiting) return null;
  const { students, leftOut } = waiting;
  const { label, question } = returnWords(students.length);
  const line = { title, count: students.length, words: someNames(classId, students), warning: leftOut };
  return { label, question: { title: question, yes: label, lines: [line] } };
});

/** Yes to it. They are counted again, so only what waits now goes. */
export const wallReturned = (classId: ClassId, id: AssessmentId): boolean =>
  returnGrades(classId, id, readGivenTo(classId, id));
