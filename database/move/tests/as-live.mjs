// The two databases as the live one has them once the site needs nothing of today's: both.mjs, with the functions that keep
// today's names (../../stays/).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ask } from '../../throwaway.mjs';
import { makeBoth } from './both.mjs';

const STAYS = join(import.meta.dirname, '../../stays');

export async function makeAsLive() {
  const stop = makeBoth();
  try {
    for (const name of readdirSync(STAYS).sort()) await ask(readFileSync(join(STAYS, name), 'utf8'));
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

/** Today's tables closed to everyone but their owner: nobody signed in may write to one. */
export const closeToday = () =>
  ask(`do $$ declare t regclass; begin
    for t in select oid from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace loop
      execute format('revoke insert, update, delete, truncate on %s from public, anon, authenticated, service_role', t);
    end loop; end $$`);
