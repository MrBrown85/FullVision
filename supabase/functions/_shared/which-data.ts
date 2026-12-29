// Which database a card opens: today's, or the new one beside it (database/), whose functions have the same names and wait in a
// schema of their own. The secret FV_DATA says: "new" is the new one, and anything else, or none, is today's. It is read as the
// function starts, so the switch, and going back, is that one secret and no deploy.
import type { Store } from './storage-rest.ts';
import type { dbLogin } from './db-login.ts';
import { workStore } from './work-store.ts';

const TODAYS = 'student_submit';
const NEW = 'student_new';

export const isNewData = (which: string | undefined): boolean => which === 'new';

interface Database {
  call(text: string, params: unknown[]): Promise<unknown>;
}

/** The database and the stored files a student's page is served from. `before`: today's, once it isn't they. What is
 * deleted there is still to be taken out of storage. */
export function dataOf<D extends Database>(
  which: string | undefined,
  db: D,
  store: Store | null,
): { db: D; store: Store | null; before?: { db: D; store: Store | null } } {
  if (!isNewData(which)) return { db, store };
  const call = (text: string, params: unknown[]) => db.call(text.replaceAll(`${TODAYS}.`, `${NEW}.`), params);
  const storedAs = (names: readonly string[]) => call(`select ${NEW}.stored_as($1::text[]) as r`, [names]);
  const files = store && workStore(store, storedAs as Parameters<typeof workStore>[1]);
  return { db: { ...db, call }, store: files, before: { db, store } };
}

/** Where the cards' own server has cards made on the new database, as its own statement does on today's. */
export const newCards = (sql: ReturnType<typeof dbLogin>) => ({
  async issue(teacherId: string, classId: string, items: unknown[], keyId: string, requestId: string) {
    const [row] = await sql()`
        select student_new.issue_cards(
          ${teacherId}::uuid, ${classId}::uuid, ${sql().json(items)}::jsonb, ${keyId}::text, ${requestId}::uuid) as r`;
    return row.r;
  },
});
