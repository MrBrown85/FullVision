import { NEW_APP } from './new-app.js';

/** Opens Demo Mode and waits for its class, so a test starts with it made. A page left sooner is safe: the next one makes
    the class whole. */
export async function openDemo(page) {
  await page.goto(NEW_APP + '/login.html?demo=1');
  await page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').first().waitFor();
}

/** Sets the page's day to the middle of a month, before Demo Mode's class is made. For a spec that works on the calendar's
    month: the class is dated from the day it is made, so early in a month its work is on the month before. */
export const midMonth = page => page.clock.setSystemTime(new Date('2026-12-22T12:00:00-08:00'));
