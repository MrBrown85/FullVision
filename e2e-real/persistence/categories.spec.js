import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName } from '../helpers/course.js';
import { readCourseRowCounts, queryRow } from '../helpers/db.js';
import { openAssignmentForCourse, openNewAssessmentForm } from '../helpers/ui.js';

/**
 * Categories — production write path is Class Settings' Save Categories:
 * saveCategories (shared/data-categories.ts), which puts the whole list in the
 * outbox, and the outbox sends it through save_categories. A class's weights must total 100 or it has no
 * categories (migrations/20261016_category_weights_exactly_100.sql), so a
 * row-at-a-time upsert_category is refused and these tests save lists.
 * Then they assert against Supabase and the assignment-form dropdown (the
 * read-side surface where the original bug manifested).
 */

// The class manager's save: the whole list goes into the outbox, and the page waits until the outbox has sent it.
// A new row gets a local id (uid(), as teacher/cm-edit-actions.ts _cmCatSaveNow gives one) until the server's lands;
// the ids returned are the server's. A row with no id at all is one the server can't re-key or delete.
async function saveCategoryList(page, courseId, rows) {
  const res = await page.evaluate(
    async ({ cid, rows }) => {
      window.saveCategories(
        cid,
        rows.map((r, i) => ({ ...r, id: r.id || window.uid(), displayOrder: i })),
      );
      await window.waitForPendingSyncs(15_000);
      const ids = window.getCategories(cid).map(c => c.id);
      return { ok: true, ids, rekeyed: ids.every(id => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(id || '')) };
    },
    { cid: courseId, rows },
  );
  expect(res, 'Save Categories answer, every row on its server id').toMatchObject({ ok: true, rekeyed: true });
  return res.ids;
}

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Categories — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  test('creates and persists across sign-out', async ({ page }) => {
    const courseId = await createTestCourse(page, makeCourseName('cats-create'));
    await saveCategoryList(page, courseId, [{ name: 'Probe Cat', weight: 100 }]);

    await recycleSession(page);
    const counts = await readCourseRowCounts(page, { courseId });
    expect(counts.categories, 'category must persist').toBeGreaterThan(0);
  });

  test('edits and persists across sign-out', async ({ page }) => {
    const courseId = await createTestCourse(page, makeCourseName('cats-edit'));
    const first = [
      { name: 'Original', weight: 25 },
      { name: 'Other', weight: 75 },
    ];
    const ids = await saveCategoryList(page, courseId, first);
    expect(ids, 'category ids returned').toHaveLength(2);
    const catId = ids[0];

    // Rename one and move the weights, the way Save Categories sends it.
    await saveCategoryList(page, courseId, [
      { id: ids[0], name: 'Edited', weight: 75 },
      { id: ids[1], name: 'Other', weight: 25 },
    ]);

    await recycleSession(page);
    const row = await queryRow(page, 'category', 'name, weight', { id: catId });
    expect(row, 'category row exists after edit + sign-out').not.toBeNull();
    expect(row.name).toBe('Edited');
    expect(Number(row.weight)).toBe(75);
  });

  test('deletes and persists across sign-out', async ({ page }) => {
    const courseId = await createTestCourse(page, makeCourseName('cats-delete'));
    const ids = await saveCategoryList(page, courseId, [{ name: 'Doomed', weight: 100 }]);
    expect(ids, 'category id returned').toHaveLength(1);

    // Saving the list without it deletes it.
    await saveCategoryList(page, courseId, []);

    await recycleSession(page);
    const counts = await readCourseRowCounts(page, { courseId });
    expect(counts.categories, 'category must be gone after delete + sign-out').toBe(0);
  });

  test('race-immediate-signOut — saveCategories must land before localStorage clears', async ({ page }) => {
    const courseId = await createTestCourse(page, makeCourseName('cats-race'));
    // Fire the save and IMMEDIATELY recycle (no manual wait). window.signOut
    // calls waitForPendingSyncs() before clearing local data; this
    // confirms the save was tracked.
    await page.evaluate(cid => {
      // Intentionally no `await` — fire and immediately fall through to
      // the recycleSession call, mirroring the real "click Save then click
      // Sign Out" race.
      window.saveCategories(cid, [{ name: 'Race Cat', weight: 100, displayOrder: 0 }]);
    }, courseId);
    await recycleSession(page);

    const counts = await readCourseRowCounts(page, { courseId });
    expect(counts.categories, 'category must reach Supabase even with immediate sign-out').toBeGreaterThan(0);
  });

  test('value round-trip — categories surface in the assignment-form dropdown after sign-in', async ({ page }) => {
    const courseId = await createTestCourse(page, makeCourseName('cats-roundtrip'));
    await saveCategoryList(page, courseId, [
      { name: 'Labs', weight: 40 },
      { name: 'Quizzes', weight: 30 },
      { name: 'Projects', weight: 30 },
    ]);

    // The bug's read-side surface: get_gradebook payload must include
    // categories, _cache.categories must hydrate, and #af-category must
    // contain options 1..N+placeholder.
    await recycleSession(page);
    await openAssignmentForCourse(page, courseId);
    await openNewAssessmentForm(page);

    const optionTexts = await page.$$eval('#af-category option', opts => opts.map(o => o.textContent.trim()));
    expect(optionTexts, 'all three category names round-trip into the dropdown').toEqual(
      expect.arrayContaining(['Labs', 'Quizzes', 'Projects']),
    );
    expect(optionTexts.length).toBeGreaterThan(3); // 3 + the "No Category" placeholder
  });
});
