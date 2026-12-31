#!/usr/bin/env node
/* Fails when the client calls an RPC the live database doesn't have, so every call to it fails (custom-tag deletes failed
 * this way for five months). What database/ says is checked against live by scripts/fv-drift.mjs.
 *
 * Usage: DATABASE_URL=postgresql://… node scripts/check-db-drift.mjs
 *
 * DATABASE_URL should log in as the read-only fv_schema_reader role (database/old/README.md). Needs psql on PATH. */
import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { execFileSync } from 'child_process';
import { join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { isCodeFile } from './source-code.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const CLIENT_SOURCES = ['shared', 'data-api', 'teacher-mobile'];

/* RPC names a source file calls: ask('x', …) (data-api/session.ts) and sb.rpc('x', …), quote on the same line or the next.
   Every name the database has is in snake case, so another file's ask('run') is none. */
export function extractRpcNames(source) {
  const names = new Set();
  const re =
    /(?:\.rpc\(\s*'([a-z][a-z0-9_]*)'|\bawait ask\(\s*'([a-z]+_[a-z0-9_]*|me|exchange)'|\bask\(\s*'([a-z]+_[a-z0-9_]*)')/g;
  let m;
  while ((m = re.exec(source))) names.add(m[1] ?? m[2] ?? m[3]);
  return names;
}

export function findDrift({ calledRpcs, liveFunctions }) {
  const functions = new Set(liveFunctions);
  return { missingRpcs: [...calledRpcs].filter(name => !functions.has(name)).sort() };
}

function sourceFiles(entry) {
  const full = join(root, entry);
  if (!existsSync(full)) return [];
  if (statSync(full).isFile()) return [full];
  return readdirSync(full)
    .filter(f => isCodeFile(f))
    .map(f => join(full, f));
}

function query(url, sql) {
  const out = execFileSync('psql', [url, '-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
    encoding: 'utf-8',
  });
  return out.split('\n').filter(Boolean);
}

function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is not set.');
    process.exit(2);
  }
  const calledRpcs = new Set();
  CLIENT_SOURCES.flatMap(sourceFiles).forEach(file => {
    extractRpcNames(readFileSync(file, 'utf-8')).forEach(name => calledRpcs.add(name));
  });
  const liveFunctions = query(
    url,
    "select distinct p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'",
  );

  const { missingRpcs } = findDrift({ calledRpcs, liveFunctions });

  console.log('Checked ' + calledRpcs.size + ' RPCs the client calls.');
  if (missingRpcs.length) {
    console.error('\nThe client calls RPCs the database does not have:\n  ' + missingRpcs.join('\n  '));
    process.exit(1);
  }
  console.log('No drift.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
