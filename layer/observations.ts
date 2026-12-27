// What a teacher notices about students, and what was done about it since. One written about several is one for each, so
// changing or deleting one student's leaves the others'. None of it reaches a student.
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { ClassId, FollowUpId, ObservationId, StudentId } from './ids.ts';
import { editsOf } from './things.ts';
import type { Thing, Things } from './things.ts';
import { madeAt } from './view.ts';

interface FollowUp extends Pick<Thing<'followup'>, 'id' | 'kind' | 'words'> {
  /** By the server's clock. Null: not sent yet. */
  readonly written: string | null;
}
interface Observation extends Thing<'observation'> {
  readonly written: string | null;
  /** It never prints or goes home: a Concern, a Note, or anything saved from what the student wrote. */
  readonly isPrivate: boolean;
  /** The oldest first. */
  readonly followUps: readonly FollowUp[];
}

type Noted = Partial<Omit<Fields<'observation'>, 'student'>>;
type Done = Pick<Fields<'followup'>, 'kind' | 'words'>;

interface Observations {
  /** The newest day first, and in a day the last written first. */
  list(classId: ClassId): readonly Observation[];
  /** One for each of these students, in one change. Null, and nothing is done: it has no words, or is about nobody. */
  add(
    classId: ClassId,
    students: readonly StudentId[],
    note: Noted & Pick<Fields<'observation'>, 'words'>,
  ): string | null;
  /** Null, and nothing is done: it would have no words. */
  set(classId: ClassId, id: ObservationId, note: Noted): string | null;
  remove(classId: ClassId, id: ObservationId): string;
  /** Null, and nothing is done: it says neither what was done nor anything else. */
  addFollowUp(classId: ClassId, observation: ObservationId, done: Done): string | null;
  setFollowUp(classId: ClassId, id: FollowUpId, done: Done): string | null;
  removeFollowUp(classId: ClassId, id: FollowUpId): string;
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly newId: () => string;
}

/** One not sent yet is the latest: '~' comes after every date. */
const late = (written: string | null): string => written ?? '~';
const isPrivate = ({ type, context }: Thing<'observation'>): boolean =>
  type === 'concern' || type === 'note' || context === 'reflection';
const isBlank = ({ kind, words }: Done): boolean => !kind && !words.trim();

export function openObservations({ changes, things, newId }: Needs): Observations {
  const written = (classId: ClassId, key: string): string | null => madeAt(changes.read(classId, key));
  return {
    list(classId) {
      const all = things.list(classId, 'followup').map(each => ({
        ...each,
        written: written(classId, `followup/${each.id}`),
      }));
      const oldestFirst = [...all].sort((one, other) => late(one.written).localeCompare(late(other.written)));
      return things
        .list(classId, 'observation')
        .map(note => ({
          ...note,
          written: written(classId, `observation/${note.id}`),
          isPrivate: isPrivate(note),
          followUps: oldestFirst.filter(({ observation }) => observation === note.id),
        }))
        .sort(
          (one, other) =>
            late(other.day).localeCompare(late(one.day)) || late(other.written).localeCompare(late(one.written)),
        );
    },
    add(classId, students, note) {
      if (!note.words.trim() || !students.length) return null;
      const edits = students.flatMap(student => editsOf('observation', newId(), { here: true, student, ...note }));
      return changes.add(classId, edits);
    },
    set: (classId, id, note) =>
      note.words !== undefined && !note.words.trim() ? null : things.set(classId, 'observation', id, note),
    remove: (classId, id) => things.remove(classId, 'observation', id),
    addFollowUp: (classId, observation, done) =>
      isBlank(done) ? null : changes.add(classId, editsOf('followup', newId(), { here: true, observation, ...done })),
    setFollowUp: (classId, id, done) => (isBlank(done) ? null : things.set(classId, 'followup', id, done)),
    removeFollowUp: (classId, id) => things.remove(classId, 'followup', id),
  };
}
