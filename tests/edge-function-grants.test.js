/**
 * Who can see what: each function an edge function calls is granted to that function's own database login
 * (fv_student_submit for student-submit, fv_teacher_cards for teacher-cards), and the login may run nothing else.
 *
 * Dec 10 2026: Write Your Work made four functions and granted them to service_role alone, so the login refused every
 * revision and typed hand-in ("permission denied for function ..."). database/'s files call the schema `student_submit`;
 * on live it is `student_new` (supabase/functions/_shared/which-data.ts).
 */
import { expect, it } from 'vitest';
import { globSync, readFileSync } from 'node:fs';

const read = pattern =>
  globSync(pattern)
    .map(file => readFileSync(file, 'utf8'))
    .join('\n');
const namesIn = (text, pattern) => [...new Set([...text.matchAll(pattern)].map(([, name]) => name))].sort();

const called = server =>
  namesIn(
    read(`supabase/functions/${server}/*.ts`),
    /\bselect\s+(?:\*\s+from\s+)?\(?\s*student_(?:submit|new)\.(\w+)\s*\(/gi,
  );
const SQL = read('database/{tables,functions}/*.sql').replace(/--[^\n]*/g, '');
const granted = login =>
  namesIn(
    [...SQL.matchAll(/grant\s+execute\s+on\s+function\s+([^;]*?)\s+to\s+([^;]*)/gi)]
      .filter(([, , to]) => to.includes(login))
      .map(([, functions]) => functions)
      .join('\n'),
    /student_submit\.(\w+)\s*\(/g,
  );

/** Only the old computer app's routes ask these (teacher-original-…, sweep), and the new database has none of them. */
const OLD = /^(is_teacher|teacher_original_\w+)$/;

it.each([
  ['student-submit', 'fv_student_submit'],
  ['teacher-cards', 'fv_teacher_cards'],
])('%s calls only functions its login %s can run', (server, login) => {
  expect(called(server).length).toBeGreaterThan(0);
  expect(called(server).filter(name => !OLD.test(name) && !granted(login).includes(name))).toEqual([]);
});

it('the login that makes cards can do nothing else', () => {
  expect(granted('fv_teacher_cards')).toEqual(['issue_cards']);
});
