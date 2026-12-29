// The rules for handed-in work that the database keeps by its keys and checks (database/tables/093-handin.sql,
// 094-file.sql, functions/stored-file.sql), for Demo Mode's server.
import type { Json, ThingEdit, ThingRow } from '../change.ts';
import type { FileDoor } from '../files.ts';
import type { ClassId } from '../ids.ts';
import { Refused } from './kept.ts';
import { finely } from './things.ts';

const MOST_PAGES = 30;

/** What the class holds, thing by thing: the fields of each, and whether it isn't deleted. */
type Rows = (thing: 'handin' | 'file') => readonly { readonly id: string; readonly put: (field: string) => Json }[];

/** How the hand-ins or files would be after these edits. */
function after(rows: Rows, thing: 'handin' | 'file', edits: readonly ThingEdit[]) {
  const own = edits.filter(edit => edit.thing === thing);
  const ids = new Set([...rows(thing).map(({ id }) => id), ...own.map(({ id }) => id)]);
  const stored = new Map(rows(thing).map(row => [row.id, row.put]));
  return [...ids]
    .map(id => ({
      id,
      put: (field: string): Json => {
        const edit = own.filter(each => each.id === id && each.part === field).at(-1);
        return edit ? edit.put : (stored.get(id)?.(field) ?? null);
      },
    }))
    .filter(({ put }) => put('here') === true);
}

/** Refuses a change that would put work where other work is, or more pages than a hand-in takes, or a page or a mark on
    work that has gone. Null for an Undo: whatever it touches is looked at. */
export function checkWork(rows: Rows, edits: readonly ThingEdit[] | null): void {
  const has = (kind: ThingEdit['thing']) => !edits || edits.some(({ thing }) => thing === kind);
  if (has('handin')) {
    const places = after(rows, 'handin', edits ?? []).map(({ put }) =>
      [put('student'), put('work'), put('version') ?? 1].map(String).join('/'),
    );
    if (new Set(places).size < places.length) throw new Refused('already in');
  }
  const homes = (edits ?? []).filter(
    ({ thing, part }) => part === 'handin' && (thing === 'file' || thing === 'markup'),
  );
  const handins = [...rows('handin'), ...(edits ?? []).filter(({ thing }) => thing === 'handin')].map(({ id }) => id);
  if (homes.some(({ put }) => put !== null && !handins.some(id => id === put))) throw new Refused();
  if (!has('file')) return;
  const standing = after(rows, 'handin', edits ?? []).map(({ id }) => id);
  if (homes.some(({ thing, put }) => thing === 'file' && put !== null && !standing.some(id => id === put)))
    throw new Refused('nothing in');
  const pages = after(rows, 'file', edits ?? [])
    .filter(({ put }) => put('kind') === 'page' && put('handin') !== null)
    .map(({ put }) => put('handin'));
  if (pages.some(home => pages.filter(each => each === home).length > MOST_PAGES)) throw new Refused('too many pages');
}

/** The class a file is in: the file's fields, and a way to write them as the server does. */
interface Home {
  file(id: string): { readonly put: (field: string) => Json } | undefined;
  take(rows: readonly ThingRow[]): void;
}

/** Where stored files are kept, by name. */
export interface Shelf {
  get(name: string): Promise<Blob | undefined>;
  put(name: string, data: Blob): Promise<void>;
}
function openPageShelf(): Shelf {
  const files = new Map<string, Blob>();
  return { get: async name => files.get(name), put: async (name, data) => void files.set(name, data) };
}

interface DemoStorage extends FileDoor {
  /** A stored file. */
  stored(name: string): Promise<Blob | undefined>;
}

/** Left without a shelf, files last as long as the page is open. */
export function demoFiles(
  open: (classId: ClassId) => Home | undefined,
  now: () => number,
  shelf: Shelf = openPageShelf(),
): DemoStorage {
  const isMissing = (classId: ClassId, id: string) => open(classId)?.file(id)?.put('arrivedAt') === null;

  async function isWhole(classId: ClassId, id: string): Promise<boolean> {
    const name = `${classId}/${id}`;
    const row = open(classId)?.file(id);
    if (!row || (await shelf.get(name))?.size !== row.put('bytes')) return false;
    return row.put('smallBytes') === null || (await shelf.get(`${name}-small`))?.size === row.put('smallBytes');
  }

  return {
    stored: name => shelf.get(name),
    async get(name) {
      const data = await shelf.get(name);
      if (!data) throw new Error('not a stored file');
      return data;
    },
    async put(name, data) {
      const [folder = '', file = ''] = name.split('/');
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a stored file's folder is its class
      const classId = folder as ClassId;
      if (!isMissing(classId, file.replace(/-small$/, ''))) throw new Error('not a file this class waits for');
      await shelf.put(name, data);
    },
    async arrived(classId, ids) {
      const arrivedAt = finely(now());
      const whole = await Promise.all(ids.map(async id => isMissing(classId, id) && (await isWhole(classId, id))));
      const rows = ids.filter((_, at) => whole[at]).map(id => ({ thing: 'file' as const, id, fields: { arrivedAt } }));
      if (rows.length) open(classId)?.take(rows);
      return ids.filter(id => open(classId)?.file(id) && !isMissing(classId, id));
    },
  };
}
