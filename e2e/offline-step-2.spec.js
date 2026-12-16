import { test, expect } from '@playwright/test';
import { mockAuth, openView } from './helpers.js';
import { appBooted } from './app-booted.js';
import { CLASS, goOffline, goOnline, seedClass, serveTo } from './newer-wins-server.js';
import { PIECES, TAG, makeStep2Server, midMonthWeekday, seedPieces } from './step-2-server.js';

/* A No School day, a quiz's Confirm and the Suggested for Your Bank sheet, each done offline (the server move,
   step 2, items D, G and E).

   Before: none of the three was sent anywhere. Now each waits in the outbox, is still on the device after a
   reload with no network, and is sent once the network is back, changes to one thing in the order they were made.

   Signed in with helpers.js mockAuth and e2e/step-2-server.js, a server that outlasts the reload and refuses an
   id that is not a uuid. The day is marked with the calendar's own action, the quiz confirmed with the Confirm
   sheet's own steps, and the sheet's sentences noted and answered with PersonalBank's own actions. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = CLASS.cid;
const DAY = midMonthWeekday();
const QUIZ = PIECES[0].id;
const [MAYA, NOOR] = CLASS.students.map(s => s.id);
const TERM = 'term-1';
const TEXT = 'Maya plans every investigation before she begins it.';

const waiting = page => page.evaluate(() => window.v2Queue.stats().queued);
const held = page =>
  page.evaluate(
    ([cid, aid, term, sid]) => ({
      written: Object.keys(QuizTries.written(cid, aid)).length,
      note: PersonalBank.hasNote(cid, term, sid),
      left: PersonalBank.review(cid, term, [sid]).pending.length,
    }),
    [CID, QUIZ, TERM, MAYA],
  );
async function calendar(page) {
  await page.evaluate(() => window.Router.navigate('/assignments'));
  await openView(page, 'calendar');
  await expect(page.locator('#main .acal-page')).toBeVisible();
  return page.locator('.acal-day[data-day="' + DAY.date + '"]').first();
}

test('a No School day, a Confirm and the bank sheet done offline are kept through a reload and sent when the network is back', async ({
  page,
  context,
}) => {
  test.setTimeout(180_000); // the wait for cloud sync to come back, below
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const server = makeStep2Server(DAY.date, true);
  await mockAuth(page);
  await seedClass(page);
  await seedPieces(page, DAY.date);
  await serveTo(page, server);

  await page.goto('/assignments');
  await appBooted(page);
  expect(await page.evaluate(cid => probeQuizzes(cid), CID)).toBe(true);
  // The service worker holds the app before the network goes: the reload below is a real offline start.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15_000 });
  await goOffline(page, context);

  // The day: both pieces move on a day, and the day is shaded.
  await calendar(page);
  expect(await page.evaluate(([cid, n]) => window.AssignCalendarDays.markOff(cid, n), [CID, DAY.day])).toBe(2);
  // The quiz: Confirm writes a mark for each student and the record of it.
  const set = await page.evaluate(
    ([cid, aid, tag, sids]) => {
      const rows = sids.map((sid, i) => ({ sid, levels: [{ tagId: tag, level: 3 - i, mod: 0, suggested: 3 - i }] }));
      return Grader.confirmQuiz(cid, aid, GraderWork.quizConfirmPlan(cid, aid, rows)).set;
    },
    [CID, QUIZ, TAG, [MAYA, NOOR]],
  );
  expect(set).toBe(2);
  // The sheet: two sentences from one comment, and one of them skipped.
  await page.evaluate(
    ([cid, term, sid, text]) => {
      const item = t => ({ text: t, template: { text: t, slots: [], condition: {} }, chips: [], offered: '' });
      PersonalBank.noteApproved(cid, term, sid, 'Maya Okafor', [item(text), item('She records what she sees.')]);
      PersonalBank.decide(cid, term, sid + ':0', 'skipped');
    },
    [CID, TERM, MAYA, TEXT],
  );
  const HELD = { written: 2, note: true, left: 1 };
  expect(await held(page)).toEqual(HELD);
  const queued = await waiting(page);
  expect(queued).toBeGreaterThanOrEqual(5);
  expect(server.db.step2).toEqual([]);

  // Reload, still offline: all three are still here, and still waiting.
  await page.reload();
  await appBooted(page);
  await expect(await calendar(page)).toHaveClass(/is-off/);
  expect(await held(page)).toEqual(HELD);
  expect({ waiting: await waiting(page), sent: server.db.step2 }).toEqual({ waiting: queued, sent: [] });

  await goOnline(page, context);
  // The page started offline, so cloud sync is paused; the page asks the server again every 30 seconds.
  await expect.poll(() => waiting(page), { timeout: 90_000 }).toBe(0);

  // Each sent once, with its age, and the server holds all three. The outbox keeps the order of changes to one
  // thing (the sheet's sentences before the answer to one); changes to different things may pass each other.
  expect(server.db.refused).toEqual([]);
  const names = server.db.step2.map(c => c.name);
  expect([...names].sort()).toEqual(['note_quiz_written', 'set_bank_answer', 'set_bank_offer', 'set_no_school_day']);
  expect(names.indexOf('set_bank_offer')).toBeLessThan(names.indexOf('set_bank_answer'));
  server.db.step2.forEach(c => expect(c.params.p_made_ms_ago, c.name).toBeGreaterThan(0));
  server.db.step2.forEach(c => expect(c.params.p_idempotency_key, c.name).toBeTruthy());
  expect(server.db.days[DAY.date]).toMatchObject({ off: true });
  expect(PIECES.map(p => server.db.pieces[p.id].due_date)).toEqual([DAY.next, DAY.next]);
  expect(Object.keys(server.db.written[QUIZ]).sort()).toEqual([MAYA + '|' + TAG, NOOR + '|' + TAG].sort());
  expect(server.db.offers[MAYA + '|' + TERM].items.map(i => i.text)).toEqual([TEXT, 'She records what she sees.']);
  expect(server.db.offers[MAYA + '|' + TERM].answers[0].a).toBe('skipped');
  expect(await page.evaluate(() => window.v2Queue.deadLetter().length)).toBe(0);

  // The next load reads the server's: nothing changed on the device.
  await page.reload();
  await appBooted(page);
  await expect(await calendar(page)).toHaveClass(/is-off/);
  await page.evaluate(([cid, aid]) => QuizTries.load(cid, aid), [CID, QUIZ]);
  await page.evaluate(([cid, term]) => new Promise(done => PersonalBank.whenRead(cid, term, done)), [CID, TERM]);
  expect(await held(page)).toEqual(HELD);
  expect(errors).toEqual([]);
});
