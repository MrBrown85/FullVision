#!/usr/bin/env node
// Fills an empty Supabase branch for the save tests: the live structure from the repo, the made-up teacher's sign-in, and
// her class (seed.sql). real-saves.yml runs it before the tests. A branch can't fill itself: Supabase replays the live
// project's recorded migrations, and the first of them changes a table that was made by hand.
//
//   FV_SAVES_URL  FV_SAVES_KEY  FV_SAVES_PASSWORD  FV_SAVES_DB_PASSWORD   node e2e-saves/fill-branch.mjs
//
// It can't reach the live project: where.js refuses its address, and the database's own address is made from that one.
// It loads only into a database with no tables in public, all of it or none. On one it filled itself it only sees that
// the sign-in works, and stops if the repo's structure has changed since. Any other database it leaves alone. The
// address and the passwords come from the environment, go to psql the same way, and are never printed.
//
// Left out of a branch: the rules on students' files and the trigger that guards new tables. No save test uses either.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lineDifferences, splitBaseline, tablesFromSnapshot, withoutHeader } from '../scripts/db-rebuild.mjs';
import { TEACHER, whereToSave } from './where.js';

const ROOT = join(import.meta.dirname, '..');
const read = file => readFileSync(join(ROOT, file), 'utf8');
const baseline = file => read(`migrations/baseline/${file}`);
const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 16);

/** Supabase gives every new thing in public to visitors and teachers. The live project doesn't, so this doesn't. */
const LIKE_LIVE = `
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke all on tables from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from public, anon, authenticated, service_role;
`;

/** The structure, as scripts/db-rebuild.mjs loads it, less its stand-ins for what Supabase has. */
function structure() {
  const { tables, keys } = tablesFromSnapshot(read('docs/schema.generated.sql'));
  const extras = baseline('50-table-extras.sql')
    .replace(/^create policy \S+ on storage\.objects [^;]*;\n/gm, '')
    .replace(/^create event trigger [^;]*;\n/gm, '');
  return [
    LIKE_LIVE,
    ...['05-schemas.sql', '10-types.sql', '20-sequences.sql'].map(baseline),
    tables,
    baseline('30-functions.sql'),
    keys,
    baseline('40-views.sql'),
    extras,
    baseline('60-grants.sql'),
  ].join('\n');
}

/** The made-up teacher's sign-in, with the password in FV_SAVES_PASSWORD: made, or given that password. */
const SIGN_IN = `
\\getenv password FV_SAVES_PASSWORD
update auth.users set encrypted_password = extensions.crypt(:'password', extensions.gen_salt('bf')), updated_at = now()
 where email = '${TEACHER}' and encrypted_password is distinct from extensions.crypt(:'password', encrypted_password);
with made as (
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change, email_change_token_new)
    select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', '${TEACHER}',
           extensions.crypt(:'password', extensions.gen_salt('bf')), now(),
           '{"provider": "email", "providers": ["email"]}', '{"display_name": "Ms. Saves"}', now(), now(), '', '', '', ''
     where not exists (select 1 from auth.users where email = '${TEACHER}')
    returning id, email)
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select id::text, id, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), 'email', now(), now(), now()
  from made;
`;

/** What psql said went wrong. `isUnreached` when it never got as far as running anything. */
class PsqlError extends Error {
  constructor(error) {
    super(String(error.stderr || error.message).trim());
    this.isUnreached = error.status === 2;
  }
}

/** Runs SQL on the database `connection` names, in libpq's own variables. */
function runner(connection, folder) {
  let count = 0;
  // None of this computer's own database settings: they could name another one.
  const own = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^PG(?!_)/.test(name)));
  return (sql, ...args) => {
    const file = join(folder, `${++count}.sql`);
    writeFileSync(file, sql, { mode: 0o600 });
    try {
      return execFileSync(process.env.PSQL || 'psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', ...args, '-f', file], {
        env: { ...own, ...connection },
        encoding: 'utf8',
        maxBuffer: 256 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
    } catch (error) {
      throw new PsqlError(error);
    }
  };
}

/** The functions and grants are the live project's, as the baseline has them. */
function checkFilled(run) {
  const found = splitBaseline(run(read('scripts/db-baseline.sql')) + '\n');
  for (const part of ['function-md5.txt', '60-grants.sql']) {
    const { onlyA, onlyB } = lineDifferences(withoutHeader(baseline(part)), found[part]);
    const apart = [...onlyA.map(line => `  missing: ${line}`), ...onlyB.map(line => `  extra: ${line}`)];
    if (apart.length)
      throw new Error(`The branch isn’t like the live structure (${part}):\n${apart.slice(0, 20).join('\n')}`);
  }
}

/** Fills the database if it is empty, and answers with what it did. @param {Record<string, string>} connection */
export function fill(connection) {
  const folder = mkdtempSync(join(tmpdir(), 'fv-branch-'));
  const run = runner(connection, folder);
  try {
    const [all, seed] = [structure(), read('e2e-saves/seed.sql')];
    const [now, seedNow] = [hash(all), hash(seed)];
    const tables = Number(run("select count(*) from pg_tables where schemaname = 'public'"));
    const mark = run("select obj_description(to_regnamespace('fv_private'), 'pg_namespace')");
    const [, filled, seeded] = /^Filled for the save tests: (\w+) (\w+)$/.exec(mark) ?? [];
    if (tables && !filled)
      throw new Error('This database has tables that the save tests didn’t make. Nothing was changed.');
    if (tables && filled !== now)
      throw new Error(
        'The repo’s database structure has changed since the branch was filled. Reset the branch in Supabase, then run ' +
          'this again: it fills an empty one.',
      );
    if (!tables) {
      const people = Number(run(`select count(*) from auth.users where email is distinct from '${TEACHER}'`));
      if (people) throw new Error('This database has other people’s sign-ins. Nothing was changed.');
      run(`${all}\ncomment on schema fv_private is 'Filled for the save tests: ${now} none';\n`, '-1');
      checkFilled(run);
    }
    run(SIGN_IN, '-1');
    if (seeded !== seedNow) {
      run(seed);
      run(`comment on schema fv_private is 'Filled for the save tests: ${now} ${seedNow}'`);
    }
    run("notify pgrst, 'reload schema'");
    return tables ? 'The branch was filled already.' : 'Filled the branch.';
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** The ways to the branch's database, from its address alone. Supabase has two front doors in the region, and a branch
    is behind one of them; its own door has no IPv4 address, which GitHub's computers need. */
export function doorsTo(env) {
  const { isLocal, url } = whereToSave(env);
  if (isLocal) throw new Error('Set FV_SAVES_URL, FV_SAVES_KEY and FV_SAVES_PASSWORD: they name the branch.');
  if (!env.FV_SAVES_DB_PASSWORD) throw new Error('Set FV_SAVES_DB_PASSWORD: the branch’s own database password.');
  const branch = new URL(url).hostname.split('.')[0];
  return ['aws-1', 'aws-0'].map(door => ({
    PGHOST: `${door}-ca-central-1.pooler.supabase.com`,
    PGPORT: '5432',
    PGUSER: `postgres.${branch}`,
    PGDATABASE: 'postgres',
    PGPASSWORD: env.FV_SAVES_DB_PASSWORD,
    PGSSLMODE: 'require',
    PGCONNECT_TIMEOUT: '20',
  }));
}

function main() {
  const doors = doorsTo(process.env);
  for (const door of doors)
    try {
      return console.log(fill(door));
    } catch (error) {
      if (!(error instanceof PsqlError)) throw error;
      if (!error.isUnreached) {
        // The database's own words, less anything of where it is.
        const secrets = [door.PGPASSWORD, process.env.FV_SAVES_PASSWORD, door.PGHOST, door.PGUSER];
        throw new Error(secrets.reduce((said, secret) => said.replaceAll(secret, '…'), error.message));
      }
      const why = /password authentication failed/.test(error.message) ? 'the password was refused' : 'no answer there';
      console.log(`Door ${doors.indexOf(door) + 1} of ${doors.length}: ${why}.`);
    }
  throw new Error(
    'Could not sign in to the branch’s database. Check FV_SAVES_DB_PASSWORD, and that the branch is running.',
  );
}

if (process.argv[1] === import.meta.filename) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
