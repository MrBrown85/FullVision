// A throwaway PostgreSQL 17 on this computer, filled from database/: its tables in order, then its functions. Gone after
// the run. It never reaches Supabase: it knows only an address on this machine.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const APP = 'Applications/Postgres.app/Contents/Versions/17/bin';
const HERE = import.meta.dirname;
const STUBS = join(HERE, '../migrations/baseline/00-supabase-stubs.sql');
const PORT = Number(process.env.FV_DATABASE_PORT) || 55317;
const url = `postgresql://postgres@127.0.0.1:${PORT}/fullvision`;

function program(name) {
  const bin = process.env.PG_BIN || [join(homedir(), APP), join('/', APP)].find(existsSync);
  if (!bin) throw new Error('No PostgreSQL 17 found. Install Postgres.app, or name its folder in PG_BIN.');
  return join(bin, name);
}
/** What it prints on failing is part of the error. pg_ctl's server would hold a pipe open, so it writes to its log. */
const run = (name, args, more = {}) =>
  execFileSync(program(name), args, { stdio: ['ignore', 'ignore', 'pipe'], ...more });

/** The files that make the database, in order. */
export const parts = () =>
  ['tables', 'functions'].flatMap(folder =>
    readdirSync(join(HERE, folder))
      .filter(name => name.endsWith('.sql'))
      .sort()
      .map(name => join(HERE, folder, name)),
  );

/** Starts one and fills it. Answers with what takes it away. */
export function makeDatabase() {
  const data = mkdtempSync(join(tmpdir(), 'fv-new-'));
  const stop = () => {
    try {
      run('pg_ctl', ['-D', data, '-m', 'immediate', 'stop']);
    } finally {
      rmSync(data, { recursive: true, force: true });
    }
  };
  run('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C']);
  const options = `-p ${PORT} -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c fsync=off`;
  try {
    try {
      run('pg_ctl', ['-D', data, '-l', join(data, 'log'), '-o', options, '-w', 'start'], { stdio: 'ignore' });
    } catch {
      throw new Error(`PostgreSQL did not start:\n${readFileSync(join(data, 'log'), 'utf8')}`);
    }
    run('createdb', ['-h', '127.0.0.1', '-p', String(PORT), '-U', 'postgres', 'fullvision']);
    // Supabase gives everyone signed in these rights on stored files: only the policies on them say no.
    const rights = 'grant select, insert, update, delete on storage.objects to authenticated';
    const files = ['-f', STUBS, '-c', rights, ...parts().flatMap(file => ['-f', file])];
    run('psql', [url, '-Xq1', '-v', 'ON_ERROR_STOP=1', ...files], { stdio: ['ignore', 'ignore', 'inherit'] });
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

/** Runs SQL as the database's own superuser and answers with what it printed. @returns {Promise<string>} */
export function ask(sql) {
  return new Promise((resolve, reject) => {
    const args = [url, '-XqAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-f', '-'];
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
