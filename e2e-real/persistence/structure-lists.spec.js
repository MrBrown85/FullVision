import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';

/**
 * Class structure, part 2: dragging a category to a new place, and deleting a
 * module.
 *
 * Production write path:
 *   Class Settings' drag to reorder → saveCategories with the list in its new
 *     order (shared/data-categories.ts), sent through the outbox; the page waits
 *     until the outbox has sent it.
 *   Assignments' Delete Module → saveModules without the module
 *     (shared/data-student-records.ts) → delete_module, then saveAssessments
 *     for the work that sat in it.
 *
 * Not tested here, because no screen calls them: delete_category (Save
 * Categories deletes through save_categories, which categories.spec.js
 * covers), reorder_modules, reorder_roster, save_assessment_tags and
 * duplicate_assessment. See the pull request.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

function uid(prefix) {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
}

test.describe('Class structure: categories and modules — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  /** Three categories saved the way Save Categories saves them; the rows as the screen holds them. */
  async function seedCategories(page, suffix) {
    const courseId = await createTestCourse(page, makeCourseName(`struct-cat-${suffix}`));
    const rows = [
      { name: 'Labs', weight: 40 },
      { name: 'Quizzes', weight: 35 },
      { name: 'Projects', weight: 25 },
    ];
    const ids = await page.evaluate(
      async ({ cid, rows }) => {
        window.saveCategories(
          cid,
          rows.map((r, i) => ({ ...r, displayOrder: i })),
        );
        await window.waitForPendingSyncs(15_000);
        return window.getCategories(cid).map(c => c.id);
      },
      { cid: courseId, rows },
    );
    expect(ids, 'category ids as the server gave them').toHaveLength(3);
    const opened = rows.map((r, i) => ({ ...r, id: ids[i], displayOrder: i }));
    return { courseId, opened };
  }

  /** A drag to a new place: the whole list, in the new order, saved and sent. */
  function dragTo(page, ctx, order, wait = true) {
    const rows = order.map((name, i) => ({ ...ctx.opened.find(r => r.name === name), displayOrder: i }));
    return page.evaluate(
      async ({ cid, rows, wait }) => {
        window.saveCategories(cid, rows);
        if (wait) await window.waitForPendingSyncs(15_000);
        return { ok: true };
      },
      { cid: ctx.courseId, rows, wait },
    );
  }

  async function categoryOrder(page, courseId) {
    return page.evaluate(async cid => {
      const r = await window._supabase
        .from('category')
        .select('name, weight, display_order')
        .eq('course_id', cid)
        .order('display_order');
      if (r.error) throw new Error('category read: ' + r.error.message);
      return r.data.map(c => ({ name: c.name, weight: Number(c.weight), order: c.display_order }));
    }, courseId);
  }

  test('Categories reordered — reorder_categories', async ({ page }) => {
    const ctx = await seedCategories(page, 'order');
    expect(await dragTo(page, ctx, ['Projects', 'Labs', 'Quizzes'])).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    expect(await categoryOrder(page, ctx.courseId)).toEqual([
      { name: 'Projects', weight: 25, order: 0 },
      { name: 'Labs', weight: 40, order: 1 },
      { name: 'Quizzes', weight: 35, order: 2 },
    ]);
  });

  test('Categories reordered twice — the later order wins, names and weights unchanged', async ({ page }) => {
    const ctx = await seedCategories(page, 'twice');
    expect(await dragTo(page, ctx, ['Quizzes', 'Projects', 'Labs'])).toMatchObject({ ok: true });
    // The screen hands the next drag the list it holds now.
    ctx.opened = ['Quizzes', 'Projects', 'Labs'].map((name, i) => ({
      ...ctx.opened.find(r => r.name === name),
      displayOrder: i,
    }));
    expect(await dragTo(page, ctx, ['Labs', 'Quizzes', 'Projects'])).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    expect((await categoryOrder(page, ctx.courseId)).map(c => c.name)).toEqual(['Labs', 'Quizzes', 'Projects']);
    // The categories still read back the same weights through the assignment form's source.
    const weights = await page.evaluate(cid => window.getCategories(cid).map(c => c.weight), ctx.courseId);
    expect(weights).toEqual([40, 35, 25]);
  });

  test('race-immediate-signOut — a drag to a new place must land', async ({ page }) => {
    const ctx = await seedCategories(page, 'race');
    // No wait: the drag, then Sign Out at once.
    await dragTo(page, ctx, ['Quizzes', 'Projects', 'Labs'], false);
    await recycleSession(page);
    expect((await categoryOrder(page, ctx.courseId)).map(c => c.name)).toEqual(['Quizzes', 'Projects', 'Labs']);
  });

  async function seedModules(page, suffix) {
    const courseId = await createTestCourse(page, makeCourseName(`struct-mod-${suffix}`));
    await openClass(page, courseId);
    const mods = [
      { id: uid('mod'), name: 'Unit One', color: '#dc2626', sortOrder: 0 },
      { id: uid('mod'), name: 'Unit Two', color: '#16a34a', sortOrder: 1 },
      { id: uid('mod'), name: 'Unit Three', color: '#7c3aed', sortOrder: 2 },
    ].map(m => ({ ...m, created: new Date().toISOString() }));
    await page.evaluate(
      async ({ cid, mods }) => {
        await window.saveModules(cid, mods);
        await window.waitForPendingSyncs(15_000);
      },
      { cid: courseId, mods },
    );
    return courseId;
  }

  async function moduleRows(page, courseId) {
    return page.evaluate(async cid => {
      const r = await window._supabase
        .from('module')
        .select('id, name, color, display_order')
        .eq('course_id', cid)
        .order('display_order');
      if (r.error) throw new Error('module read: ' + r.error.message);
      return r.data;
    }, courseId);
  }

  test('Delete a module — delete_module removes that module only', async ({ page }) => {
    const courseId = await seedModules(page, 'delete');
    const before = await moduleRows(page, courseId);
    expect(before.map(m => m.name)).toEqual(['Unit One', 'Unit Two', 'Unit Three']);
    const doomed = before[1].id;
    // Delete Module: the list without it.
    await page.evaluate(
      ({ cid, doomed }) =>
        window.saveModules(
          cid,
          window.getModules(cid).filter(m => m.id !== doomed),
        ),
      { cid: courseId, doomed },
    );
    await cycle(page, courseId);
    const after = await moduleRows(page, courseId);
    expect(after.map(m => m.id)).toEqual([before[0].id, before[2].id]);
    expect(after.map(m => m.name)).toEqual(['Unit One', 'Unit Three']);
  });

  test('Delete a module with work in it — the work stays, out of the module', async ({ page }) => {
    const courseId = await seedModules(page, 'delete-work');
    const [one, two] = await moduleRows(page, courseId);
    await page.evaluate(
      async ({ cid, moduleId }) => {
        window.saveAssessments(cid, [
          {
            id: 'asmt-' + Date.now().toString(36),
            title: 'Work In A Module',
            date: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Vancouver' }),
            type: 'summative',
            categoryId: null,
            tagIds: [],
            scoreMode: 'proficiency',
            maxPoints: null,
            weight: 1,
            moduleId,
          },
        ]);
        await window.waitForPendingSyncs(15_000);
      },
      { cid: courseId, moduleId: two.id },
    );
    const inModule = await page.evaluate(async cid => {
      const r = await window._supabase.from('assessment').select('module_id').eq('course_id', cid);
      if (r.error) throw new Error('assessment read: ' + r.error.message);
      return r.data.map(a => a.module_id);
    }, courseId);
    expect(inModule, 'the work was in the module before it was deleted').toEqual([two.id]);
    // The screen's Delete Module: the list without it, then the work without its module.
    await page.evaluate(
      async ({ cid, moduleId }) => {
        window.saveModules(
          cid,
          window.getModules(cid).filter(m => m.id !== moduleId),
        );
        const list = window.getAssessments(cid);
        list.forEach(a => {
          if (a.moduleId === moduleId) delete a.moduleId;
        });
        window.saveAssessments(cid, list);
      },
      { cid: courseId, moduleId: two.id },
    );
    await cycle(page, courseId);
    expect((await moduleRows(page, courseId)).map(m => m.id)).not.toContain(two.id);
    const work = await page.evaluate(async cid => {
      const r = await window._supabase.from('assessment').select('title, module_id').eq('course_id', cid);
      if (r.error) throw new Error('assessment read: ' + r.error.message);
      return r.data;
    }, courseId);
    expect(work, 'the work stays, with no module').toEqual([{ title: 'Work In A Module', module_id: null }]);
    expect(one.id).toBeTruthy();
  });

  test('race-immediate-signOut — Delete Module must land', async ({ page }) => {
    const courseId = await seedModules(page, 'race');
    const before = await moduleRows(page, courseId);
    await page.evaluate(
      ({ cid, doomed }) => {
        window.saveModules(
          cid,
          window.getModules(cid).filter(m => m.id !== doomed),
        );
      },
      { cid: courseId, doomed: before[0].id },
    );
    await recycleSession(page);
    expect((await moduleRows(page, courseId)).map(m => m.name)).toEqual(['Unit Two', 'Unit Three']);
  });

  test('value round-trip — what stays keeps its name, colour and place', async ({ page }) => {
    const courseId = await seedModules(page, 'roundtrip');
    const before = await moduleRows(page, courseId);
    await page.evaluate(
      ({ cid, doomed }) =>
        window.saveModules(
          cid,
          window.getModules(cid).filter(m => m.id !== doomed),
        ),
      { cid: courseId, doomed: before[0].id },
    );
    await cycle(page, courseId);
    const after = await moduleRows(page, courseId);
    expect(after.map(m => ({ name: m.name, color: m.color }))).toEqual([
      { name: 'Unit Two', color: '#16a34a' },
      { name: 'Unit Three', color: '#7c3aed' },
    ]);
    // Read back through the app: the same two modules, in order.
    expect(await page.evaluate(cid => window.getModules(cid).map(m => m.name), courseId)).toEqual([
      'Unit Two',
      'Unit Three',
    ]);
  });
});
