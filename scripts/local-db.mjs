#!/usr/bin/env node
/*
 * A copy of the database's structure on this computer, full of made-up classes. No row comes from the live database,
 * and nothing here can reach it. See docs/database-rebuild.md, "The local copy".
 *
 *   npm run local-db -- build [teachers]   a fresh one (1000 teachers unless told), replacing the last
 *   npm run local-db -- start | stop | status
 *
 * It lives in ~/FullVision-Database (FV_LOCAL_DB names another folder) and answers on 127.0.0.1:54417 only. Needs
 * PostgreSQL 17's own programs: Postgres.app's, or the folder PG_BIN names.
 */
import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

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

function status() {
  if (!existsSync(data) || !running()) return console.log('Not running.');
  const sql = `select format('%s teachers, %s classes, %s students, %s marks, %s', (select count(*) from teacher),
    (select count(*) from course), (select count(*) from student),
    (select count(*) from score) + (select count(*) from tag_score) + (select count(*) from rubric_score),
    pg_size_pretty(pg_database_size('fullvision')))`;
  console.log(psql('fullvision', '-c', sql));
  console.log(url('fullvision'));
}

const [command, count = '1000'] = process.argv.slice(2);
if (!bin) throw new Error('No PostgreSQL 17 found. Install Postgres.app, or name its folder in PG_BIN.');
if (command === 'build' && Number(count) >= 1) await build(Math.floor(Number(count)));
else if (command === 'start') (start(), status());
else if (command === 'stop') run('pg_ctl', ['-D', data, '-m', 'fast', 'stop'], { stdio: 'inherit' });
else if (command === 'status') status();
else console.log('npm run local-db -- build [teachers] | start | stop | status');
