import { NEW_APP } from './new-app.js';

/** Opens Demo Mode and waits for its class, so a test starts with it made. A page left sooner is safe: the next one makes
    the class whole. */
export async function openDemo(page) {
  await page.goto(NEW_APP + '/login.html?demo=1');
  await page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').first().waitFor();
}

/** Demo Mode's work is dated from today, and on some days, January 1 is one, a piece a test presses on the calendar is in a
    full week, behind its "+ More". So a test that uses the calendar starts on a day when none is. */
export const onAClearDay = ({ page }) => page.clock.setSystemTime(new Date('2026-12-22T12:00:00-08:00'));
