// Observations about the work.
import { isPrivate, noteKey } from '../../../data-api/classObservations.ts';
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
  /** `noteKey` */
  readonly id: string;
  readonly student: Student;
  readonly isPrivate: boolean;
  /** Its words must wait for Show. `text` is '' then, so no screen can say them. */
  readonly isCovered: boolean;
  readonly text: string;
  /** Its type, as a mark and by name. */
  readonly mark: string;
  readonly type: string;
}

export interface Seen {
  readonly count: number;
  readonly newest: readonly ObservationSeen[];
}

/** Null when nothing has been seen of anyone still in the class. `uncovered`: the private ones that are showing. */
export function seen(
  all: readonly Observation[],
  named: Named,
  uncovered: ReadonlySet<string> = new Set(),
): Seen | null {
  const some = all.flatMap(note => {
    const { type } = note;
    const [id, student, hides] = [noteKey(note), named.get(note.studentId), isPrivate(note)];
    const isCovered = hides && !uncovered.has(id);
    const text = isCovered ? '' : note.text;
    const { mark, name } = TYPES[type ?? 'note'];
    return student ? [{ id, student, isPrivate: hides, isCovered, text, mark, type: name }] : [];
  });
  return some.length ? { count: some.length, newest: some.slice(0, NEWEST) } : null;
}
