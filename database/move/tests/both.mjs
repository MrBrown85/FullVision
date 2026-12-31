// Today's database with the new one beside it, as the live one will be, and made-up classes on today's side.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { besideToday, NEW_FUNCTIONS } from '../../filling.mjs';
import { ask, makeDatabase } from '../../throwaway.mjs';

const ROOT = join(import.meta.dirname, '../../..');
const TEACHER = '00000000-0000-4000-8000-00000000000a';

/** Today's structure, whole, as text: tables, functions, rules and rights. */
export const TODAY_IS = readFileSync(join(ROOT, 'scripts/schema-snapshot.sql'), 'utf8');
export const undoBeside = () => ask(readFileSync(join(ROOT, 'database/beside-undo.sql'), 'utf8'));

/** `first`: run while only today's is there. */
export function makeBoth(first = () => {}) {
  return makeDatabase(({ url, psql }) => {
    const env = { ...process.env, DATABASE_URL: url, PSQL: psql };
    execFileSync(process.execPath, [join(ROOT, 'scripts/db-rebuild.mjs')], {
      cwd: ROOT,
      env,
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    first(text => execFileSync(psql, [url, '-XqAt', '-f', '-'], { input: text, encoding: 'utf8', maxBuffer: 1e9 }));
    const move = readdirSync(join(ROOT, 'database/move'))
      .filter(name => name.endsWith('.sql'))
      .sort();
    const files = ['tests/db/helpers.sql', 'tests/db/seed.sql', ...move.map(name => `database/move/${name}`)];
    const more = ['made-class.sql', 'wide-class.sql'].map(name => `database/move/tests/${name}`);
    const sql = (args, input) =>
      execFileSync(psql, [url, '-Xq1', '-v', 'ON_ERROR_STOP=1', ...args], {
        cwd: ROOT,
        input,
        stdio: ['pipe', 'ignore', 'pipe'],
      });
    sql(['-c', NEW_FUNCTIONS, '-f', '-'], besideToday(join(ROOT, 'database')));
    sql([...files, ...more].flatMap(file => ['-f', file]));
  });
}

/** One class with something of everything, and three bigger ones. Answers with their ids. */
export async function makeClasses() {
  await ask(`create table rls_test.made as select rls_test.seed('${TEACHER}', 'teacher@example.test', 'Alpha') as ids;
    reset role;
    select rls_test.fill(ids) from rls_test.made;
    create table rls_test.classes as select (ids->>'course')::uuid as id from rls_test.made
      union all select rls_test.wide('${TEACHER}', n) from generate_series(1, 3) n;
    select rls_test.store(id) from rls_test.classes;`);
  return (await ask('select id from rls_test.classes')).split('\n');
}
