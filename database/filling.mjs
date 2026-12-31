// What makes the database: its tables in order, then its functions.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const inOrder = here =>
  ['tables', 'functions'].flatMap(folder =>
    readdirSync(join(here, folder))
      .filter(name => name.endsWith('.sql'))
      .sort()
      .map(name => join(here, folder, name)),
  );

/** Who may run a new function, as on live: nobody until it is granted, but in public the signed-in and the service role. */
export const NEW_FUNCTIONS = `alter default privileges for role postgres revoke execute on functions from public;
  alter default privileges for role postgres in schema public grant execute on functions to authenticated, service_role`;

/** It all as one piece of SQL, to go in beside today's database and touch nothing there. The student page's functions have
    today's names, so they wait in a schema of their own until the switch. @param {string} here Where this folder is. */
export const besideToday = here =>
  inOrder(here)
    .map(file =>
      readFileSync(file, 'utf8')
        .replaceAll('student_submit.', 'student_new.')
        .replace(/schema student_submit\b/g, 'schema student_new'),
    )
    .join('\n');

/** What psql is given to fill an empty one. @param {string} here Where this folder is. */
export function filling(here) {
  const files = inOrder(here).flatMap(file => ['-f', file]);
  // Supabase gives everyone signed in these rights on stored files: only the policies on them say no.
  const rights = 'grant select, insert, update, delete on storage.objects to authenticated';
  return [
    '-f',
    join(here, '../migrations/baseline/00-supabase-stubs.sql'),
    '-c',
    rights,
    '-c',
    NEW_FUNCTIONS,
    ...files,
  ];
}
