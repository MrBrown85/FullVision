import { test, expect } from '@playwright/test';
import { signIn, recycleSession, signOut } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName } from '../helpers/course.js';

/**
 * Term questionnaires and reflections — the ones a teacher turns on for a
 * class (Reflections, and the Term Questionnaire's own forms). Production
 * write path is window.Questionnaires (shared/questionnaires.js): saveCustom
 * and save → upsert_questionnaire, turnOn (creates from a template, or
 * turns an existing one on), setOn → set_questionnaire_on, remove →
 * delete_questionnaire. The teacher reads them back through
 * list_course_questionnaires, the same list the screen loads.
 *
 * Server rules these tests read back (migrations/20261025_questionnaires_tables_and_functions.sql):
 * a save with questions replaces the whole list in order, a save with
 * questions null keeps them, a new one from a template copies the
 * template's questions, and delete_questionnaire refuses one anyone has
 * answered (not tested here: it needs a student's answer first).
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Questionnaires — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  /** A class, with the questionnaires loaded as the Reflections screen loads them. */
  async function setup(page, suffix) {
    const cid = await createTestCourse(page, makeCourseName(`qn-${suffix}`));
    await load(page, cid);
    return cid;
  }

  async function load(page, cid) {
    await page.evaluate(c => window.Questionnaires.load(c), cid);
  }

  async function serverList(page, cid) {
    return page.evaluate(async cid => {
      const r = await window._supabase.rpc('list_course_questionnaires', { p_course_id: cid });
      if (r.error) throw new Error('list_course_questionnaires: ' + r.error.message);
      return r.data || [];
    }, cid);
  }

  async function saveCustom(page, cid, spec) {
    return page.evaluate(({ cid, spec }) => window.Questionnaires.saveCustom(cid, spec), { cid, spec });
  }

  const QUESTIONS = [
    { prompt: 'What are you proud of this term?', kind: 'text', options: {} },
    { prompt: 'How did you do on listening?', kind: 'scale4', options: {} },
  ];

  test('creates and persists across sign-out', async ({ page }) => {
    const cid = await setup(page, 'create');
    const saved = await saveCustom(page, cid, {
      title: 'Term Check In',
      theme: 'How the term went',
      opens_on: '2026-09-15',
      closes_on: '2026-12-20',
      is_on: false,
      questions: QUESTIONS,
    });
    expect(saved && saved.id, 'the server returned the saved questionnaire').toBeTruthy();
    await recycleSession(page);
    const got = await serverList(page, cid);
    expect(got).toHaveLength(1);
    expect(got[0].title).toBe('Term Check In');
    expect(got[0].theme).toBe('How the term went');
    expect(got[0].opens_on).toBe('2026-09-15');
    expect(got[0].closes_on).toBe('2026-12-20');
    expect(got[0].is_on).toBe(false);
    expect(got[0].questions.map(q => [q.prompt, q.kind])).toEqual([
      ['What are you proud of this term?', 'text'],
      ['How did you do on listening?', 'scale4'],
    ]);
  });

  test('edits — retitling and replacing the questions persists, in the new order', async ({ page }) => {
    const cid = await setup(page, 'edit');
    const first = await saveCustom(page, cid, { title: 'Before', theme: 'one', is_on: false, questions: QUESTIONS });
    await saveCustom(page, cid, {
      id: first.id,
      title: 'After',
      theme: 'two',
      is_on: false,
      questions: [QUESTIONS[1], { prompt: 'One more question', kind: 'text', options: {} }],
    });
    await recycleSession(page);
    const got = await serverList(page, cid);
    expect(got, 'an edit does not add a second questionnaire').toHaveLength(1);
    expect(got[0].id).toBe(first.id);
    expect(got[0].title).toBe('After');
    expect(got[0].theme).toBe('two');
    expect(got[0].questions.map(q => q.prompt)).toEqual(['How did you do on listening?', 'One more question']);
  });

  test('on and off — the switch persists both ways', async ({ page }) => {
    const cid = await setup(page, 'switch');
    const q = await saveCustom(page, cid, { title: 'Switch Me', is_on: false, questions: QUESTIONS });
    await page.evaluate(({ cid, id }) => window.Questionnaires.setOn(cid, id, true), { cid, id: q.id });
    await recycleSession(page);
    expect((await serverList(page, cid))[0].is_on, 'turned on').toBe(true);

    await load(page, cid);
    await page.evaluate(({ cid, id }) => window.Questionnaires.setOn(cid, id, false), { cid, id: q.id });
    await recycleSession(page);
    expect((await serverList(page, cid))[0].is_on, 'turned off').toBe(false);
  });

  test('turn on from a template — copies the template questions, turns on and opens today', async ({ page }) => {
    const cid = await setup(page, 'template');
    const picked = await page.evaluate(async () => {
      const r = await window.v2.listQuestionnaireTemplates();
      const t = (r.data || []).find(x => x.kind === 'about_me') || (r.data || [])[0];
      return t ? { id: t.id, kind: t.kind, title: t.title, n: (t.questions || []).length } : null;
    });
    expect(picked, 'the server has templates').not.toBeNull();
    await load(page, cid);
    await page.evaluate(({ cid, t }) => window.Questionnaires.turnOn(cid, { template_id: t.id, kind: t.kind }), {
      cid,
      t: picked,
    });
    await recycleSession(page);
    const got = await serverList(page, cid);
    expect(got).toHaveLength(1);
    expect(got[0].template_id).toBe(picked.id);
    expect(got[0].kind).toBe(picked.kind);
    expect(got[0].is_on).toBe(true);
    expect(got[0].questions.length, 'the template questions were copied').toBe(picked.n);
    expect(got[0].opens_on, 'a date opens it').toBeTruthy();
  });

  test('delete — removing one questionnaire leaves the others', async ({ page }) => {
    const cid = await setup(page, 'delete');
    const keep = await saveCustom(page, cid, { title: 'Keep Me', is_on: false, questions: QUESTIONS });
    const drop = await saveCustom(page, cid, { title: 'Drop Me', is_on: false, questions: QUESTIONS });
    const res = await page.evaluate(({ cid, id }) => window.Questionnaires.remove(cid, id), { cid, id: drop.id });
    expect(res.deleted, 'nobody answered it, so it deletes').toBe(true);
    await recycleSession(page);
    const got = await serverList(page, cid);
    expect(got.map(g => g.id)).toEqual([keep.id]);
  });

  test('value round-trip — unicode prompts, choice options and a long description', async ({ page }) => {
    const cid = await setup(page, 'values');
    const theme = 'A long description. '.repeat(30).trim();
    const questions = [
      { prompt: 'Which “goal” fits — café & <b>plans</b>?', kind: 'text', options: {} },
      { prompt: 'Pick one', kind: 'choice', options: { choices: ['Reading', 'Writing', 'Speaking'] } },
    ];
    await saveCustom(page, cid, { title: '  Padded Title  ', theme, is_on: true, questions });
    await recycleSession(page);
    const got = (await serverList(page, cid))[0];
    expect(got.title, 'title trimmed').toBe('Padded Title');
    expect(got.theme).toBe(theme);
    expect(got.questions[0].prompt).toBe(questions[0].prompt);
    expect(got.questions[1].kind).toBe('choice');
    expect(got.questions[1].options).toEqual(questions[1].options);
  });

  test('copy to another class — the copy persists there, Off', async ({ page }) => {
    const from = await setup(page, 'copy-from');
    const to = await createTestCourse(page, makeCourseName('qn-copy-to'));
    const q = await saveCustom(page, from, { title: 'Copy Me', theme: 'shared', is_on: true, questions: QUESTIONS });
    await page.evaluate(({ from, id, to }) => window.Questionnaires.copyTo(from, id, to), { from, id: q.id, to });
    await recycleSession(page);
    const got = await serverList(page, to);
    expect(got).toHaveLength(1);
    expect(got[0].title).toBe('Copy Me');
    expect(got[0].is_on, 'a copy is saved Off').toBe(false);
    expect(got[0].questions.map(x => x.prompt)).toEqual(QUESTIONS.map(x => x.prompt));
  });

  test('race — save then immediate signOut still reaches the database', async ({ page }) => {
    const cid = await setup(page, 'race');
    await saveCustom(page, cid, { title: 'Race Save', is_on: false, questions: QUESTIONS });
    await signOut(page);
    await signIn(page);
    const got = await serverList(page, cid);
    expect(got.map(g => g.title)).toEqual(['Race Save']);
  });

  test('race — switch then immediate signOut still reaches the database', async ({ page }) => {
    const cid = await setup(page, 'race-on');
    const q = await saveCustom(page, cid, { title: 'Race On', is_on: false, questions: QUESTIONS });
    await page.evaluate(({ cid, id }) => window.Questionnaires.setOn(cid, id, true), { cid, id: q.id });
    await signOut(page);
    await signIn(page);
    expect((await serverList(page, cid))[0].is_on).toBe(true);
  });

  test('race — delete then immediate signOut still deletes it', async ({ page }) => {
    const cid = await setup(page, 'race-del');
    const q = await saveCustom(page, cid, { title: 'Race Delete', is_on: false, questions: QUESTIONS });
    await page.evaluate(({ cid, id }) => window.Questionnaires.remove(cid, id), { cid, id: q.id });
    await signOut(page);
    await signIn(page);
    expect(await serverList(page, cid)).toEqual([]);
  });
});
