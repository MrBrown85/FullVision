import { test, expect } from '@playwright/test';
import { mockAuth } from './helpers.js';
import { appBooted } from './app-booted.js';
import { CLASS, goOffline, seedClass, serveTo } from './newer-wins-server.js';
import { PIECES, TAG, makeStep2Server, midMonthWeekday, seedPieces } from './step-2-server.js';

/* Print Reports with the network gone, a mark still to send, and the class opened again since: it waits to be checked
   with the server. Print waited too, until the mark was sent, so it did nothing, for good. It asks now, as it does
   offline with nothing to send. */
test.use({ viewport: { width: 1440, height: 900 } });

const CID = CLASS.cid;
const MAYA = CLASS.students[0].id;
const OTHER = 'c1a55e00-0000-4000-8000-0000005e17e2';
const DAY = midMonthWeekday().date;

test('offline with a mark unsent, Print Reports asks, then prints what this device has', async ({ page, context }) => {
  await mockAuth(page);
  await seedClass(page);
  await seedPieces(page, DAY);
  await page.addInitScript(id => {
    const courses = JSON.parse(localStorage.getItem('gb-courses'));
    if (!courses[id]) localStorage.setItem('gb-courses', JSON.stringify({ ...courses, [id]: { id, name: 'Art 8' } }));
  }, OTHER);
  await serveTo(page, makeStep2Server(DAY));
  await page.goto('/dashboard');
  await appBooted(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await goOffline(page, context);

  await page.evaluate(
    ([cid, sid, aid, tag]) => {
      Grader.setLevel(cid, sid, aid, tag, 4);
      window.__did = [];
      window.confirm = words => window.__did.push(words) > 1; // no to the first question, yes to the next
      window.print = () => window.__did.push(document.querySelector('#rb-preview').textContent);
      window.Router.navigate('/reports?course=' + cid + '&tab=progress');
    },
    [CID, MAYA, PIECES[0].id, TAG],
  );
  await expect.poll(() => page.evaluate(() => window.v2Queue.stats().queued)).toBeGreaterThan(0);
  const report = page.locator('#rb-preview');
  await expect(report).toContainText('Lab Report');
  const classes = page.getByRole('combobox', { name: 'Select course' });
  for (const id of [OTHER, CID]) {
    await classes.selectOption(id);
    await expect.poll(() => page.evaluate(() => getActiveCourse())).toBe(id);
  }
  await expect(report).toContainText('Lab Report');

  const did = () => page.evaluate(() => window.__did);
  const print = async () => {
    await page.getByRole('button', { name: 'Print Reports' }).click();
    await page.locator('#pb-who').click();
    await page.getByRole('menuitemradio', { name: /^All Students/ }).click();
    await page.locator('#issue-overlay [data-pb="print"]').click();
    await expect(page.locator('#issue-overlay')).toHaveCount(0);
  };
  const ASKED = "Couldn't confirm this class is up to date. Print the saved copy anyway?";

  await print();
  await expect.poll(did).toEqual([ASKED]);
  await print();
  await expect.poll(did).toEqual([ASKED, ASKED, expect.stringMatching(/Maya Okafor.*Lab Report.*Extending/s)]);
});
