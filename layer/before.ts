// What the app before Dec 29 2026 had yet to send from this browser. Nothing sends it now but a problem report
// (data-api/report.ts), and the rest stays where it is. Sign Out deletes it with everything else on this device, so it is
// counted first, to be warned of. The iPhone app keeps it elsewhere (app/before.ts).
import type { TeacherId } from './ids.ts';
import type { OldSave } from './old-save.ts';
import { isWork } from './old-save.ts';

/** Null where there is no such database: looking for it must not make it. */
async function opened(name: string): Promise<IDBDatabase | null> {
  // oxlint-disable-next-line eslint/no-restricted-globals -- only the old app's own databases have what it kept
  const databases = indexedDB;
  if (!(await databases.databases()).some(each => each.name === name)) return null;
  return await new Promise<IDBDatabase>((resolve, reject) => {
    const request = databases.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error(`${name} could not be opened`));
  });
}

/** What is in one store of a database. */
async function rowsOf(name: string, store: string): Promise<readonly unknown[]> {
  const database = await opened(name);
  if (!database) return [];
  try {
    if (!database.objectStoreNames.contains(store)) return [];
    return await new Promise((resolve, reject) => {
      const request = database.transaction(store).objectStore(store).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error(`${name} could not be read`));
    });
  } finally {
    database.close(); // Sign Out deletes it next
  }
}

/** Takes out of its outbox each save that `takes` answers true to, having kept it elsewhere. Every other stays as it is. */
export async function takeBefore(takes: (save: OldSave) => boolean): Promise<void> {
  const database = await opened('fv-outbox');
  if (!database) return;
  try {
    await new Promise<void>((resolve, reject) => {
      const work = database.transaction(['q', 'dead'], 'readwrite');
      work.oncomplete = () => resolve();
      work.onabort = () => reject(work.error ?? new Error('fv-outbox could not be changed'));
      for (const [name, key] of [
        ['q', 'seq'],
        ['dead', 'id'],
      ] as const) {
        const store = work.objectStore(name);
        const request = store.getAll();
        request.onsuccess = () => {
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the old app alone wrote them
          const rows = request.result as { readonly seq: number; readonly id: string; readonly entry: OldSave }[];
          for (const row of rows) if (takes(row.entry)) store.delete(row[key]);
        };
      }
    });
  } finally {
    database.close(); // Sign Out may delete it next
  }
}

/** It moved its saves from localStorage to a database in the fall of 2026, and a browser not opened since has them there. */
function inStorage(key: string): readonly OldSave[] {
  // oxlint-disable-next-line eslint/no-restricted-globals -- only the old app's own keys have what it kept
  const held: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the old app alone wrote it
  return Array.isArray(held) ? (held as OldSave[]) : ((held as { readonly entries?: OldSave[] }).entries ?? []);
}

/** How many changes and photos signing out would lose: this teacher's changes, and everyone's photos. `reports`: the ids of
    the problem reports it would lose too, counted here so that one in both places counts once. Asked last: one may be
    moving there. */
export async function countBefore(teacher: TeacherId | null, reports: () => readonly string[]): Promise<number> {
  const [waiting, refused, photos] = await Promise.all([
    rowsOf('fv-outbox', 'q'),
    rowsOf('fv-outbox', 'dead'),
    rowsOf('fv-photo-queue', 'meta'),
  ]);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the old app alone wrote them
  const saves = ([...waiting, ...refused] as { readonly entry: OldSave }[]).map(({ entry }) => entry);
  const older = [...inStorage('fv-sync-queue-v1'), ...inStorage('fv-sync-dead-letter-v1')];
  // An old one names nobody.
  const theirs = [...saves, ...older].filter(
    each => isWork(each) && (!each.owner || !teacher || each.owner === teacher),
  );
  return new Set([...theirs.map(({ id }) => id), ...reports()]).size + photos.length;
}
