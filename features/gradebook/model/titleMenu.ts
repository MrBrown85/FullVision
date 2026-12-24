// The menu on an assessment's title: what it offers, and in what words. And the words of what it does.
import { LABELS } from './labels.ts';

export type TitleAction =
  'return' | 'grade' | 'results' | 'edit' | 'print' | 'missing' | 'excused' | 'undoBlanks' | 'takeBack' | 'delete';

export interface TitleMenuLine {
  readonly id: TitleAction;
  readonly name: string;
  /** It is red. */
  readonly isDanger?: true;
}

/** "Return 3 Graded". */
export const returnName = (count: number): string => `Return ${count} Graded`;

/** What Return asks first where its button names no one. */
export const returnTitle = (count: number): string => `Return ${count} ${count === 1 ? 'Grade' : 'Grades'} Now?`;

/** What the title's work has for the menu to act on. */
interface About {
  readonly toReturn: number;
  readonly returned: number;
  readonly hasMarkedBlanks: boolean;
  /** `printName` (data-api/assessments.ts). */
  readonly prints: string;
}

/** Its lines, in the groups a thin line parts. */
export function titleMenu({ toReturn, returned, hasMarkedBlanks, prints }: About) {
  const blanks: TitleMenuLine[] = [
    { id: 'missing', name: 'Mark Blank Cells Missing' },
    { id: 'excused', name: 'Mark Blank Cells Excused' },
  ];
  if (hasMarkedBlanks) blanks.push({ id: 'undoBlanks', name: 'Undo Marking Blank Cells' });
  if (returned) blanks.push({ id: 'takeBack', name: 'Take Back Returned Work…' });
  const back: TitleMenuLine[] = toReturn ? [{ id: 'return', name: returnName(toReturn) }] : [];
  const work: TitleMenuLine[] = [
    { id: 'grade', name: 'Grade This Assessment' },
    { id: 'results', name: LABELS.viewResults },
    { id: 'edit', name: 'Edit Assessment Details' },
  ];
  if (prints) work.push({ id: 'print', name: prints });
  const gone: TitleMenuLine[] = [{ id: 'delete', name: 'Delete Assessment', isDanger: true }];
  return [back, work, blanks, gone].filter(group => group.length);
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
