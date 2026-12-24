// The harness itself: the made-up teacher signs in on the app's own page and the class comes from the database. If this is
// red, read it before any other.
import { expect, test } from './saves.js';

test('the made-up teacher signs in, and the class comes from the database', async ({ page, database }) => {
  await expect(page.getByRole('link', { name: 'Ada Birch', exact: true })).toBeVisible();
  await expect(page.getByRole('columnheader').filter({ hasText: 'Points Quiz' })).toBeVisible();
  expect(await database.rows('enrollment', { course_id: database.course })).toHaveLength(4);
});
