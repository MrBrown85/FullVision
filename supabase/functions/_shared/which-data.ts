// Which database a card opens: today's, or the new one beside it (database/), whose functions have the same names and wait in a
// schema of their own. The secret FV_DATA says: "new" is the new one, and anything else, or none, is today's. It is read as the
// function starts, so the switch, and going back, is that one secret and no deploy.
import type { Store } from './storage-rest.ts';
import { workStore } from './work-store.ts';

const TODAYS = 'student_submit';
const NEW = 'student_new';

interface Database {
  call(text: string, params: unknown[]): Promise<unknown>;
}

/** The database and the stored files a student's page is served from. */
export function dataOf<D extends Database>(
  which: string | undefined,
  db: D,
  store: Store | null,
): { db: D; store: Store | null } {
  if (which !== 'new') return { db, store };
  const call = (text: string, params: unknown[]) => db.call(text.replaceAll(`${TODAYS}.`, `${NEW}.`), params);
  const storedAs = (names: readonly string[]) => call(`select ${NEW}.stored_as($1::text[]) as r`, [names]);
  return { db: { ...db, call }, store: store && workStore(store, storedAs as Parameters<typeof workStore>[1]) };
}
