import { test, expect } from '@playwright/test';
import { mockAuth } from './helpers.js';
import { CLASS, UUID, makeServer, seedClass, serveTo } from './newer-wins-server.js';

/* A student withdrawn before they ever reached the server (the server move, step 5b).

   Before: their entry in the Withdrawn list was the only copy of them and of their marks, and a class load kept it
   as it was, for good. Now a class load sends one who holds work: their own create, their marks, then the
   withdrawal. One who holds no work is not sent.

   The device starts as the old code left it: two such students in its Withdrawn list, Dana with a mark and Eli
   with nothing. The server is e2e/newer-wins-server.js, which refuses an id that is not a uuid as the database
   does; this spec adds the withdrawal to it, and its Withdrawn list to the class download. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = CLASS.cid;
const QUIZ = 'a5500000-0000-4000-8000-000000005b01';
const DANA = 'sdana5blocal';
const ELI = 'seli5blocal';

function entry(id, firstName, lastName, records) {
  return {
    student: { id, firstName, lastName, preferred: firstName, designations: [], sortName: lastName + ' ' + firstName },
    withdrawnAt: '2026-12-01T17:00:00.000Z',
    index: 2,
    records,
  };
}

test('a class load sends the one who holds work, with the mark, and withdraws them; the other is not sent', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const server = makeServer(CLASS);
  const gone = []; // the server's withdrawn enrollments, as the class download lists them
  const marks = [];
  const withServer = {
    handle(name, p) {
      if (name === 'withdraw_student') {
        const at = server.db.students.findIndex(s => s.enrollment_id === p.p_enrollment_id);
        if (at < 0) return { res: { data: null, error: { code: 'P0002', message: 'no such enrollment' } } };
        gone.push(
          Object.assign(server.db.students.splice(at, 1)[0], {
            withdrawn_at: new Date().toISOString(),
            designations: [],
          }),
        );
        server.db.version += 1;
        return { res: { data: null, error: null } };
      }
      if (name === 'upsert_score') marks.push(p); // mockAuth answers it
      return server.handle(name, p);
    },
  };
  await mockAuth(page);
  await seedClass(page);
  await page.addInitScript(
    ([cid, quiz, list]) => {
      if (localStorage.getItem('e2e-5b-seeded')) return;
      localStorage.setItem('e2e-5b-seeded', '1');
      localStorage.setItem(
        'gb-assessments-' + cid,
        JSON.stringify([
          { id: quiz, title: 'Quiz 1', type: 'summative', scoreMode: 'points', maxPoints: 10, tagIds: [] },
        ]),
      );
      localStorage.setItem('gb-withdrawn-' + cid, JSON.stringify(list));
    },
    [
      CID,
      QUIZ,
      [
        entry(DANA, 'Dana', 'Diaz', {
          scores: [{ id: 'sc-dana', assessmentId: QUIZ, tagId: '', score: 7, type: 'summative' }],
        }),
        entry(ELI, 'Eli', 'Evans', {}),
      ],
    ],
  );
  await serveTo(page, withServer);
  await page.exposeFunction('__e2eWithdrawnRows', () => gone);
  await page.addInitScript(() => {
    const ask = window._supabase.rpc;
    window._supabase.rpc = async function (name, params) {
      const res = await ask(name, params);
      if (name === 'get_class_bundle' && res && res.data && res.data.gradebook)
        res.data.withdrawn_students = await window.__e2eWithdrawnRows();
      return res;
    };
  });

  const quiet = () =>
    page.waitForFunction(() => !!localStorage.getItem('gb-class-opened') && window.v2Queue.stats().queued === 0, null, {
      timeout: 20_000,
    });
  await page.goto('/dashboard');
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  await quiet();
  // A load that found another save waiting leaves it to the next one.
  await page.reload();
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  await expect.poll(() => gone.length, { timeout: 20_000 }).toBe(1);
  await quiet();

  // The server: Dana created once, her mark under the id it gave her, and she is withdrawn. Nothing for Eli.
  expect(server.db.refused).toEqual([]);
  expect(server.sent('create_student_and_enroll').map(p => p.p_first_name)).toEqual(['Dana']);
  const dana = gone[0].enrollment_id;
  expect(dana).toMatch(UUID);
  expect(marks.map(p => [p.p_enrollment_id, p.p_assessment_id, p.p_value])).toEqual([[dana, QUIZ, 7]]);
  expect(server.db.students.map(s => s.first_name)).toEqual(['Maya', 'Noor']);
  expect(await page.evaluate(() => window.v2Queue.deadLetter().length)).toBe(0);

  // The next load reads the server's list: she is in Withdrawn, off the roster, and Eli is still on this device.
  await page.reload();
  await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
  await quiet();
  await page.locator('[data-action="openClassManager"]').first().click();
  await page.getByRole('tab', { name: /^Students/ }).click();
  const roster = page.locator('.cm-section .cm-student-list').first();
  await expect(roster.locator('.cm-rs-row')).toHaveCount(2);
  await expect(roster.locator('.cm-rs-row[data-name*="diaz"]')).toHaveCount(0);
  const list = page.locator('#cm-withdrawn');
  await expect(list.locator(`[data-withdrawn-sid="${dana}"]`)).toContainText('Dana Diaz');
  await expect(list.locator(`[data-withdrawn-sid="${ELI}"]`)).toContainText('Eli Evans');
  // This device still holds her mark with her, under the server's id.
  expect(
    await page.evaluate(
      ([cid, id]) =>
        getWithdrawnStudents(cid)
          .find(w => w.student.id === id)
          .records.scores.map(e => e.score),
      [CID, dana],
    ),
  ).toEqual([7]);
  expect(server.sent('create_student_and_enroll').length).toBe(1);
  expect(gone.length).toBe(1);
  expect(errors).toEqual([]);
});
