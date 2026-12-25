/**
 * Whose each row is on a returned pair or group piece (G5 of group work graded two ways;
 * docs/plans/graded-for-plan.md; the board "The Student Page, Whose Each Row Is", approved Dec 2 2026).
 *
 * - The server: migrations/2026120206_student_page_row_owner.sql adds student_submit._row_owner and one line to
 *   student_submit.page, and nothing else; its undo puts the live page back. The SQL's behaviour is proved on
 *   PostgreSQL by migrations/local-test/student-page-row-owner.sql.
 * - The edge function (card-routes.ts) copies row_owner.mine as lower-case uuids and nothing else of it.
 * - The page (s/row-owner.ts): "You" on a row in mine and "Your Group" on the others, under Your Feedback's rubric
 *   rows or Your Result's competencies; no labels without row_owner, or when mine names none of the piece's rows.
 * - Demo Mode (#demo-card-split, s/row-owner-demo.ts) works the field out by the server's rule (RowOwner.ownerOf),
 *   tested here against the same cases as the SQL proof.
 */
import { readFileSync } from 'node:fs';
import { appSource } from './helpers/app-source.js';
import { describe, expect, it } from 'vitest';
import { CARD_ROUTES, cardReply } from '../supabase/functions/student-submit/card-routes.ts';
import { openStudentPage } from './helpers/student-page-context.js';
import { CRITERIA, TAGS, WORK, fakeStudentSubmit, sampleCard, samplePage } from './helpers/fake-student-submit.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = new Date().toLocaleDateString('en-CA');
const R1 = '11111111-1111-4111-8111-111111111111';
const R2 = '22222222-2222-4222-8222-222222222222';
const R3 = '33333333-3333-4333-8333-333333333333';

const words = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const qa = (page, sel) => [...page.root().querySelectorAll(sel)];

describe('the migration', () => {
  const MIG = read('migrations/2026120206_student_page_row_owner.sql');
  const UNDO = read('migrations/local-test/student-page-row-owner-undo.sql');
  // 2026122402 (left_out_students) asks who a piece is not for, in page's three lists; the rest is as this file left it.
  const BASE = read('migrations/baseline/30-functions.sql').replaceAll(
    '_listed(a, _today, p_enrollment_id)',
    '_listed(a, _today)',
  );
  const fn = (sql, name) => {
    const at = sql.indexOf('CREATE OR REPLACE FUNCTION ' + name + '(');
    expect(at, name).toBeGreaterThan(-1);
    const end = sql.indexOf('$function$;', sql.indexOf('$function$', at) + 10);
    return sql.slice(at, end + '$function$;'.length);
  };
  const ADDED =
    '                       -- G5 (2026120206): on pair or group work, the rows marked for this student alone\n' +
    '                       || _row_owner(a.id, p_enrollment_id)\n';

  // 2026120507 (quiz_bundle_dropped) adds the piece's dropped points to page after this file; the baseline has both.
  const A2 =
    "\n                           -- 2026120507: a quiz piece's points dropped for everyone, as get_class_bundle sends them.\n" +
    "                           'quiz_dropped_points', (select sum(q.points) from public.quiz_question q\n" +
    '                                                    where q.assessment_id = a.id and q.archived_at is null\n' +
    "                                                      and q.for_everyone = 'dropped'),";

  it('replaces student_submit.page with the baseline’s definition, which is the live one plus one line', () => {
    const page = fn(MIG, 'student_submit.page');
    expect(fn(BASE, 'student_submit.page').split(A2)).toHaveLength(2);
    expect(page).toBe(fn(BASE, 'student_submit.page').replace(A2, ''));
    expect(page.split(ADDED)).toHaveLength(2);
    // The undo's page is exactly the live page before the file: the new one without that line.
    expect(fn(UNDO, 'student_submit.page')).toBe(page.replace(ADDED, ''));
    expect(fn(MIG, 'student_submit._row_owner')).toBe(fn(BASE, 'student_submit._row_owner'));
  });

  it('_row_owner reads only the keys that say who is linked and which rows are theirs', () => {
    const body = fn(MIG, 'student_submit._row_owner');
    const keys = [...body.matchAll(/cfg->'(\w+)'/g)].map(m => m[1]);
    expect([...new Set(keys)].sort()).toEqual(['apart', 'eachStudent', 'excludedStudents', 'gradedSeparately']);
    // The pairs or groups list is read by the mode's own key, never anything about grades.
    expect(body).toContain('a.cfg->a.list_key');
    expect(body).not.toMatch(/groupGradeAside|rubric_score|tag_score|from score|grade_return/);
    expect(body).toMatch(/STABLE SECURITY DEFINER\n SET search_path TO 'public', 'student_submit', 'pg_temp'/);
  });

  it('keeps page’s grants, refuses a page it was not written against, and grants _row_owner to no one', () => {
    expect(MIG).toContain('revoke all on function student_submit._row_owner(uuid, uuid) from public;');
    expect(MIG).not.toMatch(/grant /i);
    expect(MIG).toContain("_page not in ('0caa34be2c4c9f26f36a6776664d1bfa', 'b7a634670f440fb67b6470a2c94f8154')");
    // As this file leaves page; the baseline has 2026120507's after it, which is guarded by this md5.
    expect(read('migrations/2026120507_quiz_bundle_dropped.sql')).toContain(
      "('student_submit.page(text,uuid,text)', 'b7a634670f440fb67b6470a2c94f8154', '446c4bba14ce21ba775f453fa6b4ed34')",
    );
    expect(read('migrations/baseline/60-grants.sql')).toContain(
      'revoke all on routine student_submit._row_owner(p_assessment_id uuid, p_enrollment_id uuid) from public;',
    );
  });
});

describe('the edge function copies row_owner.mine and nothing else of it', () => {
  // Returned, with a grade: the only piece the field goes out on.
  const A = {
    id: WORK.lab,
    title: 'Jigsaw',
    tag_ids: [],
    status: null,
    returned_at: '2026-12-01T20:15:00Z',
    grade: { v: 1, value: null, modifier: 0, comment: null, tags: {}, criteria: {}, checks: [] },
  };
  const page = assessments => ({
    ok: true,
    v: 1,
    student: { enrollment_id: R3, first_name: 'Cece' },
    course: { name: 'History 12', block: 'A', grading_system: 'proficiency' },
    classes: [],
    tags: {},
    rubrics: [],
    assessments,
  });

  it('is left out where the database does not send it', () => {
    expect('row_owner' in cardReply(CARD_ROUTES.page, page([A])).assessments[0]).toBe(false);
  });

  it('copies the ids, lower-case, and drops anything else', () => {
    const out = cardReply(
      CARD_ROUTES.page,
      page([
        {
          ...A,
          row_owner: { mine: [R1, R2.toUpperCase(), 'not-a-row', 5, null], theirs: [R3], apart: { [R3]: [R3] } },
        },
      ]),
    );
    expect(out.assessments[0].row_owner).toEqual({ mine: [R1, R2] });
  });

  it('goes out only beside a grade: not on work never returned, nor while Missing or Excused', () => {
    const owner = { mine: [R1] };
    const out = cardReply(
      CARD_ROUTES.page,
      page([
        { ...A, row_owner: owner, returned_at: null, grade: null },
        // A returned_at without a grade, as the database sends a piece whose grade it holds back.
        { ...A, row_owner: owner, grade: null },
        { ...A, row_owner: owner, status: 'NS' },
        { ...A, row_owner: owner, status: 'EXC' },
        { ...A, row_owner: owner, status: 'LATE' },
      ]),
    );
    expect(out.assessments.map(a => a.row_owner || null)).toEqual([null, null, null, null, { mine: [R1] }]);
    expect(out.assessments.slice(0, 4).every(a => !('row_owner' in a))).toBe(true);
  });

  it('a value of the wrong shape is sent as no rows', () => {
    expect(cardReply(CARD_ROUTES.page, page([{ ...A, row_owner: [R1] }])).assessments[0].row_owner).toEqual({
      mine: [],
    });
    expect(cardReply(CARD_ROUTES.page, page([{ ...A, row_owner: { mine: R1 } }])).assessments[0].row_owner).toEqual({
      mine: [],
    });
  });
});

describe('RowOwner.ownerOf, the server’s rule for Demo Mode', () => {
  const E = n => 'e' + n + 'e0e0e0-0000-4000-8000-000000000000';
  const split = {
    groups: [
      [E(1), E(2), E(3)],
      [E(4), E(5), E(6)],
    ],
    eachStudent: [R1],
    apart: { [E(2)]: [R2], [E(4)]: [R3] },
    gradedSeparately: [E(3)],
    excludedStudents: [E(6)],
  };
  const of = (cfg, mode, who, scoreMode) => globalThis.RowOwner.ownerOf(cfg, mode, who, scoreMode || 'proficiency');
  const load = () => {
    if (!globalThis.RowOwner) new Function(appSource(new URL('../s/row-owner.ts', import.meta.url)))();
  };

  it('a linked member: eachStudent and their own apart rows, in order; never a group-mate’s', () => {
    load();
    expect(of(split, 'groups', E(1))).toEqual({ mine: [R1] });
    expect(of(split, 'groups', E(2))).toEqual({ mine: [R1, R2] });
    expect(of(split, 'groups', E(4))).toEqual({ mine: [R1, R3] });
    expect(of(split, 'groups', E(5))).toEqual({ mine: [R1] });
  });

  it('graded separately, excluded, Individual, points and no keys: nothing', () => {
    load();
    expect(of(split, 'groups', E(3))).toBeNull();
    expect(of(split, 'groups', E(6))).toBeNull();
    expect(of(split, 'none', E(1))).toBeNull();
    expect(of({ pairs: [[E(1), E(2)]], eachStudent: [R1] }, 'pairs', E(1), 'points')).toBeNull();
    expect(of({ pairs: [[E(1), E(2)]], eachStudent: [R1] }, 'pairs', E(1), 'complete')).toBeNull();
    expect(of({ groups: [[E(1), E(2)]] }, 'groups', E(1))).toBeNull();
    // Pairs read the pairs list, not the groups list.
    expect(of({ groups: [[E(1), E(2)]], eachStudent: [R1] }, 'pairs', E(1))).toBeNull();
  });

  it('ids in any case, sent lower-case; what is not a row id is left out', () => {
    load();
    const messy = {
      pairs: [[E(1), E(2)]],
      eachStudent: ['not-a-row', 5],
      apart: { [E(2).toUpperCase()]: [R2.toUpperCase()] },
    };
    expect(of(messy, 'pairs', E(2))).toEqual({ mine: [R2] });
    expect(of(messy, 'pairs', E(1))).toBeNull();
  });
});

// The live page through the real edge handler over a stand-in database.
async function real(reply) {
  const fn = fakeStudentSubmit({ cards: [sampleCard(TODAY, { page: reply })] });
  const page = openStudentPage();
  page.server = body => fn.handle(body);
  await page.start('#P3R8-WDK4');
  page.type('#sp-ident', '0123456');
  await page.click('[data-act="card-yes"]');
  return page;
}
async function openFeedback(page, title) {
  await page.click('[data-tab="learning"]');
  const p = page.T.viewOf(page.T.state()).work.find(w => w.title === title);
  await page.click('.sp-ml-row[data-act="feedback"][data-piece="' + p.id + '"]');
  // A piece with notes on its pages opens on Your Work; its rubric is the switch's other half.
  const tab = page.root().querySelector('[data-act="fb-rubric"]');
  if (tab && tab.getAttribute('aria-pressed') === 'false') await page.click('[data-act="fb-rubric"]');
}
// A rubric's criteria are Your Rubric's cards (s/fb-rubric.ts); the printed grid beside them shows only on a wide screen.
const crits = page =>
  qa(page, '.sp-fbr-cards .sp-fbr-card').map(c => [
    words(c.querySelector('.sp-fbr-name')),
    words(c.querySelector('.sp-fb-whose')),
  ]);
function withOwner(id, owner, change) {
  const reply = samplePage(TODAY);
  reply.assessments = reply.assessments.map(a =>
    a.id === id ? Object.assign({}, a, change || {}, owner ? { row_owner: owner } : {}) : a,
  );
  return reply;
}

describe('the student page', () => {
  it('a rubric piece: You on a row of the student’s own, Your Group on the group’s', async () => {
    const page = await real(withOwner(WORK.lab, { mine: [CRITERIA.method] }));
    await openFeedback(page, 'Cell Microscope Lab');
    expect(crits(page)).toEqual([
      ['Method', 'You'],
      ['Labelled Drawing', 'Your Group'],
    ]);
    expect(qa(page, '.sp-fbr-cards .sp-fb-whose[data-whose="you"] svg[aria-hidden="true"]')).toHaveLength(1);
  });

  it('no row_owner, or one naming none of the piece’s rows: today’s page, no labels', async () => {
    for (const owner of [null, { mine: [R1] }]) {
      const page = await real(withOwner(WORK.lab, owner));
      await openFeedback(page, 'Cell Microscope Lab');
      expect(crits(page)).toEqual([
        ['Method', ''],
        ['Labelled Drawing', ''],
      ]);
      expect(qa(page, '.sp-fb-whose')).toHaveLength(0);
    }
  });

  it('a piece scored by competency labels its competencies under Your Result', async () => {
    const level = v => ({ value: v, modifier: 0, comment: null });
    const page = await real(
      withOwner(
        WORK.energy,
        { mine: [TAGS.share] },
        {
          tag_ids: [TAGS.data, TAGS.share],
          grade: {
            v: 1,
            value: null,
            modifier: 0,
            comment: null,
            tags: { [TAGS.data]: level(4), [TAGS.share]: level(3) },
            criteria: {},
            checks: [],
          },
        },
      ),
    );
    await openFeedback(page, 'Energy Transfer Investigation');
    const rows = qa(page, '.sp-fb-row').map(r => [
      words(r.querySelector('.sp-fb-row-name'))
        .replace(words(r.querySelector('.sp-fb-whose')), '')
        .trim(),
      words(r.querySelector('.sp-fb-whose')),
    ]);
    expect(rows).toEqual([
      ['Processing and Analyzing Data', 'Your Group'],
      ['Communicating', 'You'],
    ]);
  });
});

describe('Demo Mode', () => {
  async function demo(hash) {
    const page = openStudentPage();
    await page.start(hash);
    await page.submit('form[data-form="card"]');
    page.type('#sp-ident', page.T.DEMO.number);
    await page.click('[data-act="card-yes"]');
    return page;
  }

  it('#demo-card-split: the sample pair piece says You on the notes and Your Group on the simulation', async () => {
    const page = await demo('#demo-card-split');
    await openFeedback(page, 'Jigsaw');
    expect(crits(page)).toEqual([
      ['Notes and Highlights', 'You'],
      ['Simulation', 'Your Group'],
    ]);
    expect(page.calls).toEqual([]);
  });

  it('#demo-card is as it was: no Jigsaw and no labels', async () => {
    const page = await demo('#demo-card');
    expect(page.T.viewOf(page.T.state()).work.some(w => w.title === 'Jigsaw')).toBe(false);
    await openFeedback(page, 'Cell Microscope Lab');
    expect(qa(page, '.sp-fb-whose')).toHaveLength(0);
  });
});
