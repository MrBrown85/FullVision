// The menu on an assessment's title: what it offers, and in what words. And the words of what it does.
import type { Assessment } from '../../../data-api/assessments.ts';

export type TitleAction = 'return' | 'results' | 'edit' | 'missing' | 'excused' | 'undoBlanks' | 'takeBack';

interface Line {
  /** print: an address in today's FullVision, not something the Gradebook does. */
  readonly id: TitleAction | 'print';
  readonly name: string;
}

/** "Return 3 Graded". */
export const returnName = (count: number): string => `Return ${count} Graded`;

/** What Return asks first where its button names no one. */
export const returnTitle = (count: number): string => `Return ${count} ${count === 1 ? 'Grade' : 'Grades'} Now?`;

/** What its own print box is called. '' for a reading benchmark, whose class sheet prints from Assignments. */
export function printName(scoring: Assessment['scoring']): string {
  if (scoring === 'dibels') return '';
  return scoring === 'levels' ? 'Print Rubrics' : 'Print Scores';
}

/** What the title's work has for the menu to act on. */
interface About {
  readonly toReturn: number;
  readonly returned: number;
  readonly hasMarkedBlanks: boolean;
  /** `printName`. */
  readonly prints: string;
}

/** Its lines, in the groups a thin line parts. */
export function titleMenu({ toReturn, returned, hasMarkedBlanks, prints }: About): readonly (readonly Line[])[] {
  const blanks: Line[] = [
    { id: 'missing', name: 'Mark Blank Cells Missing' },
    { id: 'excused', name: 'Mark Blank Cells Excused' },
  ];
  if (hasMarkedBlanks) blanks.push({ id: 'undoBlanks', name: 'Undo Marking Blank Cells' });
  if (returned) blanks.push({ id: 'takeBack', name: 'Take Back Returned Work…' });
  const back: Line[] = toReturn ? [{ id: 'return', name: returnName(toReturn) }] : [];
  const work: Line[] = [
    { id: 'results', name: 'View Class Results' },
    { id: 'edit', name: 'Edit Assessment Details' },
  ];
  if (prints) work.push({ id: 'print', name: prints });
  return [back, work, blanks].filter(group => group.length);
}

/** "3 blank cells marked Missing". */
export const blanksWords = (count: number, status: 'missing' | 'excused'): string =>
  `${count} blank ${count === 1 ? 'cell' : 'cells'} marked ${status === 'missing' ? 'Missing' : 'Excused'}`;

/** What Take Back asks first. It names everyone. */
export const takeBackQuestion = (names: readonly string[]) => ({
  title: `Take Back ${names.length} ${names.length === 1 ? 'Grade' : 'Grades'}?`,
  message: `${names.join(', ')}. They won’t see these grades or feedback until you return them again.`,
  yes: `Take Back ${names.length}`,
  isDanger: true,
});
