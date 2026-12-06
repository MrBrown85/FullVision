import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass, TEST_PREFIX } from '../helpers/course.js';
import { makeStudent } from '../helpers/fixtures.js';

/**
 * Observations: editing one, its follow-ups, and sentence starters.
 *
 * Production write path (shared/data-observations.js, what the Observe
 * screen and the student profile call):
 *   addQuickOb → create_observation; updateQuickOb → update_observation;
 *   addObservationFollowUp → create_observation_follow_up;
 *   updateObservationFollowUp → update_observation_follow_up;
 *   deleteObservationFollowUp → delete_observation (a follow-up is an
 *     observation row with follow_up_of);
 *   addObservationTemplate / updateObservationTemplate /
 *   removeObservationTemplate → upsert_observation_template and
 *     delete_observation_template.
 *
 * The server's rules (migrations/baseline/30-functions.sql): a sentiment is
 * strength, growth, concern or note; a follow-up's kind is called_home,
 * spoke_with_student, still_happening or resolved, and it needs a kind or
 * some words. Sentence starters belong to the teacher, not a class, so
 * archiving the test classes leaves them: every starter made here has
 * TEST_PREFIX in its words and is removed by the test that made it, and
 * any a failed run left behind are removed before each test.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

test.describe('Observation edits, follow-ups and sentence starters — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  async function setup(page, suffix) {
    const courseId = await createTestCourse(page, makeCourseName(`obs2-${suffix}`));
    await page.evaluate(({ cid, s }) => window.saveStudents(cid, [s]), {
      cid: courseId,
      s: makeStudent({ firstName: 'Observe', lastName: 'Probe' }),
    });
    await page.waitForFunction(
      cid => {
        const s = window.getStudents(cid);
        return s && s.length === 1 && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s[0].id || '');
      },
      courseId,
      { timeout: 15_000 },
    );
    await openClass(page, courseId);
    await removeLeftoverStarters(page, courseId);
    return page.evaluate(cid => ({ courseId: cid, enrollmentId: window.getStudents(cid)[0].id }), courseId);
  }

  /** Starters a failed run left behind, removed the way the starter list removes one. */
  async function removeLeftoverStarters(page, courseId) {
    await page.evaluate(
      async ({ cid, prefix }) => {
        const left = window.getObservationTemplates().filter(t => (t.text || '').startsWith(prefix));
        for (const t of left) window.removeObservationTemplate(cid, t.id);
        if (left.length) await window.waitForPendingSyncs(15_000);
      },
      { cid: courseId, prefix: TEST_PREFIX },
    );
  }

  /** Observe: one observation for the student, waited for until it has its server id. */
  async function observe(page, ctx, text, sentiment, context) {
    await page.evaluate(
      ({ cid, sid, text, sentiment, context }) => window.addQuickOb(cid, sid, text, ['engagement'], sentiment, context),
      { cid: ctx.courseId, sid: ctx.enrollmentId, text, sentiment, context },
    );
    await page.waitForFunction(
      ({ cid, sid, text }) => {
        const ob = (window.getStudentQuickObs(cid, sid) || []).find(o => o.text === text);
        return !!ob && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(window.resolveObservationId(cid, ob.id) || '');
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, text },
      { timeout: 15_000 },
    );
    return page.evaluate(
      ({ cid, sid, text }) =>
        window.resolveObservationId(cid, window.getStudentQuickObs(cid, sid).find(o => o.text === text).id),
      { cid: ctx.courseId, sid: ctx.enrollmentId, text },
    );
  }

  async function observationRow(page, id) {
    return page.evaluate(async id => {
      const r = await window._supabase
        .from('observation')
        .select('body, sentiment, context_type, dims, follow_up_of, follow_up_kind')
        .eq('id', id)
        .maybeSingle();
      if (r.error) throw new Error('observation read: ' + r.error.message);
      return r.data;
    }, id);
  }

  async function followUpRows(page, parentId) {
    return page.evaluate(async id => {
      const r = await window._supabase
        .from('observation')
        .select('id, body, follow_up_kind')
        .eq('follow_up_of', id)
        .order('created_at');
      if (r.error) throw new Error('follow-up read: ' + r.error.message);
      return r.data;
    }, parentId);
  }

  async function starterRow(page, id) {
    return page.evaluate(async id => {
      const r = await window._supabase
        .from('observation_template')
        .select('body, default_sentiment, default_context_type, default_dims')
        .eq('id', id)
        .maybeSingle();
      if (r.error) throw new Error('observation_template read: ' + r.error.message);
      return r.data;
    }, id);
  }

  /** The starter list: add one, then wait for its server id. */
  async function addStarter(page, ctx, row) {
    const localId = await page.evaluate(({ cid, row }) => window.addObservationTemplate(cid, row).id, {
      cid: ctx.courseId,
      row,
    });
    await page.waitForFunction(
      id => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(window.resolveObservationTemplateId(null, id) || ''),
      localId,
      { timeout: 15_000 },
    );
    return page.evaluate(id => window.resolveObservationTemplateId(null, id), localId);
  }

  test('Edit an observation — words, sentiment, context and tags changed, then cleared', async ({ page }) => {
    const ctx = await setup(page, 'edit');
    const id = await observe(page, ctx, 'Asked a sharp question.', 'note', 'whole-class');
    expect(id).toMatch(UUID);
    const edit = updates =>
      page.evaluate(
        ({ cid, sid, id, updates }) => {
          // The screen holds the id the list shows: the local one until a reload.
          const shown = window.getStudentQuickObs(cid, sid).find(o => window.resolveObservationId(cid, o.id) === id).id;
          return window.updateQuickOb(cid, sid, shown, updates);
        },
        {
          cid: ctx.courseId,
          sid: ctx.enrollmentId,
          id,
          updates,
        },
      );

    await edit({
      text: 'Asked a sharp question about energy.',
      sentiment: 'strength',
      context: 'small-group',
      dims: ['curiosity'],
    });
    await cycle(page, ctx.courseId);
    expect(await observationRow(page, id)).toMatchObject({
      body: 'Asked a sharp question about energy.',
      sentiment: 'strength',
      context_type: 'small-group',
      dims: ['curiosity'],
    });

    await edit({ sentiment: null, context: null, dims: [] });
    await cycle(page, ctx.courseId);
    expect(await observationRow(page, id)).toMatchObject({
      body: 'Asked a sharp question about energy.',
      sentiment: null,
      context_type: null,
      dims: [],
    });
  });

  test('Follow-ups — added, changed, deleted', async ({ page }) => {
    const ctx = await setup(page, 'followup');
    const parent = await observe(page, ctx, 'Seemed upset after lunch.', 'concern', 'independent');
    const local = await page.evaluate(
      ({ cid, id }) => window.addObservationFollowUp(cid, id, 'called_home', 'Left a message.').id,
      { cid: ctx.courseId, id: parent },
    );
    await page.waitForFunction(
      ({ cid, id }) => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(window.resolveObservationId(cid, id) || ''),
      { cid: ctx.courseId, id: local },
      { timeout: 15_000 },
    );
    const fu = await page.evaluate(({ cid, id }) => window.resolveObservationId(cid, id), {
      cid: ctx.courseId,
      id: local,
    });
    await cycle(page, ctx.courseId);
    expect(await followUpRows(page, parent)).toEqual([
      { id: fu, body: 'Left a message.', follow_up_kind: 'called_home' },
    ]);

    expect(
      await page.evaluate(
        ({ cid, ob, fu }) => window.updateObservationFollowUp(cid, ob, fu, 'resolved', 'Spoke with Dad; all good.'),
        { cid: ctx.courseId, ob: parent, fu },
      ),
    ).toBe(true);
    await cycle(page, ctx.courseId);
    expect(await followUpRows(page, parent)).toEqual([
      { id: fu, body: 'Spoke with Dad; all good.', follow_up_kind: 'resolved' },
    ]);

    expect(
      await page.evaluate(({ cid, ob, fu }) => window.deleteObservationFollowUp(cid, ob, fu), {
        cid: ctx.courseId,
        ob: parent,
        fu,
      }),
    ).toBe(true);
    await cycle(page, ctx.courseId);
    expect(await followUpRows(page, parent), 'the follow-up is gone').toEqual([]);
    expect(await observationRow(page, parent), 'the observation stays').toMatchObject({
      body: 'Seemed upset after lunch.',
    });
  });

  test('Sentence starters — added, changed, removed', async ({ page }) => {
    const ctx = await setup(page, 'starter');
    const text = `${TEST_PREFIX} Shared an idea with the group.`;
    const id = await addStarter(page, ctx, {
      text,
      sentiment: 'strength',
      context: 'discussion',
      dims: ['engagement'],
    });
    await cycle(page, ctx.courseId);
    expect(await starterRow(page, id)).toEqual({
      body: text,
      default_sentiment: 'strength',
      default_context_type: 'discussion',
      default_dims: ['engagement'],
    });

    const changed = `${TEST_PREFIX} Built on a classmate's idea.`;
    expect(
      await page.evaluate(
        ({ cid, id, changed }) =>
          window.updateObservationTemplate(cid, id, { text: changed, sentiment: 'growth', context: null }),
        { cid: ctx.courseId, id, changed },
      ),
    ).not.toBe(false);
    await cycle(page, ctx.courseId);
    expect(await starterRow(page, id)).toMatchObject({
      body: changed,
      default_sentiment: 'growth',
      default_context_type: null,
    });

    expect(
      await page.evaluate(({ cid, id }) => window.removeObservationTemplate(cid, id), { cid: ctx.courseId, id }),
    ).not.toBe(false);
    await cycle(page, ctx.courseId);
    expect(await starterRow(page, id), 'the starter is gone').toBeNull();
  });

  test('race-immediate-signOut — an edit, a follow-up and a starter must drain', async ({ page }) => {
    const ctx = await setup(page, 'race');
    const parent = await observe(page, ctx, 'Late to class again.', 'concern', 'whole-class');
    const text = `${TEST_PREFIX} Raced starter.`;
    await page.evaluate(
      ({ cid, sid, id, text }) => {
        // The screen holds the id the list shows: the local one until a reload.
        const shown = window.getStudentQuickObs(cid, sid).find(o => window.resolveObservationId(cid, o.id) === id).id;
        window.updateQuickOb(cid, sid, shown, { text: 'Late to class again (third time).' });
        window.addObservationFollowUp(cid, id, 'still_happening', '');
        window.addObservationTemplate(cid, { text, sentiment: 'note' });
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, id: parent, text },
    );
    await recycleSession(page);
    expect((await observationRow(page, parent)).body).toBe('Late to class again (third time).');
    expect(await followUpRows(page, parent)).toEqual([
      expect.objectContaining({ body: '', follow_up_kind: 'still_happening' }),
    ]);
    const starter = await page.evaluate(
      async text => (await window._supabase.from('observation_template').select('id').eq('body', text)).data,
      text,
    );
    expect(starter, 'the starter reached the database').toHaveLength(1);
    await openClass(page, ctx.courseId);
    await removeLeftoverStarters(page, ctx.courseId);
  });

  test('value round-trip — follow-up and starter words come back exact', async ({ page }) => {
    const ctx = await setup(page, 'roundtrip');
    const parent = await observe(page, ctx, 'Round-trip parent.', 'note', 'presentation');
    const fuText = 'Called — “left a message” & <b>emailed</b>; 2 × daily ✓';
    const starter = `${TEST_PREFIX} Ünïcode — “quoted” <i>tags</i> & more…`;
    await page.evaluate(
      ({ cid, id, fuText }) => window.addObservationFollowUp(cid, id, 'spoke_with_student', '  ' + fuText + '  '),
      { cid: ctx.courseId, id: parent, fuText },
    );
    const id = await addStarter(page, ctx, { text: starter, sentiment: 'concern', context: 'presentation' });
    await cycle(page, ctx.courseId);
    expect((await followUpRows(page, parent)).map(r => r.body)).toEqual([fuText]);
    expect((await starterRow(page, id)).body).toBe(starter);
    await removeLeftoverStarters(page, ctx.courseId);
  });
});
