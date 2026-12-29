// The codes on students' sticker sheets. A sticker on the first page of a paper says whose it is in a scanned pile.
import type { ClassId, StickerId, StudentId } from './ids.ts';
import type { Thing, Things } from './things.ts';

type Sticker = Thing<'sticker'>;

interface Stickers {
  /** Those of replaced sheets too. */
  list(classId: ClassId): readonly Sticker[];
  /** The code each of these students' sheets has, made for those with none. */
  forEach(classId: ClassId, students: readonly StudentId[]): ReadonlyMap<StudentId, string>;
  /** A student's new code. The stickers they have stop naming them. */
  replace(classId: ClassId, student: StudentId): string;
}

interface Needs {
  readonly things: Things;
  readonly newId: () => string;
}

/** No 0, 1, I or O: they are read wrong. 32 letters, so each takes five random bits. */
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const LONG = 12;
const newCode = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(LONG)), byte => LETTERS[byte % LETTERS.length]).join('');

export function openStickers({ things, newId }: Needs): Stickers {
  const list = (classId: ClassId) => things.list(classId, 'sticker');
  /** Two devices may each have made one: either names the student, and both print the same. */
  const inUse = (classId: ClassId, student: StudentId): readonly Sticker[] =>
    list(classId)
      .filter(each => each.student === student && !each.isRetired)
      .sort((one, other) => one.code.localeCompare(other.code));
  const making = (student: StudentId) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a sticker
    const id = newId() as StickerId;
    return { thing: 'sticker' as const, id, fields: { student, code: newCode() } };
  };
  return {
    list,
    forEach(classId, students) {
      const made = students.filter(student => !inUse(classId, student).length).map(making);
      if (made.length) things.make(classId, made);
      return new Map(students.map(student => [student, inUse(classId, student)[0]?.code ?? '']));
    },
    replace(classId, student) {
      for (const { id } of inUse(classId, student)) things.set(classId, 'sticker', id, { isRetired: true });
      const made = making(student);
      things.make(classId, [made]);
      return made.fields.code;
    },
  };
}
