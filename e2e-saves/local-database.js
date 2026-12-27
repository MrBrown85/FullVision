// A throwaway PostgreSQL 17 on this computer, with the live structure rebuilt from the repo (scripts/db-rebuild.mjs) and
// the save tests' class (seed.sql). Made fresh for a run, and gone after it. It needs PostgreSQL 17's programs: from
// Postgres.app, or the folder PG_BIN names. Run from the repo's root, as npm does.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { filling } from '../database/filling.mjs';
import { loginGrantsSql } from '../tests/db/login-grants.mjs';
import { IS_NEW, TEACHER } from './where.js';

const APP = 'Applications/Postgres.app/Contents/Versions/17/bin';
/** Moves with the site's own (playwright.saves.config.js), so two runs can go at once. */
const PG_PORT = (Number(process.env.PORT) || 9447) + 45000;
const url = name => `postgresql://postgres@127.0.0.1:${PG_PORT}/${name}`;

function bin() {
  const found = process.env.PG_BIN || [join(homedir(), APP), join('/', APP)].find(existsSync);
  if (!found) throw new Error('No PostgreSQL 17 found. Install Postgres.app, or name its folder in PG_BIN.');
  return found;
}
const run = (program, args, more = {}) =>
  execFileSync(join(bin(), program), args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'], ...more });

const ACCOUNT = `insert into auth.users (id, email) values (gen_random_uuid(), '${TEACHER}')`;
const sql = (...args) =>
  run('psql', [url('saves'), '-Xq', '-v', 'ON_ERROR_STOP=1', ...args], { stdio: ['ignore', 'ignore', 'inherit'] });

function fillTodays() {
  execFileSync(process.execPath, ['scripts/db-rebuild.mjs'], {
    env: { ...process.env, DATABASE_URL: url('saves'), PATH: bin() + delimiter + process.env.PATH },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  // Migrations not applied to the live database yet, in order, as tests/db/run.mjs takes them.
  for (const file of (process.env.FV_DB_TEST_APPLY || '').split(',').filter(Boolean)) sql('-f', file);
  // The student page's function has a login of its own, with only the rights the migrations gave it (student.js).
  run('psql', [url('saves'), '-Xq', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
    input: loginGrantsSql('migrations'),
    stdio: ['pipe', 'ignore', 'inherit'],
  });
  sql('-c', ACCOUNT, '-f', 'e2e-saves/seed.sql');
}

/** Today's names for what the new database holds. */
const NAMES = ['todays-names.sql', 'sent-work.sql'];

/** The new database (database/). Its class is made on the new layer (new/seed.js). */
const fillNew = () =>
  sql(...filling('database'), ...NAMES.flatMap(file => ['-f', `e2e-saves/new/${file}`]), '-c', ACCOUNT);

/** Starts one and fills it. Answers with what stops it and takes it away. */
export function makeDatabase() {
  const data = mkdtempSync(join(tmpdir(), 'fv-saves-'));
  const stop = () => {
    try {
      run('pg_ctl', ['-D', data, '-m', 'immediate', 'stop'], { stdio: 'ignore' });
    } finally {
      rmSync(data, { recursive: true, force: true });
    }
  };
  run('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C'], { stdio: 'ignore' });
  const options = `-p ${PG_PORT} -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c fsync=off`;
  try {
    run('pg_ctl', ['-D', data, '-l', join(data, 'log'), '-o', options, '-w', 'start'], { stdio: 'ignore' });
    // Sorted as the live database sorts (docs/migrations.md).
    const sorted = `locale_provider icu icu_locale 'en-US' lc_collate 'C' lc_ctype 'C'`;
    run('psql', [url('postgres'), '-Xqc', `create database saves template template0 ${sorted}`]);
    if (IS_NEW) fillNew();
    else fillTodays();
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

/** What the database refused, as it says it. */
export class Refused extends Error {
  /** @param {string} said */
  constructor(said) {
    const [, code = 'XX000', message = said] = /(?:ERROR|FATAL): {2}(\w{5}): (.*)/.exec(said) ?? [];
    super(message);
    this.code = code;
    this.details = /^DETAIL: {2}(.*)/m.exec(said)?.[1] ?? null;
    this.hint = /^HINT: {2}(.*)/m.exec(said)?.[1] ?? null;
  }
}

/** Runs SQL and answers with what it printed. @param {string} sql @returns {Promise<string>} */
export function ask(sql) {
  return new Promise((resolve, reject) => {
    const args = ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', url('saves'), '-f', '-'];
    const child = execFile(join(bin(), 'psql'), args, { maxBuffer: 256 * 1024 * 1024 }, (error, out, said) => {
      if (error) reject(new Refused(said));
      else resolve(out.trimEnd());
    });
    child.stdin?.end(sql);
  });
}

export const quoted = value => `'${String(value).replaceAll("'", "''")}'`;
