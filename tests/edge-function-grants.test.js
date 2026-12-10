/**
 * Every student_submit function an edge function calls must be granted, in
 * every signature live has, to that function's own database login
 * (fv_student_submit for student-submit, fv_teacher_cards for teacher-cards).
 *
 * Dec 10 2026: Write Your Work (2026112702) created revision_start (a new
 * eight-argument form), writing, writing_save and writing_start and granted
 * them to service_role only, so the login refused every revision and typed
 * hand-in ("permission denied for function ..."). The baseline cannot show
 * this (it has no such roles), so the current signatures come from the
 * baseline's grants and the login's grants are read from the migrations:
 * an explicit `grant execute ... to <login>`, the signature lists a loop
 * grants, or what 2026112402's loop found. A new function: grant it in its
 * migration to the login, where it exists (docs/migrations.md).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = join(root, 'migrations');
const FIRST_LOGINS = '2026112402_edge_function_logins.sql';
const strip = s => s.replace(/--[^\n]*/g, '');
const TYPE = {
  int: 'integer',
  int4: 'integer',
  int8: 'bigint',
  bool: 'boolean',
  timestamptz: 'timestamp with time zone',
};
const SIG = /student_submit\.(\w+)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g;

/* "p_x text, p_y integer default 1" or "text, integer" -> ['text', 'integer'] */
function types(args) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of args + ',') {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      let t = cur
        .trim()
        .replace(/\s+default\s+[\s\S]*$/i, '')
        .replace(/^(in|inout)\s+/i, '');
      t = t
        .replace(/^p_\w+\s+/, '')
        .replace(/\s+/g, ' ')
        .toLowerCase();
      if (t) out.push(TYPE[t] || t);
      cur = '';
    } else cur += ch;
  }
  return out;
}
/* Every student_submit.name(args) in a text, as 'name(type,type)'. */
const sigs = text => [...text.matchAll(SIG)].map(m => m[1] + '(' + types(m[2]).join(',') + ')');
const nameOf = sig => sig.slice(0, sig.indexOf('('));

function callsIn(dir) {
  const names = new Set();
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.ts')) continue;
    const text = readFileSync(join(dir, f), 'utf8');
    for (const m of text.matchAll(/\bselect\s+(?:\*\s+from\s+)?\(?\s*student_submit\.(\w+)\s*\(/gi)) names.add(m[1]);
  }
  return names;
}

/* The signatures live has now: the baseline's service_role grants. */
function currentSigs() {
  const text = readFileSync(join(root, 'migrations/baseline/60-grants.sql'), 'utf8');
  const lines = text.split('\n').filter(l => /^grant execute on routine student_submit\./.test(l));
  return new Set(lines.flatMap(l => sigs(l.replace(/\) to service_role;$/, ')'))));
}

/* Signatures granted to a login: explicit grants, the lists a file's loop grants, and what 2026112402's loop
   found (every signature of its listed names that a migration up to it created). */
function grantedTo(login, files) {
  const got = new Set();
  for (const f of files) {
    const sql = strip(readFileSync(join(migrationsDir, f), 'utf8'));
    for (const m of sql.matchAll(/grant\s+execute\s+on\s+(?:function|routine)\s+([^;]*?)\s+to\s+([^;]*)/gi)) {
      if (new RegExp('\\b' + login + '\\b').test(m[2])) sigs(m[1]).forEach(s => got.add(s));
    }
    if (new RegExp("execute format\\('grant execute on function %s to " + login).test(sql)) {
      for (const m of sql.matchAll(/'(student_submit\.\w+\([^')]*\))'/g)) sigs(m[1]).forEach(s => got.add(s));
    }
  }
  const first = strip(readFileSync(join(migrationsDir, FIRST_LOGINS), 'utf8'));
  const arr = login === 'fv_student_submit' ? '_student' : '_teacher';
  const list = first.match(new RegExp(arr + '\\s+text\\[\\]\\s*:=\\s*array\\[([\\s\\S]*?)\\]'))[1];
  const listed = new Set([...list.matchAll(/'(\w+)'/g)].map(m => m[1]));
  for (const f of files.filter(x => x <= FIRST_LOGINS)) {
    const sql = strip(readFileSync(join(migrationsDir, f), 'utf8'));
    for (const m of sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(student_submit\.\w+\s*\([^)]*\))/gi)) {
      const [s] = sigs(m[1]);
      if (listed.has(nameOf(s))) got.add(s);
    }
  }
  return got;
}

/* Called functions with a current signature the login cannot run. */
function ungranted(dir, login, files) {
  const calls = callsIn(join(root, 'supabase/functions', dir));
  expect(calls.size).toBeGreaterThan(0);
  const granted = grantedTo(login, files);
  return [...currentSigs()].filter(s => calls.has(nameOf(s)) && !granted.has(s)).sort();
}

const files = readdirSync(migrationsDir)
  .filter(f => /^\d+_.*\.sql$/.test(f))
  .sort();

describe('edge function logins can run what the edge functions call', () => {
  for (const [dir, login] of [
    ['student-submit', 'fv_student_submit'],
    ['teacher-cards', 'fv_teacher_cards'],
  ]) {
    it(dir + ' calls only functions granted to ' + login, () => {
      expect(ungranted(dir, login, files)).toEqual([]);
    });
  }

  it('would have failed on the Dec 10 mistake (the four writing grants missing)', () => {
    const without = files.filter(f => !f.includes('writing_revision_grants'));
    expect(ungranted('student-submit', 'fv_student_submit', without).map(nameOf)).toEqual([
      'revision_start',
      'writing',
      'writing_save',
      'writing_start',
    ]);
  });
});
