/**
 * The server gives no answer from the moment FullVision opens, so not even who is signed in is known to it (S13). The marks
 * made meanwhile all go in once it answers, and it is never asked over and over.
 */
import './setup.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { hang, lost, ok, openPage } from './helpers/slow-server.js';

let page;
beforeAll(async () => (page = await openPage(['X', 'Y'], () => lost)));
afterAll(() => page.leave());

it('is asked at longer and longer waits, whatever is marked, and then has it all', async () => {
  await page.go(60);
  const from = page.at();
  for (let mark = 0; mark < 100; mark++) {
    page.mark('XY'[mark % 2], `early ${mark}`);
    await page.go(2);
  }
  expect(page.timesAsked(null, from)).toBeLessThanOrEqual(8);
  page.how = () => hang;
  await page.go(31);
  page.how = () => ok(8);
  await page.go(100);
  expect([Object.keys(page.inAt).length, page.dot()]).toEqual([100, 'All changes saved']);
});
