// A class's students as a screen reads and changes them. Each is a person, kept once for the teacher, in a place in this
// class: a name put right here is right in their other classes, and the flag, the order and the marks are this class's.
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { ClassId, PersonId, StudentId } from './ids.ts';
import { editsOf, fieldsIn } from './things.ts';
import type { Things } from './things.ts';
import { newestFirst } from './when.ts';

type Person = Fields<'person'>;
type Place = Omit<Fields<'student'>, 'person'>;

interface Student extends Person, Place {
  readonly id: StudentId;
  readonly person: PersonId | null;
}
interface Withdrawn extends Student {
  /** Null: here, and not sent yet. */
  readonly withdrawnAt: string | null;
}

interface NewStudent extends Partial<Omit<Person, 'firstName'>>, Partial<Omit<Place, 'position'>> {
  readonly firstName: string;
  /** Someone the teacher has in another class, or had in this one. Left out: someone new. */
  readonly person?: PersonId;
}

export interface Students {
  /** Those in the class, in its order. */
  list(classId: ClassId): readonly Student[];
  /** The latest first. */
  withdrawn(classId: ClassId): readonly Withdrawn[];
  /** At the end of the list, all in one change. Someone who had withdrawn comes back to the place they had, with their marks.
      Null, and nothing is done: a first name is blank. */
  add(
    classId: ClassId,
    all: readonly NewStudent[],
  ): { readonly ids: readonly StudentId[]; readonly change: string } | null;
  /** Null, and nothing is done: the first name would be blank, or they are not in the class. */
  set(classId: ClassId, id: StudentId, puts: Partial<Person & Place>): string | null;
  /** Those named come first, in this order. */
  reorder(classId: ClassId, ids: readonly StudentId[]): string;
  /** They leave every list and average, and everything of theirs is kept. */
  withdraw(classId: ClassId, ids: readonly StudentId[]): string;
  reEnrol(classId: ClassId, ids: readonly StudentId[]): string;
  /** With their marks, from this class. There is no Undo. Null, and nothing is done: they are not withdrawn. */
  deleteForGood(classId: ClassId, id: StudentId): string | null;
}

interface Needs {
  readonly changes: Changes;
  readonly things: Things;
  readonly newId: () => string;
}

const PERSON = new Set(['firstName', 'lastName', 'preferred', 'pronouns', 'schoolNumber', 'born']);

/** What is typed of a student, parted into who they are and their place. */
function parted(puts: object): { readonly who: Partial<Person>; readonly place: Partial<Place> } {
  const all = Object.entries(puts).filter(([, put]) => put !== undefined);
  return {
    who: Object.fromEntries(all.filter(([field]) => PERSON.has(field))),
    place: Object.fromEntries(all.filter(([field]) => !PERSON.has(field))),
  };
}

/** Someone with no first name goes by what they are called, or by the one name they have, and by a dash when they have
    none: the database keeps nobody without a first name. */
export function withFirstName<
  T extends { readonly firstName: string; readonly lastName: string; readonly preferred: string },
>(who: T): T {
  const [first, last, called] = [who.firstName, who.lastName, who.preferred].map(name => name.trim());
  if (first) return who;
  return called ? { ...who, firstName: called } : { ...who, firstName: last || '—', lastName: '' };
}

const isBlank = (firstName: string | undefined): boolean => firstName !== undefined && !firstName.trim();

class OpenStudents implements Students {
  readonly #needs: Needs;

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  list = (classId: ClassId): readonly Student[] =>
    this.#needs.things.list(classId, 'student').map(place => this.#joined(classId, place));

  withdrawn = (classId: ClassId): readonly Withdrawn[] =>
    this.#needs.things
      .deleted(classId, 'student')
      .map(({ goneAt, ...place }) => ({ ...this.#joined(classId, place), withdrawnAt: goneAt }))
      .sort((one, other) => newestFirst(one.withdrawnAt, other.withdrawnAt));

  add(classId: ClassId, all: readonly NewStudent[]): ReturnType<Students['add']> {
    if (all.some(({ firstName }) => isBlank(firstName))) return null;
    const { changes, things } = this.#needs;
    const taken = [...things.list(classId, 'student'), ...things.deleted(classId, 'student')];
    const next = Math.max(-1, ...taken.map(({ position }) => position)) + 1;
    const added = all.map((student, at) => this.#adding(classId, student, next + at));
    const edits = added.flatMap(each => each.edits);
    return { ids: added.map(({ id }) => id), change: changes.add(classId, edits) };
  }

  set(classId: ClassId, id: StudentId, puts: Partial<Person & Place>): string | null {
    const { changes, things } = this.#needs;
    const person = things.read(classId, 'student', id)?.person;
    if (!person || isBlank(puts.firstName)) return null;
    const { who, place } = parted(puts);
    return changes.add(classId, [...editsOf('person', person, who), ...editsOf('student', id, place)]);
  }

  reorder(classId: ClassId, ids: readonly StudentId[]): string {
    const { changes, things } = this.#needs;
    const rest = things.list(classId, 'student').flatMap(({ id }) => (ids.includes(id) ? [] : [id]));
    const edits = [...ids, ...rest].flatMap((id, position) => editsOf('student', id, { position }));
    return changes.add(classId, edits);
  }

  withdraw = (classId: ClassId, ids: readonly StudentId[]): string => this.#put(classId, ids, { here: false });
  reEnrol = (classId: ClassId, ids: readonly StudentId[]): string => this.#put(classId, ids, { here: true });

  deleteForGood(classId: ClassId, id: StudentId): string | null {
    const isWithdrawn = this.withdrawn(classId).some(each => each.id === id);
    return isWithdrawn ? this.#put(classId, [id], { forever: true }) : null;
  }

  #put = (classId: ClassId, ids: readonly StudentId[], puts: Readonly<Record<string, boolean>>): string =>
    this.#needs.changes.add(
      classId,
      ids.flatMap(id => editsOf('student', id, puts)),
    );

  #joined<T extends Fields<'student'>>(classId: ClassId, place: T): T & Person {
    const kept = this.#needs.changes.read(classId, `person/${place.person ?? ''}`);
    return { ...fieldsIn('person', kept), ...place };
  }

  /** One student to add: the place they are given, and the edits that give it. */
  #adding(classId: ClassId, { person, ...typed }: NewStudent, position: number) {
    const { things, newId } = this.#needs;
    const { who, place } = parted(typed);
    const had = person && things.deleted(classId, 'student').find(each => each.person === person);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id is of the kind it is made for
    const [id, someone] = [had?.id ?? (newId() as StudentId), person ?? (newId() as PersonId)];
    const made = { here: true, ...(!had && { person: someone, position }), ...place };
    const about = editsOf('person', someone, { ...(!person && { here: true }), ...who });
    const placed = editsOf('student', id, made);
    // Someone new is made before they have a place. Someone known can be written about from this class once they have one.
    return { id, edits: person ? [...placed, ...about] : [...about, ...placed] };
  }
}

export const openStudents = (needs: Needs): Students => new OpenStudents(needs);
