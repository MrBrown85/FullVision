// The database a card opens (database/): a route's statement names the old functions, and the new ones have the same names in
// a schema of their own.
import type { Store } from './storage-rest.ts';
import { workStore } from './work-store.ts';

const OLD = 'student_submit';
const NEW = 'student_new';

interface Database {
  call(text: string, params: unknown[]): Promise<unknown>;
}

/** The database and the stored files a student's page is served from. `before`: the old ones. What is deleted there is
 * still to be taken out of storage. */
export function dataOf<D extends Database>(
  db: D,
  store: Store | null,
): { db: D; store: Store | null; before: { db: D; store: Store | null } } {
  const call = (text: string, params: unknown[]) => db.call(text.replaceAll(`${OLD}.`, `${NEW}.`), params);
  const storedAs = (names: readonly string[]) => call(`select ${NEW}.stored_as($1::text[]) as r`, [names]);
  const files = store && workStore(store, storedAs as Parameters<typeof workStore>[1]);
  return { db: { ...db, call }, store: files, before: { db, store } };
}
