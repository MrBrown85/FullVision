import { NEW_APP } from './new-app.js';

/** Opens Demo Mode and waits for its class, so a test starts with it made. A page left sooner is safe: the next one makes
    the class whole (e2e/new-app-demo-left-early.spec.js). */
export async function openDemo(page) {
  await page.goto(NEW_APP + '/login.html?demo=1');
  await page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').first().waitFor();
}
