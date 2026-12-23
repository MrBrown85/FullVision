// The lists under the charts: whom to follow up with.
import type { Benchmark, ReadingCount, ReadingMove, ReadingWindow } from '../../../data-api/benchmark.ts';
import type { BlankStatus } from '../../../data-api/blanks.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Below, Completion } from '../../../data-api/results.ts';
import type { Student } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';
import type { Pick } from './picks.ts';
import { windowKey } from './picks.ts';
import { MISSING_OR_EXCUSED, observeName } from './words.ts';

/** How many a long list shows before Show All. */
export const FIRST = 6;
export const showAllName = (count: number): string => `Show All ${count}`;

/** What is said beside a name in a list. */
interface Beside {
  /** M or EXC, in place of a score. */
  readonly status: BlankStatus | null;
  /** Their score, and its level by name. '' where only the name is. */
  readonly score: string;
  readonly level: number;
  readonly levelName: string;
  /** From one reading level to another. */
  readonly move: ReadingMove | null;
}

interface StudentListed extends Beside {
  readonly student: Student;
}

export interface StudentsListed {
  readonly key: string;
  readonly title: string;
  readonly students: readonly StudentListed[];
  /** How many show at first, and the button for the rest. */
  readonly first: number;
  readonly showAll: string;
  /** Mark Missing and Mark Excused are under it. */
  readonly hasMarking: boolean;
  /** Its button for one observation about everyone in it. '' where nothing was handed in to notice. */
  readonly observe: string;
}

/** A list before its students are found by name. */
interface Listing {
  readonly key: string;
  readonly title: string;
  readonly students: readonly (Partial<Beside> & { readonly studentId: StudentId })[];
  readonly isLong?: boolean;
  readonly hasMarking?: boolean;
}

/** Students by their ids. */
export type Named = ReadonlyMap<StudentId, Student>;

const NOTHING: Beside = { status: null, score: '', level: 0, levelName: '', move: null };
const alone = (ids: readonly StudentId[]) => ids.map(studentId => ({ studentId }));
const withStatus = (ids: readonly StudentId[], status: BlankStatus) => ids.map(studentId => ({ studentId, status }));

/** Work in levels or points: the students picked, or those below Proficient, then those with the work missing. */
export const followUps = (
  pick: Pick | null,
  below: readonly Below[],
  missing: readonly StudentId[],
): readonly Listing[] => [
  pick
    ? { key: pick.key, title: pick.title, students: alone(pick.students), isLong: true }
    : {
        key: 'below',
        title: LABELS.belowProficient,
        students: below.map(({ studentId, isMissing, text, level, name }) =>
          isMissing
            ? { studentId, status: 'missing', level, levelName: name }
            : { studentId, score: text, level, levelName: name },
        ),
        isLong: true,
      },
  { key: 'missing', title: LABELS.missing, students: withStatus(missing, 'missing') },
];

/** Complete/Incomplete work: a list for each way of not having done it. */
export const undone = ({ incomplete, unmarked, missing, excused }: Completion): readonly Listing[] => [
  { key: 'incomplete', title: LABELS.incomplete, students: alone(incomplete) },
  { key: 'unmarked', title: LABELS.unmarked, students: alone(unmarked), hasMarking: true },
  {
    key: 'gone',
    title: MISSING_OR_EXCUSED,
    students: [...withStatus(missing, 'missing'), ...withStatus(excused, 'excused')],
  },
];

/** The lowest reading level, the fewest words first. Null with no one in it. */
export function furthestBehind(latest: ReadingWindow | null): ReadingCount | null {
  const lowest = latest?.levels.find(({ level }) => level === 1);
  if (!lowest?.readers.length) return null;
  return { ...lowest, readers: [...lowest.readers].sort((a, b) => a.correct - b.correct) };
}

const readers = ({ level, readers: all }: ReadingCount) =>
  all.map(({ studentId, words: score }) => ({ studentId, score, level }));

/** A reading benchmark: the readers picked, or those furthest behind, then those who moved down. */
export function readingLists(benchmark: Benchmark, pick: Pick | null): readonly Listing[] {
  const part = benchmark.windows
    .flatMap(({ name, levels }) => levels.map(level => ({ level, key: windowKey(name, level.level) })))
    .find(({ key }) => key === pick?.key);
  const behind = furthestBehind(benchmark.latest);
  const down = benchmark.moves?.down ?? [];
  return [
    pick && part
      ? { key: pick.key, title: pick.title, students: readers(part.level), isLong: true }
      : { key: 'behind', title: behind?.name ?? '', students: behind ? readers(behind) : [] },
    { key: 'down', title: LABELS.movedDown, students: down.map(move => ({ studentId: move.studentId, move })) },
  ];
}

const UNSEEN = ['missing', 'unmarked', 'gone'];
const observeUnder = (key: string, count: number): string =>
  UNSEEN.includes(key) ? '' : key === 'incomplete' ? LABELS.record : observeName(count);

/** The lists whole, for the Mac. One with nobody in it is left out. */
export const listed = (listings: readonly Listing[], named: Named): readonly StudentsListed[] =>
  listings.flatMap(({ key, title, students: some, isLong, hasMarking = false }) => {
    const students = some.flatMap(({ studentId, ...beside }) => {
      const student = named.get(studentId);
      return student ? [{ ...NOTHING, ...beside, student }] : [];
    });
    const { length } = students;
    if (!length) return [];
    return [
      {
        key,
        title,
        students,
        first: isLong ? FIRST : length,
        showAll: showAllName(length),
        hasMarking,
        observe: observeUnder(key, length),
      },
    ];
  });
