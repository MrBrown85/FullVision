// @ts-check
/*
 * The text rules of the ownership test (tests/db/definer-owners.mjs): what
 * counts as a function checking that its caller owns the rows. The test
 * itself runs on a rebuilt database in the db-rules job (npm run test:db).
 */
import { describe, it, expect } from 'vitest';
import { codeOnly, ownershipCheck, ALLOWED, HELPERS, SAMPLE } from './db/definer-owners.mjs';

const body = text => `\ndeclare\n    _uid uuid := (select auth.uid());\nbegin\n${text}\nend;\n`;

describe('the ownership test reads a function body', () => {
  it('counts a call to an ownership helper', () => {
    const r = ownershipCheck('rename', body("if not fv_owns_course(p_id) then raise exception 'no'; end if;"));
    expect(r).toEqual({ helpers: ['fv_owns_course'], byUid: false, ok: true });
  });

  it('does not count a helper named only in a comment or a message', () => {
    const src = body(
      "-- calls fv_owns_course(p_id)\n/* fv_owns_enrollment(x) */\nraise exception 'fv_owns_assessment(x)';\nupdate course set name = 'x' where id = p_id;",
    );
    expect(ownershipCheck('rename', src).ok).toBe(false);
  });

  it('does not count auth.uid() checked only for null', () => {
    const src = body(
      "if _uid is null then raise exception 'not signed in'; end if;\ndelete from note where id = p_id;",
    );
    expect(ownershipCheck('drop_note', src).ok).toBe(false);
  });

  it('does not count a teacher id compared as different from the caller', () => {
    expect(ownershipCheck('release', body('update teacher t set deleted_at = now() where t.id <> _uid;')).ok).toBe(
      false,
    );
  });

  it('counts rows scoped by teacher_id = the caller, written any of the usual ways', () => {
    for (const where of [
      'where p.teacher_id = _uid',
      'where c.teacher_id = (select auth.uid())',
      'where teacher_id = auth.uid()',
      'where (select auth.uid()) = c.teacher_id',
    ])
      expect(ownershipCheck('f', body(`delete from push_subscription p ${where};`)).byUid, where).toBe(true);
  });

  it('counts the caller inserted as teacher_id, and only in that column', () => {
    expect(
      ownershipCheck('f', body('insert into support_report (teacher_id, page) values (_uid, left(p_page, 200));')).ok,
    ).toBe(true);
    expect(
      ownershipCheck('f', body('insert into fv_idempotency (key, teacher_id, result) values (p_key, _uid, p_r);')).ok,
    ).toBe(true);
    expect(ownershipCheck('f', body('insert into note (teacher_id, body) values (p_teacher, _uid);')).ok).toBe(false);
  });

  it('never counts a helper as its own check', () => {
    const src =
      '\n    select exists (select 1 from course c where c.id = cid and c.teacher_id = (select auth.uid()));\n';
    expect(ownershipCheck('fv_owns_course', src)).toEqual({ helpers: [], byUid: true, ok: true });
    expect(ownershipCheck('fv_owns_course', ' select fv_owns_course(cid) ').ok).toBe(false);
  });

  it('blanks quoted text, doubled quotes and dollar quotes', () => {
    expect(codeOnly("a 'it''s fv_owns_course(x)' b $q$fv_owns_course(y)$q$ c")).toBe("a '' b '' c");
  });
});

describe('the ownership lists', () => {
  it('gives every allowed function a reason, keyed by its full signature', () => {
    for (const [sig, why] of Object.entries(ALLOWED)) {
      expect(sig).toMatch(/^(public|fv_private)\.\w+\(.*\)$/);
      expect(why.length).toBeGreaterThan(30);
    }
    expect(Object.keys(ALLOWED).length).toBeLessThanOrEqual(5);
  });

  it('names the four helpers the rules name', () => {
    for (const h of ['fv_owns_course', 'fv_owns_enrollment', 'fv_owns_assessment', 'fv_owns_term_rating'])
      expect(HELPERS).toHaveProperty(h);
  });

  it('samples at least ten functions across scores, comments, classes, students, bulletins and quizzes', () => {
    expect(new Set(SAMPLE.map(s => s.fn)).size).toBeGreaterThanOrEqual(10);
    for (const area of ['scores', 'comments', 'classes', 'students', 'bulletins', 'quizzes'])
      expect(
        SAMPLE.some(s => s.area === area),
        area,
      ).toBe(true);
    for (const s of SAMPLE) expect(s.sql, s.fn).toMatch(/\$\{b\.\w+\}/);
  });
});
