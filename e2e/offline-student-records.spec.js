import { test, expect } from '@playwright/test';
import { mockAuth } from './helpers.js';
import { CLASS, UUID, goOffline, goOnline, makeServer, seedClass, serveTo } from './newer-wins-server.js';

/* A student added offline, and what a teacher then types for them (the server move, step 1, item C).

   Before: a goal, a reflection and a self-assessment were sent only for a student who already had a server id, so
   what was typed for a student added offline stayed on that one device and no other device ever saw it. Now each
   waits behind the student's own save and is sent under the id the server gives the student.

   Signed in with helpers.js mockAuth and e2e/newer-wins-server.js, a server that outlasts the reload and refuses
   an id that is not a uuid, as the database does. The goal, the reflection and the self-assessment are typed in
   the Learner Profile. The student is added and the term comment saved with the app's own actions (saveStudents,
   upsertTermRating: what Add Student and the Term Questionnaire call), not through those screens. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = CLASS.cid;
const LOCAL = 'sdana0local1';
const GOAL = 'Ask one question in every lab.';
const REFLECTION = 'I can plan a fair test now.';
const WORDS = 'I explain my thinking with a diagram.';
const COMMENT = '<p>Dana settled in quickly and asks careful questions.</p>';

async function openProfile(page, sid) {
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  await page.evaluate(r => window.Router.navigate(r), '/student?id=' + sid + '&course=' + CID + '&tab=profile');
  await page.locator('.lp-layout').waitFor();
  // Competencies with no goal or reflection fold into one line; open it.
  await page.evaluate(() => document.querySelectorAll('details.gl-rest').forEach(d => (d.open = true)));
}
const waiting = page => page.evaluate(() => window.v2Queue.stats().queued);
const held = (page, sid) =>
  page.evaluate(
    ([cid, id]) => ({
      goals: Object.values(getGoals(cid)[id] || {}),
      reflections: Object.values(getReflections(cid)[id] || {}).map(r => r.text),
      self: Object.values(getCoreSelf(cid)[id] || {}).flatMap(term => Object.values(term).map(e => e.text)),
      comment: (getStudentTermRating(cid, id, 'term-1') || {}).narrative || '',
    }),
    [CID, sid],
  );
const ALL = { goals: [GOAL], reflections: [REFLECTION], self: [WORDS], comment: COMMENT };

test('a goal, a reflection, a self-assessment and a term comment typed offline for a new student reach the server under the student’s id', async ({
  page,
  context,
}) => {
  test.setTimeout(150_000); // the wait for cloud sync to come back, below
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const server = makeServer(CLASS);
  await mockAuth(page);
  await seedClass(page);
  await serveTo(page, server);

  await page.goto('/dashboard');
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  // The service worker holds the app before the network goes: the reload below is a real offline start.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15_000 });

  await goOffline(page, context);
  // Not awaited: the save's promise settles when the server answers, and there is no server now.
  await page.evaluate(
    ([cid, id]) => {
      const dana = { id, firstName: 'Dana', lastName: 'Diaz', preferred: 'Dana', designations: [] };
      saveStudents(cid, getStudents(cid).concat([dana]));
    },
    [CID, LOCAL],
  );
  await expect.poll(() => waiting(page)).toBe(1);

  // The Learner Profile: a goal and a reflection on the first competency, then a self-assessment.
  await openProfile(page, LOCAL);
  const row = page.locator('.gl-row').first();
  await row.getByRole('button', { name: '+ Goal' }).click();
  await page.keyboard.type(GOAL);
  await page.keyboard.press('Enter');
  await expect(page.locator('#lp-goals')).toContainText(GOAL);
  await page.locator('#lp-goals').getByRole('button', { name: '+ Reflection' }).first().click();
  await page.keyboard.type(REFLECTION);
  await page.keyboard.press('Enter');
  await expect(page.locator('#lp-goals')).toContainText(REFLECTION);
  await page.locator('#lp-core [data-action="stuCoreEdit"]').first().click();
  const editor = page.locator('#lp-core .stu-core-edit');
  await editor.locator('.stu-core-pick').nth(2).click();
  await editor.locator('textarea').fill(WORDS);
  await editor.locator('[data-action="stuCoreSave"]').click();
  await expect(page.locator('#lp-core')).toContainText(WORDS);
  // The term comment, as the Term Questionnaire saves it.
  await page.evaluate(
    ([cid, id, html]) => {
      upsertTermRating(cid, id, 'term-1', { narrative: html });
    },
    [CID, LOCAL, COMMENT],
  );

  // The student's create, and the four behind it. Nothing has reached the server.
  await expect.poll(() => waiting(page)).toBe(5);
  expect(server.db.calls).toEqual([]);

  // Reload, still offline: all four still show.
  await page.reload();
  await openProfile(page, LOCAL);
  await expect(page.locator('#lp-goals')).toContainText(GOAL);
  await expect(page.locator('#lp-goals')).toContainText(REFLECTION);
  await expect(page.locator('#lp-core')).toContainText(WORDS);
  expect(await held(page, LOCAL)).toEqual(ALL);
  expect({ waiting: await waiting(page), sent: server.db.calls }).toEqual({ waiting: 5, sent: [] });

  await goOnline(page, context);
  // The page started offline, so cloud sync is paused; the page asks the server again every 30 seconds.
  await expect.poll(() => waiting(page), { timeout: 90_000 }).toBe(0);

  // The server holds all four under the id it gave the student, in order after the student's own create.
  expect(server.db.refused).toEqual([]);
  const dana = server.db.students.find(s => s.first_name === 'Dana');
  expect(dana.enrollment_id).toMatch(UUID);
  expect(server.db.calls.map(c => c.name)).toEqual([
    'create_student_and_enroll',
    'upsert_goal',
    'upsert_reflection',
    'upsert_core_self_assessment',
    'save_term_rating',
  ]);
  server.db.calls.slice(1).forEach(c => expect(c.params.p_enrollment_id, c.name).toBe(dana.enrollment_id));
  server.db.calls.slice(1).forEach(c => expect(c.params.p_made_ms_ago, c.name).toBeGreaterThan(0));
  expect(Object.values(server.db.goals[dana.enrollment_id]).map(g => g.body)).toEqual([GOAL]);
  expect(Object.values(server.db.reflections[dana.enrollment_id]).map(r => r.body)).toEqual([REFLECTION]);
  expect(Object.values(server.db.coreSelf[dana.enrollment_id]).flatMap(t => Object.values(t).map(e => e.text))).toEqual(
    [WORDS],
  );
  expect(server.db.ratings[dana.enrollment_id + '|1'].row.narrative_html).toBe(COMMENT);
  expect(await page.evaluate(() => window.v2Queue.deadLetter().length)).toBe(0);

  // This device knows the student by the server's id now, with everything typed for them; nothing was set aside.
  expect(await held(page, dana.enrollment_id)).toEqual(ALL);
  expect(await held(page, LOCAL)).toEqual({ goals: [], reflections: [], self: [], comment: '' });

  // The next load reads the server's: all four are still there.
  await page.reload();
  await openProfile(page, dana.enrollment_id);
  await expect(page.locator('#lp-goals')).toContainText(GOAL);
  await expect(page.locator('#lp-goals')).toContainText(REFLECTION);
  await expect(page.locator('#lp-core')).toContainText(WORDS);
  expect(await held(page, dana.enrollment_id)).toEqual(ALL);
  expect(await page.evaluate(cid => JSON.parse(localStorage.getItem('gb-core-self-held-' + cid) || '{}'), CID)).toEqual(
    {},
  );
  expect(errors).toEqual([]);
});
