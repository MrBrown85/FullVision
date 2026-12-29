// A teacher's classes, whether or not one has been opened here: the server's list as this device last had it, with the
// changes that wait laid over it. So a class made with no internet is in it at once, and after the app is closed.
import type { ClassRow, Server } from './change.ts';
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { ClassId, TeacherId } from './ids.ts';
import type { Store } from './store.ts';
import { fieldsIn, isHere } from './things.ts';
import { keptThing } from './view.ts';
import { oldestFirst } from './when.ts';

interface ListedClass extends Fields<'class'> {
  readonly id: ClassId;
  /** By the server's clock. '' until it is sent. */
  readonly madeAt: string;
  readonly role: ClassRow['role'];
}

export interface ClassList {
  /** Those not deleted, the first made first. */
  read(): readonly ListedClass[];
  /** Asks the server again. Rejects when it gave no answer; the list stays as it was. */
  refresh(): Promise<void>;
}

interface Needs {
  /** Who is signed in. The place that holds what is their own is under their id, and is no class. */
  readonly teacher: TeacherId;
  readonly server: Server;
  readonly store: Store;
  readonly changes: Changes;
}

export async function openClassList({ teacher, server, store, changes }: Needs): Promise<ClassList> {
  let rows = await store.classes();
  // Opened, so that a class with something waiting shows it, and one made since the list was last read is in it.
  const listed = new Set(rows.map(({ id }) => id));
  const isNew = (id: ClassId): boolean => !listed.has(id);
  const [waiting, held] = await Promise.all([store.classesWaiting(), store.classesHeld()]);
  await Promise.all([...new Set([...waiting, ...held.filter(isNew)])].map(id => changes.open(id)));
  return {
    read() {
      const rowOf = new Map(rows.map(row => [row.id, row]));
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a class's row is under the class's own id
      const ids = new Set([...(rowOf.keys() as Iterable<ClassId>), ...changes.opened()]);
      const all = [...ids].flatMap(id => {
        if (String(id) === String(teacher)) return [];
        const row = rowOf.get(id);
        const kept = changes.readOver(id, `class/${id}`, row && keptThing(row));
        // One only this device has was made here.
        const its = { id, role: row?.role ?? ('owner' as const), madeAt: row?.madeAt ?? '' };
        return isHere(kept) ? [{ ...fieldsIn('class', kept), ...its }] : [];
      });
      return all.sort((one, other) => oldestFirst(one.madeAt, other.madeAt));
    },
    async refresh() {
      rows = await server.classes();
      await store.keepClasses(rows);
    },
  };
}
