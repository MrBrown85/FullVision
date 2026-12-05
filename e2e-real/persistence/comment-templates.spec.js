import { test, expect } from '@playwright/test';
import { signIn, recycleSession, signOut } from '../helpers/auth.js';
import { cleanupTestCourses } from '../helpers/course.js';

/**
 * The personal comment bank — the teacher's own sentences, kept from
 * "Suggested for Your Bank" on the Term Questionnaire. Production write
 * path is window.PersonalBank (teacher/comment-personal.js): keep(template)
 * → save_comment_template through the outbox, and remove(id) →
 * forget + purge → delete_comment_template. The table has an owner-only
 * policy and the app reads it through list_comment_templates, so the
 * tests do the same.
 *
 * Server rules these tests read back (migrations/20261031_comment_template.sql):
 * text is trimmed and 1 to 400 characters; one row per teacher and text
 * (case and edge spaces ignored): keeping the same text again updates that
 * row's slots and condition and does not add a second; uses starts at 0.
 *
 * The bank belongs to the account, not to a class, so every test deletes
 * the rows it made (texts start with "FV-PERSIST-TEST").
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

const MARK = 'FV-PERSIST-TEST';
const uuidOk = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');

test.describe('Comment bank templates — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  async function wipe(page) {
    await page.evaluate(async mark => {
      const r = await window._supabase.rpc('list_comment_templates');
      for (const t of r.data || []) {
        if (String(t.text).startsWith(mark)) await window._supabase.rpc('delete_comment_template', { p_id: t.id });
      }
    }, MARK);
  }

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
    await wipe(page);
  });

  test.afterEach(async ({ page }) => {
    // The page may sit on the login screen after a failed test.
    if (/login/.test(page.url())) await signIn(page);
    await wipe(page);
  });

  async function rows(page) {
    return page.evaluate(async mark => {
      const r = await window._supabase.rpc('list_comment_templates');
      if (r.error) throw new Error('list_comment_templates: ' + r.error.message);
      return (r.data || []).filter(t => String(t.text).startsWith(mark));
    }, MARK);
  }

  async function keep(page, t) {
    return page.evaluate(x => window.PersonalBank.keep(x), t);
  }

  /** Wait until the bank's own copy has the server's id (the save has landed). */
  async function savedId(page, text) {
    await page.waitForFunction(
      t => {
        const e = window.PersonalBank.list().find(x => x.text === t);
        return !!e && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(e.id);
      },
      text,
      { timeout: 15_000 },
    );
    return page.evaluate(t => window.PersonalBank.list().find(x => x.text === t).id, text);
  }

  test('creates and persists across sign-out', async ({ page }) => {
    const text = `${MARK} create: {name} is building steady habits in this class.`;
    await keep(page, { text, slots: ['name'], condition: { part: 'habits' } });
    await recycleSession(page);
    const got = await rows(page);
    expect(got).toHaveLength(1);
    expect(got[0].text).toBe(text);
    expect(got[0].slots).toEqual(['name']);
    expect(got[0].condition).toEqual({ part: 'habits' });
    expect(got[0].uses).toBe(0);
  });

  test('edits — keeping the same text again updates its condition, not a second row', async ({ page }) => {
    const text = `${MARK} edit: {name} explains ideas clearly in writing.`;
    await keep(page, { text, slots: ['name'], condition: { part: 'a' } });
    await savedId(page, text);
    await keep(page, {
      text: text.toUpperCase().replace('{NAME}', '{name}'),
      slots: ['name', 'count'],
      condition: { part: 'b' },
    });
    await recycleSession(page);
    const got = await rows(page);
    expect(got, 'one row per text, case ignored').toHaveLength(1);
    expect(got[0].condition, 'the later condition wins').toEqual({ part: 'b' });
    expect(got[0].slots).toEqual(['name', 'count']);
  });

  test('delete — removing a kept sentence deletes the row', async ({ page }) => {
    const keepText = `${MARK} keep: {name} shares ideas with the group.`;
    const dropText = `${MARK} drop: {name} checks work before handing it in.`;
    await keep(page, { text: keepText, slots: ['name'], condition: {} });
    await keep(page, { text: dropText, slots: ['name'], condition: {} });
    const dropId = await savedId(page, dropText);
    await savedId(page, keepText);
    expect(uuidOk(dropId)).toBe(true);
    const ok = await page.evaluate(id => window.PersonalBank.remove(id), dropId);
    expect(ok).toBe(true);
    await recycleSession(page);
    const got = await rows(page);
    expect(got.map(r => r.text)).toEqual([keepText]);
  });

  test('value round-trip — text is trimmed, slots and condition keep their shape', async ({ page }) => {
    const body = `${MARK} values: {name} reads “carefully” — café & <i>notes</i>.`;
    const condition = { part: 'reading', needs: ['c1', 'c2'], kind: { core: true, n: 2 } };
    await keep(page, { text: `  ${body}  `, slots: ['name', 'level'], condition });
    await recycleSession(page);
    const got = await rows(page);
    expect(got).toHaveLength(1);
    expect(got[0].text, 'edge spaces trimmed, characters kept').toBe(body);
    expect(got[0].slots).toEqual(['name', 'level']);
    expect(got[0].condition).toEqual(condition);
  });

  test('the app loads a kept sentence back after sign-in', async ({ page }) => {
    const text = `${MARK} load: {name} asks good questions during lessons.`;
    await keep(page, { text, slots: ['name'], condition: { part: 'x' } });
    await recycleSession(page);
    await page.evaluate(() => window.PersonalBank.load(true));
    const got = await page.evaluate(t => window.PersonalBank.list().find(x => x.text === t) || null, text);
    expect(got, 'the bank lists it from the server').not.toBeNull();
    expect(uuidOk(got.id)).toBe(true);
    expect(got.condition).toEqual({ part: 'x' });
  });

  test('race — keep then immediate signOut still reaches the database', async ({ page }) => {
    const text = `${MARK} race: {name} contributes to every discussion.`;
    await keep(page, { text, slots: ['name'], condition: {} });
    await signOut(page);
    await signIn(page);
    const got = await rows(page);
    expect(
      got.map(r => r.text),
      'sentence exists after an immediate sign-out',
    ).toEqual([text]);
  });

  test('race — remove then immediate signOut still deletes the row', async ({ page }) => {
    const text = `${MARK} race-del: {name} is ready to start on time.`;
    await keep(page, { text, slots: ['name'], condition: {} });
    const id = await savedId(page, text);
    await page.evaluate(i => window.PersonalBank.remove(i), id);
    await signOut(page);
    await signIn(page);
    expect(await rows(page)).toHaveLength(0);
  });
});
