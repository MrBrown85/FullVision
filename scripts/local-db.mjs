#!/usr/bin/env node
/*
 * A copy of the database's structure on this computer, full of made-up classes. No row comes from the live database,
 * and nothing here can reach it. See docs/database-rebuild.md, "The local copy".
 *
 *   npm run local-db -- build [teachers]   a fresh one (1000 teachers unless told), replacing the last
 *   npm run local-db -- load               teachers opening classes and entering marks, 10, 40 and 100 at once
 *                                          (--max-open-ms N, --max-mark-ms N: fail if a middle time is over N)
 *   npm run local-db -- start | stop | status
 *
 * It lives in ~/FullVision-Database (FV_LOCAL_DB names another folder) and answers on 127.0.0.1:54417 only. Needs
 * PostgreSQL 17's own programs: Postgres.app's, or the folder PG_BIN names.
 */
import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const home = process.env.FV_LOCAL_DB || join(homedir(), 'FullVision-Database');
const data = join(home, 'data');
const APP = 'Applications/Postgres.app/Contents/Versions/17/bin';
const bin = process.env.PG_BIN || [join(homedir(), APP), join('/', APP)].find(existsSync);
const PORT = 54417;
const url = name => `postgresql://postgres@127.0.0.1:${PORT}/${name}`;
const COPIERS = 4;
const AT_ONCE = 10;

const SETTINGS = `
# FullVision's local copy: this computer only
listen_addresses = '127.0.0.1'
port = ${PORT}
unix_socket_directories = ''
shared_buffers = 1GB
effective_cache_size = 6GB
maintenance_work_mem = 512MB
max_wal_size = 1GB
min_wal_size = 80MB
shared_preload_libraries = 'pg_stat_statements'
`;

const run = (program, args, options = {}) =>
  execFileSync(join(bin, program), args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...options });
const psqlArgs = (name, args) => ['-XqAt', '-v', 'ON_ERROR_STOP=1', url(name), ...args];
const psql = (name, ...args) => run('psql', psqlArgs(name, args)).trim();
const file = name => join(root, 'scripts/local-db', name);

function running() {
  try {
    run('pg_ctl', ['-D', data, 'status'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function start() {
  if (!existsSync(data)) {
    mkdirSync(home, { recursive: true });
    run('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=en_US.UTF-8']);
    appendFileSync(join(data, 'postgresql.conf'), SETTINGS);
  }
  if (!running()) run('pg_ctl', ['-D', data, '-l', join(home, 'server.log'), '-w', 'start'], { stdio: 'ignore' });
}

async function copyTeachers(count) {
  const batches = [];
  for (let from = 1; from < count; from += AT_ONCE) batches.push([from, Math.min(from + AT_ONCE, count) - 1]);
  const copier = async () => {
    for (let b = batches.shift(); b; b = batches.shift()) {
      const args = psqlArgs('fullvision', ['-c', `select local_db.copy_teacher(${b[0]}, ${b[1]})`]);
      await promisify(execFile)(join(bin, 'psql'), args);
    }
  };
  await Promise.all(Array.from({ length: COPIERS }, copier));
}

async function build(count) {
  start();
  psql('postgres', '-c', 'drop database if exists fullvision with (force)');
  // Sorted as the live database sorts (docs/migrations.md).
  const sorted = `locale_provider icu icu_locale 'en-US' lc_collate 'en_US.UTF-8' lc_ctype 'en_US.UTF-8'`;
  psql('postgres', '-c', `create database fullvision template template0 ${sorted}`);
  console.log('Building the structure and checking it against the repo');
  execFileSync(process.execPath, [join(root, 'scripts/db-rebuild.mjs'), '--check'], {
    env: { ...process.env, DATABASE_URL: url('fullvision'), PATH: bin + delimiter + process.env.PATH },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  console.log(`Making ${count} teachers`);
  psql('fullvision', '-f', file('first-teacher.sql'), '-c', 'analyze');
  psql('fullvision', '-f', file('copy-teacher.sql'), '-c', 'select local_db.keep_first()');
  await copyTeachers(count);
  psql('fullvision', '-c', 'vacuum analyze', '-c', 'create extension if not exists pg_stat_statements');
  const broken = psql('fullvision', '-c', 'select * from local_db.broken_links()');
  if (broken) throw new Error('Rows that point at nothing:\n' + broken);
  status();
}

/** Every function once, as one teacher, undone after: the ones that read other teachers' rows one by one. */
function tryEach() {
  psql('fullvision', '-f', file('try-each.sql'));
  const [ran, ...wide] = psql(
    'fullvision',
    '-c',
    `create temp table tried as select t.* from (select id from teacher order by id limit 1) x, local_db.try_each(x.id) t`,
    '-c',
    `select format('%s functions, %s ran', count(*), count(*) filter (where said = '')) from tried`,
    '-c',
    `select format('  %s read %s rows (%s)', fn, scanned, tables) from tried where scanned > 3000 order by scanned desc`,
  ).split('\n');
  console.log(
    [ran, wide.length ? 'Reading past their own teacher:' : 'None reads past its own teacher.', ...wide].join('\n'),
  );
}

const LOAD = [
  { name: 'open a class', file: 'load/open-class.sql', share: 1, limit: 'max-open-ms' },
  { name: 'save a mark', file: 'load/save-mark.sql', share: 20, limit: 'max-mark-ms' },
];
const LOAD_SECONDS = 10;

/** `teachers` at once, each going straight on to the next thing. Answers what took too long. */
function busy(teachers, classes, limits) {
  const slow = [];
  const logs = mkdtempSync(join(tmpdir(), 'fv-load-'));
  const scripts = LOAD.flatMap(work => ['-f', `${file(work.file)}@${work.share}`]);
  const args = ['-n', '-c', teachers, '-j', 6, '-T', LOAD_SECONDS, '-D', `classes=${classes}`, '-l', ...scripts];
  run('pgbench', [...args, url('fullvision')].map(String), { cwd: logs });
  // Each line: who, which turn, how long in microseconds, which script.
  const lines = readdirSync(logs).flatMap(name => readFileSync(join(logs, name), 'utf8').trim().split('\n'));
  rmSync(logs, { recursive: true });
  const done = lines.map(line => line.split(' '));
  if (done.some(([, , took]) => took === 'failed')) throw new Error('Some work failed.');
  for (const [i, work] of LOAD.entries()) {
    const took = done.filter(line => Number(line[3]) === i).map(line => Number(line[2]) / 1000);
    took.sort((a, b) => a - b);
    const at = share => took[Math.floor(took.length * share)].toFixed(0).padStart(4);
    const each = Math.round(took.length / LOAD_SECONDS);
    console.log(
      `${String(teachers).padStart(4)} at once, ${work.name}: middle${at(0.5)} ms, slowest 1 in 20${at(0.95)} ms, ${each} a second`,
    );
    if (Number(at(0.5)) > limits[work.limit])
      slow.push(`${teachers} at once, ${work.name}: over ${limits[work.limit]} ms`);
  }
  return slow;
}

function load(limits) {
  start();
  tryEach();
  psql('fullvision', '-f', file('load/busy.sql'));
  const classes = psql('fullvision', '-c', 'select count(*) from local_db.busy');
  const slow = [10, 40, 100].flatMap(teachers => busy(teachers, classes, limits));
  if (slow.length) throw new Error('Too slow:\n' + slow.join('\n'));
}

function status() {
  if (!existsSync(data) || !running()) return console.log('Not running.');
  const sql = `select format('%s teachers, %s classes, %s students, %s marks, %s', (select count(*) from teacher),
    (select count(*) from course), (select count(*) from student),
    (select count(*) from score) + (select count(*) from tag_score) + (select count(*) from rubric_score),
    pg_size_pretty(pg_database_size('fullvision')))`;
  console.log(psql('fullvision', '-c', sql));
  console.log(url('fullvision'));
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { 'max-open-ms': { type: 'string' }, 'max-mark-ms': { type: 'string' } },
});
const [command, count = '1000'] = positionals;
if (!bin) throw new Error('No PostgreSQL 17 found. Install Postgres.app, or name its folder in PG_BIN.');
if (command === 'build' && Number(count) >= 1) await build(Math.floor(Number(count)));
else if (command === 'load') load(values);
else if (command === 'start') (start(), status());
else if (command === 'stop') run('pg_ctl', ['-D', data, '-m', 'fast', 'stop'], { stdio: 'inherit' });
else if (command === 'status') status();
else console.log('npm run local-db -- build [teachers] | load | start | stop | status');
