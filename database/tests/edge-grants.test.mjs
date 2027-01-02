// Who can do what: each edge function signs in to the database as a login of its own, which can run every function it calls and
// no teacher's or student's sign-in can. On Dec 10 2026 four new functions were granted to no login, and every typed hand-in was
// refused.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { ask, makeDatabase } from '../throwaway.mjs';

/** Called by routes only the old computer app used, and not made in the new database. */
const NOT_MADE = [
  'is_teacher',
  'teacher_original_finish',
  'teacher_original_link',
  'teacher_original_start',
  'teacher_original_where',
];

let stop = () => {};
before(() => {
  stop = makeDatabase();
});
after(() => stop());

/** The database's functions its own files call. The live schema is `student_new`, and `student_submit` here (filling.mjs). */
function callsIn(folder) {
  const here = join('supabase/functions', folder);
  const code = readdirSync(here).filter(name => name.endsWith('.ts'));
  const called = code.flatMap(name => [
    ...readFileSync(join(here, name), 'utf8').matchAll(/\bselect student_(?:submit|new)\.(\w+)\(/g),
  ]);
  return [...new Set(called.map(([, name]) => name))].filter(name => !NOT_MADE.includes(name)).sort();
}
/** The functions that this login can run: every form of each, or it is left out. */
const runs = async login =>
  JSON.parse(
    await ask(`select coalesce(jsonb_agg(name order by name), '[]') from (
        select proname as name from pg_proc where pronamespace = 'student_submit'::regnamespace
        group by proname having bool_and(has_function_privilege('${login}', oid, 'execute'))) as whole`),
  );
const cannot = (names, can) => names.filter(name => !can.includes(name));

test('a student’s page can run every function it calls, and not make a card', async () => {
  const calls = callsIn('student-submit');
  const can = await runs('fv_student_submit');
  assert.ok(calls.length > 50);
  assert.deepEqual(cannot(calls, can), []);
  assert.ok(!can.includes('issue_cards'));
});

test('the functions that make cards and look after Apple sign-ins can run theirs and nothing of a student’s', async () => {
  const [cards, apple] = [callsIn('teacher-cards'), callsIn('apple-sign-in')];
  assert.deepEqual(cards, ['issue_cards']);
  assert.deepEqual(apple, ['apple_batch', 'apple_done', 'apple_keep']);
  assert.deepEqual(await runs('fv_teacher_cards'), [...apple, ...cards].sort());
});

test('nobody signed in, and nobody signed out, can run any of them', async () => {
  const open = await ask(`select coalesce(string_agg(r.rolname || ' ' || p.proname, ', '), 'none')
     from pg_proc p, pg_roles r where p.pronamespace = 'student_submit'::regnamespace
       and r.rolname in ('anon', 'authenticated') and has_schema_privilege(r.rolname, p.pronamespace, 'usage')
       and has_function_privilege(r.rolname, p.oid, 'execute')`);
  assert.equal(open, 'none');
});
