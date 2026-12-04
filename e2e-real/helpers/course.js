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
 * Archive every open course owned by the test user that starts with the test
 * prefix. archive_course is a soft-delete; the RLS-gated function leaves
 * rows in the table but flags them archived. Idempotent — safe to call
 * before every test.
 *
 * Only courses not yet archived: list_teacher_courses returns archived ones
 * too, and every test leaves one behind. On Dec 4 the account held 785, so
 * re-archiving them all, one call at a time, took most of each test's setup
 * and pushed rubric-scoring's beforeEach past the 90 s timeout.
 */
export async function archiveTestCourses(page) {
  await page.evaluate(async prefix => {
    const sb = window._supabase;
    if (!sb) return;
    const res = await sb.rpc('list_teacher_courses');
    if (res.error || !Array.isArray(res.data)) return;
    for (const c of res.data) {
      if (c && !c.is_archived && c.name && c.name.startsWith(prefix)) {
        await sb.rpc('archive_course', { p_course_id: c.id, p_archived: true });
      }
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
