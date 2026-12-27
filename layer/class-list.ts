// A teacher's classes, whether or not one has been opened here: the server's list as this device last had it, with the
// changes that wait laid over it. So a class made with no internet is in it at once, and after the app is closed.
import type { ClassRow, Server } from './change.ts';
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { ClassId } from './ids.ts';
import type { Store } from './store.ts';
import { fieldsIn, isHere } from './things.ts';
import { keptThing } from './view.ts';

interface ListedClass extends Fields<'class'> {
  readonly id: ClassId;
  readonly role: ClassRow['role'];
}

export interface ClassList {
  /** Those not deleted. */
  read(): readonly ListedClass[];
  /** Asks the server again. Rejects when it gave no answer; the list stays as it was. */
  refresh(): Promise<void>;
}

interface Needs {
  readonly server: Server;
  readonly store: Store;
  readonly changes: Changes;
}

export async function openClassList({ server, store, changes }: Needs): Promise<ClassList> {
  let rows = await store.classes();
  // Opened, so that a class with something waiting shows it.
  await Promise.all((await store.classesWaiting()).map(id => changes.open(id)));
  return {
    read() {
      const listed = new Map(rows.map(row => [row.id, row]));
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a class's row is under the class's own id
      const ids = new Set([...(listed.keys() as Iterable<ClassId>), ...changes.opened()]);
      return [...ids].flatMap(id => {
        const row = listed.get(id);
        const kept = changes.readOver(id, `class/${id}`, row && keptThing(row));
        // One only this device has was made here.
        return isHere(kept) ? [{ ...fieldsIn('class', kept), id, role: row?.role ?? ('owner' as const) }] : [];
      });
    },
    async refresh() {
      rows = await server.classes();
      await store.keepClasses(rows);
    },
  };
}
