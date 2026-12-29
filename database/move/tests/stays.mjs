// What a lock on today's tables needs first, and the lock as far as a teacher meets it.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ask } from '../../throwaway.mjs';

const STAYS = join(import.meta.dirname, '../../stays');

/** The functions that keep today's names and ask the new tables. */
export async function putInStays() {
  for (const name of readdirSync(STAYS).sort()) await ask(readFileSync(join(STAYS, name), 'utf8'));
}

/** Nobody signed in may write to one of today's tables. Their owner may. */
export const closeToday = () =>
  ask(`do $$ declare t regclass; begin
    for t in select oid from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace loop
      execute format('revoke insert, update, delete, truncate on %s from public, anon, authenticated, service_role', t);
    end loop; end $$`);
