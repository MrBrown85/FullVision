// The lists under the charts: whom to follow up with.
import type { StudentId } from '../../../data-api/ids.ts';
import type { Below } from '../../../data-api/results.ts';
import type { Student } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';
import type { Pick } from './picks.ts';

/** How many a long list shows before Show All. */
export const FIRST = 6;
export const showAllName = (count: number): string => `Show All ${count}`;

/** A student in a list, and what is said beside their name. */
interface StudentListed {
  readonly student: Student;
  readonly isMissing: boolean;
  /** Their score, and its level by name. '' where only the name is. */
  readonly score: string;
  readonly level: number;
  readonly levelName: string;
}

export interface StudentsListed {
  readonly key: string;
  readonly title: string;
  readonly students: readonly StudentListed[];
  /** How many show at first, and the button for the rest. */
  readonly first: number;
  readonly showAll: string;
}

/** The lists whole, for the Mac: the students picked, or those below Proficient, then those with the work missing. */
export function listsShown(
  everyone: readonly Student[],
  pick: Pick | null,
  below: readonly Below[],
  missing: readonly StudentId[],
): readonly StudentsListed[] {
  const named = new Map(everyone.map(student => [student.id, student]));
  const listed = (id: StudentId, beside: Partial<StudentListed> = {}): readonly StudentListed[] => {
    const student = named.get(id);
    return student ? [{ student, isMissing: false, score: '', level: 0, levelName: '', ...beside }] : [];
  };
  const picked = pick?.students.flatMap(id => listed(id));
  const low = below.flatMap(({ studentId, text: score, name: levelName, level, isMissing }) =>
    listed(studentId, { score, levelName, level, isMissing }),
  );
  const gone = missing.flatMap(id => listed(id, { isMissing: true }));
  const lists = [
    { key: pick?.key ?? 'below', title: pick?.title ?? LABELS.belowProficient, students: picked ?? low, first: FIRST },
    { key: 'missing', title: LABELS.missing, students: gone, first: gone.length },
  ];
  return lists
    .filter(({ students }) => students.length)
    .map(list => ({ ...list, showAll: showAllName(list.students.length) }));
}
