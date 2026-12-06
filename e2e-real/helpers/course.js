/**
 * Course-lifecycle helpers for real-Supabase tests.
 */

export const TEST_PREFIX = 'FV-PERSIST-TEST';

/**
 * Build a unique test course name. Prefix-scoped so cleanup is targeted;
 * timestamp-tagged so concurrent runs don't collide.
 */
export function makeCourseName(suffix) {
  return `${TEST_PREFIX}-${suffix}-${Date.now()}`;
}

/**
 * Create a course directly via the create_course RPC, bypassing the wizard.
 * Used by every spec that's not specifically testing the wizard — tests
 * should not couple themselves to the wizard's UI.
 */
export async function createTestCourse(page, name) {
  return page.evaluate(async courseName => {
    const sb = window._supabase;
    const res = await sb.rpc('create_course', {
      p_name: courseName,
      p_grade_level: '8',
      p_description: null,
      p_grading_system: 'proficiency',
      p_calc_method: 'mostRecent',
      p_decay_weight: 0.65,
      p_timezone: 'America/Vancouver',
    });
    if (res.error) throw new Error('create_course failed: ' + res.error.message);
    return res.data;
  }, name);
}

/**
 * Look up a course id by name. Returns null if missing.
 */
export async function getCourseIdByName(page, name) {
  return page.evaluate(async courseName => {
    const sb = window._supabase;
    const res = await sb.from('course').select('id').eq('name', courseName).maybeSingle();
    return res.data ? res.data.id : null;
  }, name);
}

/**
 * Delete every course owned by the test user whose name starts with the test
 * prefix. Run before each test, so each starts with no test classes left
 * from the one before. Idempotent — safe to call before every test.
 * delete_course marks the class deleted (deleted_at); list_teacher_courses
 * and the app stop showing it.
 *
 * It used to archive them instead. Archived classes stay in the account and
 * list_teacher_courses returns them, so they piled up (785 by Dec 4, about
 * 127 more per full run): re-archiving them took about a minute per test,
 * and the app drawing all of them in the class list made the wizard miss its
 * 5 s waits. Colin agreed Dec 4 that the suite deletes its own test classes.
 * Only this throwaway account's classes with the prefix are touched. A class
 * the server won't delete is archived instead, so the test still starts clean.
 */
export async function cleanupTestCourses(page) {
  await page.evaluate(async prefix => {
    const sb = window._supabase;
    if (!sb) return;
    const res = await sb.rpc('list_teacher_courses');
    if (res.error || !Array.isArray(res.data)) return;
    const targets = res.data.filter(c => c && c.name && c.name.startsWith(prefix));
    // Ten at a time: one by one, a large leftover pile takes longer than a test may.
    for (let i = 0; i < targets.length; i += 10) {
      await Promise.all(
        targets.slice(i, i + 10).map(async c => {
          const del = await sb.rpc('delete_course', { p_course_id: c.id });
          if (del.error && !c.is_archived) await sb.rpc('archive_course', { p_course_id: c.id, p_archived: true });
        }),
      );
    }
  }, TEST_PREFIX);
}

/**
 * Open a class the way a screen does before it shows it: the class's
 * roster, work and scores load into the page (loadClass, shared/data.js).
 * After a sign-in only the class the teacher last had open is loaded;
 * the app's writers find nothing to change on a class that isn't, so a
 * test that writes after recycleSession opens the class first.
 */
export async function openClass(page, courseId) {
  await page.evaluate(async cid => {
    await window.loadClass(cid);
  }, courseId);
  await page.waitForFunction(cid => window.isClassLoaded(cid), courseId, { timeout: 15_000 });
}
