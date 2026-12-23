// Observations about the work.
import type { Observation } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Named } from './lists.ts';

const TYPES = {
  strength: { mark: '+', name: 'Strength' },
  growth: { mark: '↗', name: 'Growth' },
  concern: { mark: '!', name: 'Concern' },
  note: { mark: '·', name: 'Note' },
} as const;

/** The newest are here; the Observations page has them all. */
const NEWEST = 3;

interface ObservationSeen {
  readonly id: string;
  readonly student: Student;
  readonly text: string;
  /** Its type, as a mark and by name. */
  readonly mark: string;
  readonly type: string;
}

export interface Seen {
  readonly count: number;
  readonly newest: readonly ObservationSeen[];
}

/** Null when nothing has been seen of anyone still in the class. */
export function seen(all: readonly Observation[], named: Named): Seen | null {
  const some = all.flatMap(({ id, studentId, text, type }) => {
    const student = named.get(studentId);
    const { mark, name } = TYPES[type ?? 'note'];
    return student ? [{ id, student, text, mark, type: name }] : [];
  });
  return some.length ? { count: some.length, newest: some.slice(0, NEWEST) } : null;
}
