import { NEW_APP } from './new-app.js';

/** Opens Demo Mode and waits for its whole class: a page left while the class is being made keeps a smaller one. */
export async function openDemo(page) {
  await page.goto(NEW_APP + '/login.html?demo=1');
  await page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').first().waitFor();
}
