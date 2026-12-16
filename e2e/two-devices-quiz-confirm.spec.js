import { test, expect } from '@playwright/test';
import { mockAuth } from './helpers.js';
import { appBooted } from './app-booted.js';
import { CLASS, seedClass, serveTo } from './newer-wins-server.js';
import { PIECES, TAG, makeStep2Server, midMonthWeekday, seedPieces, sentAll } from './step-2-server.js';

/* Two devices, one teacher: a second Confirm of a quiz, on the device that did not do the first, replaces the
   marks the first Confirm wrote and keeps one the teacher changed by hand (the server move, step 2, item G;
   migrations/2026121603_quiz_written_mark.sql). Colin's review: this changes which marks that Confirm replaces.

   Before: the record of what Confirm wrote stayed on the device that confirmed. A second Confirm on another
   device had no record, treated every mark as the teacher's, and replaced nothing.

   Each device is its own browser context on one server (e2e/step-2-server.js), which keeps the record. The marks
   themselves are kept device by device by helpers.js mockAuth, so device B is given the two marks device A holds
   (Grader.setLevel, what a click in the gradebook calls), as a class download brings them. The quiz's rows are
   handed to GraderWork.quizConfirmPlan and Grader.confirmQuiz as the results screen hands them, after QuizTries.load, which
   is where a device reads the record. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = CLASS.cid;
const QUIZ = PIECES[0].id;
const [MAYA, NOOR] = CLASS.students.map(s => s.id);
const rows = (maya, noor) => [
  { sid: MAYA, levels: [{ tagId: TAG, level: maya, mod: 0, suggested: maya }] },
  { sid: NOOR, levels: [{ tagId: TAG, level: noor, mod: 0, suggested: noor }] },
];

async function device(browser, server) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await mockAuth(page);
  await seedClass(page);
  await seedPieces(page, midMonthWeekday().date);
  await serveTo(page, server);
  await page.goto('/gradebook');
  await appBooted(page);
  await page.waitForFunction(cid => getAssessments(cid).length === 2, CID);
  return { context, page, errors };
}
/* The Confirm sheet's own steps: read the tries (and with them the record), plan, confirm. */
const confirm = (d, quizRows) =>
  d.page.evaluate(
    async ([cid, aid, r]) => {
      if (!(await probeQuizzes(cid))) throw new Error('the class’s quizzes are not offered');
      await QuizTries.load(cid, aid);
      const plan = GraderWork.quizConfirmPlan(cid, aid, r);
      const done = Grader.confirmQuiz(cid, aid, plan);
      return { cells: plan.cells.length, replaced: plan.replaced, kept: plan.kept, set: done.set };
    },
    [CID, QUIZ, quizRows],
  );
const setByHand = (d, sid, level) =>
  d.page.evaluate(([cid, s, aid, tag, l]) => Grader.setLevel(cid, s, aid, tag, l, 0), [CID, sid, QUIZ, TAG, level]);
const marks = d =>
  d.page.evaluate(
    ([cid, aid, tag, sids]) =>
      sids.map(sid => ((getScores(cid)[sid] || []).find(e => e.assessmentId === aid && e.tagId === tag) || {}).score),
    [CID, QUIZ, TAG, [MAYA, NOOR]],
  );
const record = server =>
  Object.fromEntries(Object.entries(server.db.written[QUIZ] || {}).map(([k, c]) => [k, c.mark && c.mark.score]));

test('a second Confirm on another device replaces what the first wrote, and keeps a mark changed by hand', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const server = makeStep2Server(midMonthWeekday().date, true);
  const a = await device(browser, server);
  const b = await device(browser, server);

  await test.step('A confirms: both marks are written, and the server has the record of them', async () => {
    expect(await confirm(a, rows(3, 2))).toEqual({ cells: 2, replaced: 0, kept: 0, set: 2 });
    expect(await marks(a)).toEqual([3, 2]);
    await sentAll(a.page, expect);
    expect(record(server)).toEqual({ [MAYA + '|' + TAG]: 3, [NOOR + '|' + TAG]: 2 });
  });

  await test.step('A changes Noor’s mark by hand; B holds the same two marks', async () => {
    await setByHand(a, NOOR, 4);
    expect(await marks(a)).toEqual([3, 4]);
    await setByHand(b, MAYA, 3);
    await setByHand(b, NOOR, 4);
    expect(await marks(b)).toEqual([3, 4]);
    expect(await b.page.evaluate(([cid, aid]) => QuizTries.written(cid, aid), [CID, QUIZ])).toEqual({});
  });

  await test.step('both students retry; B confirms: Maya’s mark is replaced, Noor’s is kept', async () => {
    expect(await confirm(b, rows(4, 3))).toEqual({ cells: 1, replaced: 1, kept: 1, set: 1 });
    expect(await marks(b)).toEqual([4, 4]);
    await sentAll(b.page, expect);
    // The record now says what the second Confirm wrote for Maya; Noor's cell is still the first Confirm's.
    expect(record(server)).toEqual({ [MAYA + '|' + TAG]: 4, [NOOR + '|' + TAG]: 2 });
  });

  await test.step('back on A, the record it reads is B’s: a third Confirm with nothing new changes nothing', async () => {
    await setByHand(a, MAYA, 4); // as a class download brings B's mark
    expect(await confirm(a, rows(4, 3))).toEqual({ cells: 0, replaced: 0, kept: 1, set: 0 });
    expect(await marks(a)).toEqual([4, 4]);
  });

  expect(server.db.refused).toEqual([]);
  for (const d of [a, b]) {
    await sentAll(d.page, expect);
    expect(await d.page.evaluate(() => window.v2Queue.deadLetter().length)).toBe(0);
    expect(d.errors).toEqual([]);
    await d.context.close();
  }
});
