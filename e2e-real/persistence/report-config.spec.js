import { test, expect } from '@playwright/test';
import { signIn, recycleSession, signOut } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';

/**
 * Report settings — the class's report config (which blocks print, the
 * "one report" wording, the comment settings). Production write path is
 * saveReportConfig(cid, config) (shared/data-term-ratings.js), which the
 * Progress Reports page (_saveReportConfig), the Term Questionnaire's
 * comment settings (_saveSettings) and Use This Wording in Other Classes
 * (teacher/report-one-copy.js) all call: save_report_config(p_course_id,
 * p_blocks_config, p_preset). A `_preset` key on the config is split out
 * to p_preset; every other key is stored whole in blocks_config.
 *
 * Server rules these tests read back (migrations/baseline/30-functions.sql):
 * the preset is brief, standard, detailed or custom ('custom' when none is
 * given), and a save replaces the whole blocks_config (no merge).
 *
 * Not covered: toggle_report_block and apply_report_preset. Both have a
 * window.v2 wrapper (shared/data-rpc-wrappers.js) that no screen calls.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Report settings — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function save(page, cid, config) {
    await page.evaluate(({ cid, config }) => window.saveReportConfig(cid, config), { cid, config });
  }

  async function configRow(page, cid) {
    return page.evaluate(async cid => {
      const r = await window._supabase
        .from('report_config')
        .select('preset, blocks_config')
        .eq('course_id', cid)
        .maybeSingle();
      if (r.error) throw new Error('report_config read: ' + r.error.message);
      return r.data;
    }, cid);
  }

  test('creates and persists across sign-out', async ({ page }) => {
    const cid = await createTestCourse(page, makeCourseName('rc-create'));
    await save(page, cid, { showAttendance: false, showComment: true });
    await recycleSession(page);
    const row = await configRow(page, cid);
    expect(row, 'report_config row exists').not.toBeNull();
    expect(row.blocks_config.showAttendance).toBe(false);
    expect(row.blocks_config.showComment).toBe(true);
    expect(row.preset, 'no preset given means custom').toBe('custom');
  });

  test('edits — a second save replaces the first whole', async ({ page }) => {
    const cid = await createTestCourse(page, makeCourseName('rc-edit'));
    await save(page, cid, { showAttendance: false, showComment: true });
    await save(page, cid, { showComment: false, showHabits: true });
    await recycleSession(page);
    const row = await configRow(page, cid);
    expect(row.blocks_config.showComment, 'second value persists').toBe(false);
    expect(row.blocks_config.showHabits).toBe(true);
    expect(row.blocks_config, 'the first save is replaced, not merged').not.toHaveProperty('showAttendance');
  });

  test('preset — _preset goes to the preset column, not into the blocks', async ({ page }) => {
    const cid = await createTestCourse(page, makeCourseName('rc-preset'));
    await save(page, cid, { _preset: 'brief', showHabits: false });
    await recycleSession(page);
    let row = await configRow(page, cid);
    expect(row.preset).toBe('brief');
    expect(row.blocks_config).not.toHaveProperty('_preset');
    expect(row.blocks_config.showHabits).toBe(false);

    await save(page, cid, { showHabits: true });
    await recycleSession(page);
    row = await configRow(page, cid);
    expect(row.preset, 'a save with no preset goes back to custom').toBe('custom');
  });

  test('reset — saving an empty config clears every block', async ({ page }) => {
    const cid = await createTestCourse(page, makeCourseName('rc-reset'));
    await save(page, cid, { showAttendance: false, one: { wording: { closing: 'x' } } });
    await save(page, cid, {});
    await recycleSession(page);
    const row = await configRow(page, cid);
    expect(row, 'the row stays').not.toBeNull();
    expect(Object.keys(row.blocks_config)).toEqual([]);
  });

  test('value round-trip — nested wording, comment settings, unicode, and the app reads it back', async ({ page }) => {
    const cid = await createTestCourse(page, makeCourseName('rc-values'));
    const config = {
      showAttendance: true,
      commentSettings: {
        closing: 'Thank you for a thoughtful term — keep it up.',
        support: ['Reading', 'Writing'],
        count: 3,
        nested: { deep: { flag: false, note: 'café “quoted”' } },
      },
      one: { wording: { intro: 'Hello <b>there</b> & welcome' } },
    };
    await save(page, cid, config);
    await recycleSession(page);
    const row = await configRow(page, cid);
    expect(row.blocks_config).toEqual(config);

    await openClass(page, cid);
    const app = await page.evaluate(c => window.getReportConfig(c), cid);
    expect(app, 'the app loads the saved config back after sign-in').not.toBeNull();
    expect(app.commentSettings).toEqual(config.commentSettings);
    expect(app.one).toEqual(config.one);
  });

  test('race — save then immediate signOut still reaches the database', async ({ page }) => {
    const cid = await createTestCourse(page, makeCourseName('rc-race'));
    await save(page, cid, { showHabits: false, marker: 'race' });
    await signOut(page);
    await signIn(page);
    const row = await configRow(page, cid);
    expect(row, 'report_config row exists after an immediate sign-out').not.toBeNull();
    expect(row.blocks_config.marker).toBe('race');
    expect(row.blocks_config.showHabits).toBe(false);
  });
});
