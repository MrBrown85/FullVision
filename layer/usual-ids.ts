// Demo Mode's class has ids of another kind ("sci8", "QP1"), and a restore gives new ones only to the usual kind
// (new-ids.ts). So a file of that class is given the usual kind first, and is then read as any other.
import type { ClassFile } from './backup.ts';
import { text } from './reads.ts';

const USUAL = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The fields of what a backup keeps that name another thing. Only there: a competency's code can be the same letters. */
const NAMES_ANOTHER = new Set(
  (
    'id student work person category unit course folder competency competencies rubric criterion checkbox copyOf ' +
    'eachStudent groups leftOut observation quotes piece'
  ).split(' '),
);

/** `isKnown`: someone the teacher has in another class keeps their id. */
export function withUsualIds(file: ClassFile, newId: () => string, isKnown: (person: string) => boolean): ClassFile {
  if (USUAL.test(file.course)) return file;
  const all = [file.course, ...file.things.flatMap(({ id, fields }) => [id, text(fields['copyOf'])])];
  const others = [...new Set(all)].filter(id => id && !USUAL.test(id) && !isKnown(id));
  // In the same order as before: of work made at one moment, the higher id counts later.
  const inOrder = (ids: readonly string[]): readonly string[] =>
    [...ids].sort((one, other) => one.localeCompare(other));
  const given = inOrder(others.map(newId));
  const names = new Map(inOrder(others).map((id, at) => [id, given[at] ?? id] as const));
  const nameOf = (id: string): string => names.get(id) ?? id;

  const put = (value: unknown, field: string): unknown => {
    if (typeof value === 'string') return NAMES_ANOTHER.has(field) ? nameOf(value) : value;
    if (Array.isArray(value)) return value.map(each => put(each, field));
    if (typeof value !== 'object' || value === null) return value;
    // A note on words is kept under what they are on, as "line/" and the row.
    const keyOf = (key: string): string => key.split('/').map(nameOf).join('/');
    return Object.fromEntries(Object.entries(value).map(([name, each]) => [keyOf(name), put(each, name)]));
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the same file, but for its ids
  return { ...(put(file, '') as ClassFile), course: nameOf(file.course) };
}
