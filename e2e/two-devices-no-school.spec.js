import { test, expect } from '@playwright/test';
import { mockAuth, openView } from './helpers.js';
import { appBooted } from './app-booted.js';
import { CLASS, goOffline, goOnline, seedClass, serveTo } from './newer-wins-server.js';
import { PIECES, makeStep2Server, midMonthWeekday, seedPieces, sentAll } from './step-2-server.js';

/* Two devices, one teacher: a No School day is shaded on both, and School Is On This Day works from either (the
   server move, step 2, item D; migrations/2026121602_no_school_day.sql).

   Before: the shading and the record of what the day moved were kept on the device that marked it. On another
   device the day was not shaded, and School Is On This Day there could move nothing back.

   Each device is its own browser context on one server (e2e/step-2-server.js). The day is marked with the
   calendar's own actions (AssignCalendarDays.markOff and markOn: what the day's menu calls); what is checked is
   the calendar each device draws, and the server's rows. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = CLASS.cid;
const DAY = midMonthWeekday();

async function device(browser, server) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await mockAuth(page);
  await seedClass(page);
  await seedPieces(page, DAY.date);
  await serveTo(page, server);
  const d = { context, page, errors };
  await open(d);
  return d;
}
async function open(d) {
  await d.page.goto('/assignments');
  await appBooted(d.page);
  await openView(d.page, 'calendar');
  await expect(d.page.locator('#main .acal-page')).toBeVisible();
}
const cell = (d, date) => d.page.locator('.acal-day[data-day="' + date + '"]').first();
const mark = (d, fn) => d.page.evaluate(([f, cid, n]) => window.AssignCalendarDays[f](cid, n), [fn, CID, DAY.day]);
const dueOn = d => d.page.evaluate(cid => getAssessments(cid).map(a => String(a.dueDate).slice(0, 10)), CID);
const later = () => new Promise(r => setTimeout(r, 60));

test('a No School day is shaded on both devices, and School Is On This Day moves the pieces back from either', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const server = makeStep2Server(DAY.date);
  const a = await device(browser, server);
  const b = await device(browser, server);
  const serverDue = () => PIECES.map(p => server.db.pieces[p.id].due_date);

  await test.step('A marks the day: both pieces move to the next school day, and the server has the day', async () => {
    await expect(cell(a, DAY.date)).not.toHaveClass(/is-off/);
    expect(await mark(a, 'markOff')).toBe(2);
    await expect(cell(a, DAY.date)).toHaveClass(/is-off/);
    await sentAll(a.page, expect);
    expect(serverDue()).toEqual([DAY.next, DAY.next]);
    expect(server.db.days[DAY.date]).toMatchObject({ off: true });
    expect(server.db.days[DAY.date].moves.map(m => m.aid)).toEqual(PIECES.map(p => p.id));
  });

  await test.step('B opens the calendar and sees the day shaded, with the pieces where A’s day put them', async () => {
    await open(b);
    await expect(cell(b, DAY.date)).toHaveClass(/is-off/);
    await expect(cell(b, DAY.date)).toContainText('No School');
    expect(await dueOn(b)).toEqual([DAY.next, DAY.next]);
  });

  await test.step('B chooses School Is On This Day: the pieces move back, and A sees it', async () => {
    await later();
    expect(await mark(b, 'markOn')).toBe(2);
    await expect(cell(b, DAY.date)).not.toHaveClass(/is-off/);
    await sentAll(b.page, expect);
    expect(serverDue()).toEqual([DAY.date, DAY.date]);
    expect(server.db.days[DAY.date]).toMatchObject({ off: false, moves: [] });
    await open(a);
    await expect(cell(a, DAY.date)).not.toHaveClass(/is-off/);
    expect(await dueOn(a)).toEqual([DAY.date, DAY.date]);
  });

  await test.step('the same day marked on both, A offline: one record, and the pieces moved once', async () => {
    await goOffline(a.page, a.context);
    expect(await mark(a, 'markOff')).toBe(2);
    await later();
    expect(await mark(b, 'markOff')).toBe(2);
    await sentAll(b.page, expect);
    const bs = server.db.days[DAY.date].at;
    await goOnline(a.page, a.context);
    await sentAll(a.page, expect);
    // A's record arrived last and is the older one: B's stands. The pieces sit one school day on, not two.
    expect(
      server
        .sent('set_no_school_day')
        .slice(-2)
        .map(p => p.p_is_off),
    ).toEqual([true, true]);
    expect(server.db.days[DAY.date].at).toBe(bs);
    expect(serverDue()).toEqual([DAY.next, DAY.next]);
    for (const d of [a, b]) {
      await open(d);
      await expect(cell(d, DAY.date)).toHaveClass(/is-off/);
      expect(await dueOn(d)).toEqual([DAY.next, DAY.next]);
    }
  });

  expect(server.db.refused).toEqual([]);
  for (const d of [a, b]) {
    expect(await d.page.evaluate(() => window.v2Queue.deadLetter().length)).toBe(0);
    expect(d.errors).toEqual([]);
    await d.context.close();
  }
});
