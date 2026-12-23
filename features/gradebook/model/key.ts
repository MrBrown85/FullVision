// The key under the Gradebook: what the colours and the marks mean, and only the marks this class can have.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { Waiting } from '../../../data-api/waiting.ts';

const MARKS = [
  'level1',
  'level2',
  'level3',
  'level4',
  'missing',
  'excused',
  'late',
  'separate',
  'none',
  'draft',
  'toGrade',
  'photos',
  'revising',
  'asked',
] as const;

export interface KeyEntry {
  /** The picture beside the words: a level's colour, or a mark as a cell draws it. */
  readonly mark: (typeof MARKS)[number];
  readonly name: string;
}

const entry = (mark: KeyEntry['mark'], name: string): KeyEntry => ({ mark, name });

/** The four levels, then the marks, in the order the key shows them. */
export function keyEntries(
  assessments: readonly Assessment[],
  { toGrade, toReturn, questions }: Waiting,
  hasRevisions: boolean,
): readonly KeyEntry[] {
  const all: readonly (KeyEntry | false | null)[] = [
    entry('level1', 'Emerging'),
    entry('level2', 'Developing'),
    entry('level3', 'Proficient'),
    entry('level4', 'Extending'),
    entry('missing', 'Missing'),
    entry('excused', 'Excused'),
    entry('late', 'Late'),
    assessments.some(({ someSeparate }) => someSeparate) && entry('separate', 'Graded Separately'),
    entry('none', 'No Score'),
    toReturn && entry('draft', 'Draft: graded, not returned'),
    toGrade && entry('toGrade', 'To Grade'),
    toGrade && entry('photos', 'Has photos'),
    hasRevisions && entry('revising', 'Returned for revision'),
    questions && entry('asked', 'Question waiting'),
  ];
  return all.filter(each => each !== false && each !== null);
}
