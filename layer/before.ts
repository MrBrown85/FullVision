// What the app before Dec 29 2026 had yet to send from this browser. Nothing sends it now, and it stays where it is. Sign
// Out deletes it with everything else on this device, so it is counted first, to be warned of. The iPhone app keeps it
// elsewhere (app/before.ts).
import type { TeacherId } from './ids.ts';

/** A save, or what held one, as that app kept it. */
interface Kept {
  readonly id: string;
  readonly owner?: string | null;
}

/** What is in one store of a database, and [] where there is no such database: looking for it must not make it. */
async function rowsOf(name: string, store: string): Promise<readonly unknown[]> {
  // oxlint-disable-next-line eslint/no-restricted-globals -- only the old app's own databases have what it kept
  const databases = indexedDB;
  if (!(await databases.databases()).some(each => each.name === name)) return [];
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = databases.open(name);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error(`${name} could not be opened`));
  });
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

/** It moved its saves from localStorage to a database in the fall of 2026, and a browser not opened since has them there. */
function inStorage(key: string): readonly Kept[] {
  // oxlint-disable-next-line eslint/no-restricted-globals -- only the old app's own keys have what it kept
  const held: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the old app alone wrote it
  return Array.isArray(held) ? (held as Kept[]) : ((held as { readonly entries?: Kept[] }).entries ?? []);
}

/** How many changes and photos signing out would lose: this teacher's changes, and everyone's photos. */
export async function countBefore(teacher: TeacherId | null): Promise<number> {
  const [waiting, refused, photos] = await Promise.all([
    rowsOf('fv-outbox', 'q'),
    rowsOf('fv-outbox', 'dead'),
    rowsOf('fv-photo-queue', 'meta'),
  ]);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the old app alone wrote them
  const saves = ([...waiting, ...refused] as { readonly entry: Kept }[]).map(({ entry }) => entry);
  const older = [...inStorage('fv-sync-queue-v1'), ...inStorage('fv-sync-dead-letter-v1')];
  // An old one names nobody.
  const theirs = [...saves, ...older].filter(({ owner }) => !owner || !teacher || owner === teacher);
  return new Set(theirs.map(({ id }) => id)).size + photos.length;
}
