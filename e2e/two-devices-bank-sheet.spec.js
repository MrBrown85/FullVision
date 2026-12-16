import { test, expect } from '@playwright/test';
import { mockAuth } from './helpers.js';
import { appBooted } from './app-booted.js';
import { CLASS, seedClass, serveTo } from './newer-wins-server.js';
import { makeStep2Server, midMonthWeekday, sentAll } from './step-2-server.js';

/* Two devices, one teacher: Suggested for Your Bank shows the same sentences and the same answers on both, and
   Done on one is done on the other (the server move, step 2, item E;
   migrations/2026121604_bank_offer_and_review.sql).

   Before: the sentences offered, the answers and the sheet's status stayed on the device that approved the
   comments. Another device offered nothing, or offered a sheet already answered, whole.

   Each device is its own browser context on one server (e2e/step-2-server.js). The sentences are noted with
   PersonalBank.noteApproved (what approving a comment calls); the sheet is the real one, opened as the Term
   Questionnaire opens it (PersonalBank.whenRead, then open), and answered with its own buttons. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = CLASS.cid;
const TERM = 'term-1';
const [MAYA, NOOR] = CLASS.students.map(s => s.id);
const sentence = text => ({
  text,
  template: { text, slots: [], condition: {} },
  chips: [],
  offered: 'Offered for students like this one.',
});
const OFFERS = [
  [
    MAYA,
    'Maya Okafor',
    ['Maya plans every investigation before she begins it.', 'She records what she sees with great care.'],
  ],
  [
    NOOR,
    'Noor Haddad',
    ['Noor asks the question nobody else thought to ask.', 'Her diagrams explain more than a paragraph could.'],
  ],
];

async function device(browser, server) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await mockAuth(page);
  await seedClass(page);
  await serveTo(page, server);
  await page.goto('/reports');
  await appBooted(page);
  return { context, page, errors };
}
/* As the Term Questionnaire offers the sheet once every comment is approved: after the server's sheet is here. */
const offer = d =>
  d.page.evaluate(
    ([cid, term, order]) =>
      new Promise(done =>
        PersonalBank.whenRead(cid, term, () =>
          done(
            PersonalBank.shouldOffer(cid, term, true) &&
              PersonalBank.open({ cid, termId: term, order, course: 'Science 8', total: 2 }),
          ),
        ),
      ),
    [CID, TERM, [MAYA, NOOR]],
  );
const shown = d => d.page.locator('#tq-bank-overlay .qn-bank-sentence').allTextContents();

test('the sheet answered on one device shows only what is left on the other, and Done is done on both', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const server = makeStep2Server(midMonthWeekday().date);
  const a = await device(browser, server);
  const b = await device(browser, server);

  await test.step('A approves both comments and answers two sentences: Skip one, Keep one', async () => {
    await a.page.evaluate(
      ([cid, term, offers, make]) => {
        const sentence = new Function('return ' + make)();
        offers.forEach(([sid, name, texts]) => PersonalBank.noteApproved(cid, term, sid, name, texts.map(sentence)));
      },
      [CID, TERM, OFFERS, sentence.toString()],
    );
    expect(await offer(a)).toBe(true);
    expect(await shown(a)).toEqual([OFFERS[0][2][0], OFFERS[0][2][1], OFFERS[1][2][0]]);
    await a.page.locator('#tq-bank-overlay [data-bank="skip"]').first().click();
    await a.page.locator('#tq-bank-overlay [data-bank="keep"]').first().click();
    await expect.poll(() => shown(a)).toEqual([OFFERS[1][2][0], OFFERS[1][2][1]]);
    await a.page.locator('#tq-bank-overlay [data-bank="later"]').click();
    await sentAll(a.page, expect);
    expect(server.sent('set_bank_offer').map(p => p.p_enrollment_id)).toEqual([MAYA, NOOR]);
    expect(server.sent('set_bank_answer').map(p => [p.p_enrollment_id, p.p_item, p.p_answer])).toEqual([
      [MAYA, 0, 'skipped'],
      [MAYA, 1, 'kept'],
    ]);
  });

  await test.step('B, which approved nothing, is offered the sheet with only Noor’s two sentences', async () => {
    // B opens Write Comments now, after A's answers reached the server: the page reads the sheet as it opens.
    await b.page.reload();
    await appBooted(b.page);
    expect(await offer(b)).toBe(true);
    expect(await shown(b)).toEqual([OFFERS[1][2][0], OFFERS[1][2][1]]);
    await expect(b.page.locator('#tq-bank-overlay .qn-bank-from').first()).toHaveText('From Noor Haddad’s comment');
  });

  await test.step('B chooses Done; A, opened again, is not offered the sheet', async () => {
    await b.page.locator('#tq-bank-overlay [data-bank="done"]').click();
    await sentAll(b.page, expect);
    expect(server.db.reviews[TERM]).toMatchObject({ status: 'done', done: true });
    await a.page.reload();
    await appBooted(a.page);
    expect(await offer(a)).toBe(false);
    await expect(a.page.locator('#tq-bank-overlay')).toHaveCount(0);
  });

  expect(server.db.refused).toEqual([]);
  for (const d of [a, b]) {
    expect(await d.page.evaluate(() => window.v2Queue.deadLetter().length)).toBe(0);
    expect(d.errors).toEqual([]);
    await d.context.close();
  }
});
