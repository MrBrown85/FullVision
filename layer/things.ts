// Everything of a class that isn't a mark, as a screen reads and changes it: the class itself, its categories, units,
// courses, folders and competencies. What each holds is in fields.ts. Every command is one change, for Undo.
import { partKey } from './change.ts';
import type { Edit, Json, MarkState, ThingEdit } from './change.ts';
import type { Changes } from './changes.ts';
import { FIELDS } from './fields.ts';
import type { FieldName, Fields, ThingIds, ThingName } from './fields.ts';
import type { ClassId } from './ids.ts';

export type Thing<T extends ThingName> = Fields<T> & { readonly id: ThingIds[T] };

export interface Making<T extends ThingName> {
  readonly thing: T;
  readonly id: ThingIds[T];
  readonly fields: Partial<Fields<T>>;
}

export interface Things {
  /** Null: there is none, or it is deleted. */
  read<T extends ThingName>(classId: ClassId, thing: T, id: ThingIds[T]): Thing<T> | null;
  /** Every one the class has, in the teacher's order. */
  list<T extends Exclude<ThingName, 'class'>>(classId: ClassId, thing: T): readonly Thing<T>[];
  /** Those deleted, which can be put back, and when: null while it waits to be sent. */
  deleted<T extends ThingName>(classId: ClassId, thing: T): readonly (Thing<T> & { readonly goneAt: string | null })[];
  /** Makes these together, in this order: what another is in comes before it. A new class starts with itself. */
  make(classId: ClassId, all: readonly Making<ThingName>[]): string;
  set<T extends ThingName>(classId: ClassId, thing: T, id: ThingIds[T], fields: Partial<Fields<T>>): string;
  remove<T extends ThingName>(classId: ClassId, thing: T, id: ThingIds[T]): string;
  putBack<T extends ThingName>(classId: ClassId, thing: T, id: ThingIds[T]): string;
}

const keyOf = (thing: ThingName, id: string): string => `${thing}/${id}`;
const heldIn = ({ parts }: MarkState, part: FieldName): Json | undefined => parts[partKey({ part })]?.put;

/** Whether it was ever made, and isn't deleted. */
export const isHere = (kept: MarkState): boolean => heldIn(kept, 'here') === true;

/** Deleted, and not for good. */
const isDeleted = (kept: MarkState): boolean => !isHere(kept) && heldIn(kept, 'forever') !== true;

function goneAt(kept: MarkState): string | null {
  const at = heldIn(kept, 'goneAt');
  return typeof at === 'string' ? at : null;
}

/** What is kept of a thing, each field read as its kind. */
export function fieldsFrom<T extends ThingName>(thing: T, held: (field: string) => Json | undefined): Fields<T> {
  const readers: Readonly<Record<string, (put: Json | undefined) => unknown>> = FIELDS[thing];
  const read = Object.keys(readers).map((field): [string, unknown] => [field, readers[field]?.(held(field))]);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every field of the kind, each from its own reader
  return Object.fromEntries(read) as Fields<T>;
}
export const fieldsIn = <T extends ThingName>(thing: T, kept: MarkState): Fields<T> =>
  fieldsFrom(thing, field => kept.parts[`${field}/`]?.put);

/** The edits that put these in its fields. */
export const editsOf = (
  thing: ThingName,
  id: string,
  fields: Readonly<Record<string, unknown>>,
): readonly ThingEdit[] =>
  Object.entries(fields).flatMap(([part, put]) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the caller's type names only fields of this thing
    put === undefined ? [] : [{ thing, id, part, put } as ThingEdit],
  );

/** The things of one kind that these edits write, as far as they say. */
export function namedIn<T extends ThingName>(edits: readonly Edit[], thing: T): readonly Thing<T>[] {
  const own = edits.flatMap(edit => ('thing' in edit && edit.thing === thing ? [edit] : []));
  return [...new Set(own.map(({ id }) => id))].map(id => {
    const put = new Map(own.filter(edit => edit.id === id).map(edit => [partKey(edit), edit.put]));
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the id is of this kind, as the edits say
    return { ...fieldsFrom(thing, field => put.get(`${field}/`)), id } as Thing<T>;
  });
}

const placeOf = (row: object): number => ('position' in row ? Number(row.position) : 0);

/** Keeps the lists made of a class until something in it changes, by kind: a page asks for the same one hundreds of times. */
function openLists(changes: Changes) {
  const lists = new WeakMap<readonly string[], Map<ThingName, readonly unknown[]>>();
  return <T>(classId: ClassId, thing: ThingName, make: () => readonly T[]): readonly T[] => {
    const keys = changes.keys(classId);
    const made = lists.get(keys) ?? new Map<ThingName, readonly unknown[]>();
    lists.set(keys, made);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- made below, for this same kind
    const list = (made.get(thing) as readonly T[] | undefined) ?? make();
    made.set(thing, list);
    return list;
  };
}

/** The same for a thing, which is what is kept of it until that is replaced. */
function openReads(changes: Changes) {
  const things = new WeakMap<MarkState, unknown>();
  return <T extends ThingName>(classId: ClassId, thing: T, id: ThingIds[T]): Thing<T> => {
    const kept = changes.read(classId, keyOf(thing, id));
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- made below, of this same thing
    const row = (things.get(kept) as Thing<T> | undefined) ?? { ...fieldsIn(thing, kept), id };
    // What was never made is one empty mark, whichever thing it is asked about.
    if (isHere(kept)) things.set(kept, row);
    return row;
  };
}

export function openThings(changes: Changes): Things {
  const read = openReads(changes);
  const idsOf = <T extends ThingName>(classId: ClassId, thing: T): readonly ThingIds[T][] =>
    changes
      .keys(classId)
      .filter(key => key.startsWith(`${thing}/`))
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- this thing's own key, made with its id
      .map(key => key.slice(thing.length + 1) as ThingIds[T]);
  const keepList = openLists(changes);
  const isThere = (classId: ClassId, thing: ThingName, id: string): boolean =>
    isHere(changes.read(classId, keyOf(thing, id)));
  const put = (classId: ClassId, thing: ThingName, id: string, fields: Readonly<Record<string, unknown>>): string =>
    changes.add(classId, editsOf(thing, id, fields));
  return {
    read: (classId, thing, id) => (isThere(classId, thing, id) ? read(classId, thing, id) : null),
    list: (classId, thing) =>
      keepList(classId, thing, () =>
        idsOf(classId, thing)
          .filter(id => isThere(classId, thing, id))
          .map(id => read(classId, thing, id))
          .sort((one, other) => placeOf(one) - placeOf(other) || one.id.localeCompare(other.id)),
      ),
    deleted: (classId, thing) =>
      idsOf(classId, thing)
        .filter(id => isDeleted(changes.read(classId, keyOf(thing, id))))
        .map(id => ({ ...read(classId, thing, id), goneAt: goneAt(changes.read(classId, keyOf(thing, id))) })),
    make: (classId, all) =>
      changes.add(
        classId,
        all.flatMap(({ thing, id, fields }) =>
          // A new class holds grades back once its Student Page is on, until its teacher says otherwise.
          editsOf(thing, id, { here: true, ...(thing === 'class' && { returns: 'on_return' }), ...fields }),
        ),
      ),
    set: put,
    remove: (classId, thing, id) => put(classId, thing, id, { here: false }),
    putBack: (classId, thing, id) => put(classId, thing, id, { here: true }),
  };
}
