// A throwaway PostgreSQL 17 on this computer, filled from database/: its tables in order, then its functions. Gone after
// the run. It never reaches Supabase: it knows only an address on this machine.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { filling } from './filling.mjs';

const APP = 'Applications/Postgres.app/Contents/Versions/17/bin';
const PORT = Number(process.env.FV_DATABASE_PORT) || 55317;
export const url = `postgresql://postgres@127.0.0.1:${PORT}/fullvision`;

export function program(name) {
  const bin = process.env.PG_BIN || [join(homedir(), APP), join('/', APP)].find(existsSync);
  if (!bin) throw new Error('No PostgreSQL 17 found. Install Postgres.app, or name its folder in PG_BIN.');
  return join(bin, name);
}
/** What it prints on failing is part of the error. pg_ctl's server would hold a pipe open, so it writes to its log. */
const run = (name, args, more = {}) =>
  execFileSync(program(name), args, { stdio: ['ignore', 'ignore', 'pipe'], ...more });

const ADMIN = 'supabase_admin';
const asAdmin = (...statements) =>
  run('psql', [
    url.replace('postgres@', `${ADMIN}@`).replace(/fullvision$/, 'postgres'),
    '-Xq',
    '-v',
    'ON_ERROR_STOP=1',
    ...statements.flatMap(each => ['-c', each]),
  ]);

const fillNew = () =>
  run('psql', [url, '-Xq1', '-v', 'ON_ERROR_STOP=1', ...filling(import.meta.dirname)], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });

/** Starts one and fills it: with the new database, unless told how. Answers with what takes it away.
    @param {(database: { url: string, psql: string }) => void} fill */
export function makeDatabase(fill = fillNew) {
  const data = mkdtempSync(join(tmpdir(), 'fv-new-'));
  const stop = () => {
    try {
      run('pg_ctl', ['-D', data, '-m', 'immediate', 'stop']);
    } finally {
      rmSync(data, { recursive: true, force: true });
    }
  };
  run('initdb', ['-D', data, '-U', ADMIN, '-A', 'trust', '-E', 'UTF8', '--locale=C']);
  const options = `-p ${PORT} -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c fsync=off`;
  try {
    try {
      run('pg_ctl', ['-D', data, '-l', join(data, 'log'), '-o', options, '-w', 'start'], { stdio: 'ignore' });
    } catch {
      throw new Error(`PostgreSQL did not start:\n${readFileSync(join(data, 'log'), 'utf8')}`);
    }
    asAdmin('create role postgres superuser login', 'create database fullvision owner postgres');
    fill({ url, psql: program('psql') });
    // As on Supabase, where postgres owns everything and is no superuser: what it may not do there is refused here too.
    asAdmin(
      'alter role postgres nosuperuser createdb createrole bypassrls replication',
      'grant set on parameter session_replication_role to postgres',
      // The ones it may act as: Supabase's four, and those our own files make, which the tests stand in for.
      `do $$ declare r name; begin
        for r in select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role', 'authenticator') or starts_with(rolname, 'fv_') loop
          execute format('grant %I to postgres with admin option', r);
        end loop; end $$`,
    );
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

/** Runs SQL as the database's owner, who is no superuser, and answers with what it printed. `login`: as another. @returns {Promise<string>} */
export function ask(sql, login = 'postgres') {
  return new Promise((resolve, reject) => {
    const args = [
      url.replace('postgres@', `${login}@`),
      '-XqAt',
      '-v',
      'ON_ERROR_STOP=1',
      '-v',
      'VERBOSITY=verbose',
      '-f',
      '-',
    ];
    const child = execFile(program('psql'), args, { maxBuffer: 64 * 1024 * 1024 }, (error, out, said) => {
      if (error) reject(new Error(said.trim() || error.message));
      else resolve(out.trimEnd());
    });
    child.stdin?.end(sql);
  });
}

export const quoted = value => (value === null ? 'null' : `'${String(value).replaceAll("'", "''")}'`);

/** Runs one statement as a signed-in person, or a visitor for null, in a transaction of its own, as the API does. */
export const askAs = (person, statement) => {
  const claims = JSON.stringify(person ? { sub: person, role: 'authenticated' } : { role: 'anon' });
  return ask(`begin;
    select set_config('request.jwt.claims', ${quoted(claims)}, true) \\g /dev/null
    set local role ${person ? 'authenticated' : 'anon'};
    ${statement};
    commit;`);
};
