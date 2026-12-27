// What makes the database: its tables in order, then its functions.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

/** What psql is given to fill an empty one. @param {string} here Where this folder is. */
export function filling(here) {
  const files = ['tables', 'functions'].flatMap(folder =>
    readdirSync(join(here, folder))
      .filter(name => name.endsWith('.sql'))
      .sort()
      .flatMap(name => ['-f', join(here, folder, name)]),
  );
  // Supabase gives everyone signed in these rights on stored files: only the policies on them say no.
  const rights = 'grant select, insert, update, delete on storage.objects to authenticated';
  return ['-f', join(here, '../migrations/baseline/00-supabase-stubs.sql'), '-c', rights, ...files];
}
