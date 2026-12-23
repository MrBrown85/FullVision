// The rebuilt Bulletins page (features/bulletins/), to read. Each test names the lines of
// docs/plans/observations-bulletins-parity.md it holds. That its words and counts are today's own is
// tests/bulletins-same-as-today.test.js.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const cards = page => page.getByRole('article');
const card = (page, words) => cards(page).filter({ hasText: words });
const days = page => page.getByRole('heading', { level: 2 });
const main = page => page.getByRole('main');
const link = (within, name) => within.getByRole('link', { name });
const tab = (page, name) => link(page.getByRole('navigation'), name);

/** An address in today's FullVision, at the sample class. */
const today = (path, asks) => `https://fullvision.ca${path}?${new URLSearchParams({ course: 'sci8', ...asks })}`;

/** Reads them again, as coming back to the tab does. */
const comeBack = page => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

test.describe('in Demo Mode', () => {
  test.beforeEach(async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Bulletins').click();
    await expect(cards(page).first()).toBeVisible();
  });

  /** One more bulletin, as if posted on another device. */
  const post = (page, words) =>
    page.evaluate(body => {
      const store = JSON.parse(localStorage.getItem('gb-bulletins-sci8'));
      const now = new Date().toISOString();
      store.bulletins.push({ id: 'made', kind: 'announcement', body, posted_at: now, created_at: now, files: [] });
      localStorage.setItem('gb-bulletins-sci8', JSON.stringify(store));
    }, words);

  test('opens under the third tab, with the class list beside it and the pinned first (M1 N6 S1 T1 T7 T9 X8)', async ({
    page,
  }) => {
    await expect(page).toHaveTitle('FullVision — Bulletins');
    const names = await page.getByRole('navigation').getByRole('link').allTextContents();
    expect(names.indexOf('Bulletins')).toBe(names.indexOf('Assignments') + 1);
    const list = page.getByRole('complementary', { name: 'Student roster' });
    await expect(list.getByRole('listitem')).toHaveCount(27);
    await expect(list.getByRole('link').first()).toHaveAttribute('href', /\/student\?id=/);

    await expect(main(page).getByRole('banner').or(main(page).locator('header').first())).toHaveText(
      'BulletinsFind View as Student in Today’s FullVision',
    );
    await expect(days(page).first()).toHaveText('Pinned');
    await expect(cards(page)).toHaveCount(3);
    const form = card(page, 'Lab safety form');
    await expect(cards(page).first()).toContainText('Lab safety form');
    await expect(form).toContainText('Reminder · Until');
    await expect(form).toContainText('Seen by 25 of 27 · 2 Not Seen');
    await expect(card(page, 'Read the Cell Theory')).toContainText('❤️ 2 · 👍 14');
    await expect(card(page, 'Seen by All 27')).toContainText('Photo');
  });

  test('leads to today’s page for what it can’t do yet (N4 T3 T10)', async ({ page }) => {
    const ids = [1, 2, 3].map(n => `00000000-0000-4000-8000-00000000b00${n}`);
    const at = (within, name) => expect(link(within, name));
    await at(main(page), 'Write a Bulletin').toHaveAttribute('href', today('/bulletins', { write: '1' }));
    await at(main(page), 'View as Student').toHaveAttribute('href', today('/bulletins'));
    const [form, reading] = [card(page, 'Lab safety form'), card(page, 'Read the Cell Theory')];
    await at(form, 'Open in Today’s FullVision').toHaveAttribute('href', today('/bulletins', { seen: ids[0] }));
    await at(form, 'Cell Microscope Lab').toHaveAttribute('href', today('/assignments', { open: 'sci8a1' }));
    await at(reading, 'Cell Theory Reading').toHaveAttribute('href', today('/bulletins', { open: ids[1] }));
    await expect(reading).toContainText('PDF · Cell Theory Reading 2 Pages');

    const video = link(reading, 'Cell Theory Video');
    await expect(video).toHaveText('Cell Theory Videokhanacademy.orgStudents are asked before it opens');
    await expect(video).toHaveAttribute('target', '_blank');
    await expect(video).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('a new one glides in, and the keyboard stays where it was (M8 S3)', async ({ page }) => {
    const gliding = () =>
      cards(page).evaluateAll(all => all.filter(each => getComputedStyle(each).animationName !== 'none').length);
    expect(await gliding()).toBe(0);
    const held = link(card(page, 'Lab safety form'), 'Open in Today’s FullVision');
    await held.focus();
    await post(page, 'Bring a calculator.');
    await comeBack(page);
    await expect(card(page, 'Bring a calculator.')).toContainText('Not Seen Yet');
    await expect(days(page).nth(1)).toHaveText('Today');
    await expect(cards(page).nth(1)).toContainText('Bring a calculator.');
    expect(await gliding()).toBe(1);
    await expect(held).toBeFocused();
  });

  test('under Reduce Motion a new one fades in where it is (S3)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await post(page, 'Bring a calculator.');
    await comeBack(page);
    const start = await card(page, 'Bring a calculator.').evaluate(each => {
      each.style.animation = 'none';
      each.getBoundingClientRect();
      each.style.animation = ''; // plays it again, to be held at its first moment
      const [glide] = each.getAnimations();
      glide.pause();
      glide.currentTime = 0;
      const { opacity, transform } = getComputedStyle(each);
      return { opacity, y: new DOMMatrix(transform).m42 };
    });
    expect(start).toEqual({ opacity: '0', y: 0 });
  });

  test('keeps to 680 px, and to a narrow window, whatever is written (S4 X6)', async ({ page }) => {
    await post(page, `${'W'.repeat(300)} https://example.com/${'a'.repeat(300)}`);
    await comeBack(page);
    await expect(cards(page)).toHaveCount(4);
    for (const width of [1440, 1024, 700, 420]) {
      await page.setViewportSize({ width, height: 900 });
      const wide = await cards(page).evaluateAll(all => Math.max(...all.map(each => each.offsetWidth)));
      expect(wide).toBeLessThanOrEqual(680);
      const [over, ...sides] = await cards(page)
        .first()
        .evaluate(each => {
          const scroller = each.closest('main').firstElementChild;
          const [mine, all] = [each.getBoundingClientRect(), scroller.getBoundingClientRect()];
          return [scroller.scrollWidth - scroller.clientWidth, mine.left - all.left, all.right - mine.right];
        });
      expect(over).toBe(0);
      if (width < 700) expect(sides).toEqual([12, 12]);
    }
  });

  test('says none are posted, and that the Student Page is off (M11 N1)', async ({ page }) => {
    await page.evaluate(() => {
      localStorage.setItem('gb-bulletins-sci8', JSON.stringify({ bulletins: [], seen: {}, reactions: {} }));
      setStudentPageSwitch('sci8', false);
    });
    await comeBack(page);
    await expect(main(page)).toContainText('Nothing Posted YetWrite the first bulletin above.');
    await expect(main(page)).toContainText('Students cannot see Bulletins until the Student Page is turned on.');
    const settings = today('/dashboard', { manage: 'student-page' });
    await expect(link(main(page), 'Class Settings →')).toHaveAttribute('href', settings);
    await expect(link(main(page), 'View as Student')).toHaveCount(0);
  });

  test('passes the accessibility check, but for the colours that wait on the owner', async ({ page }) => {
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .disableRules('color-contrast')
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
  });
});

test.describe('signed in', () => {
  // Server ids: only those are asked about.
  const [ONE, TWO, ALICE, BEN, EMPTY] = [1, 2, 3, 4, 5].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
  const said = words => ({
    ...{ can_see: 1, no_card: 0, paused: 0, page_on: true, more: false },
    bulletins: [
      { id: ONE, kind: 'announcement', body: words, posted_at: '2026-10-17T04:00:00Z', files: [], can_see: 1 },
    ],
  });

  test.beforeEach(async ({ page }) => {
    await mockAuth(page);
    await page.addInitScript(
      ([course, one, two, empty]) => {
        const classes = {
          [one.cid]: { ...course, id: one.cid },
          [two.cid]: { ...course, id: two.cid, name: 'Math 9' },
          [empty]: { ...course, id: empty, name: 'Art 9' },
        };
        localStorage.setItem('gb-courses', JSON.stringify(classes));
        localStorage.setItem('gb-config', JSON.stringify({ activeCourse: one.cid }));
        for (const { cid, student } of [one, two])
          localStorage.setItem(`gb-students-${cid}`, JSON.stringify([student]));
        for (const cid of Object.keys(classes)) {
          localStorage.setItem(`gb-courseconfig-${cid}`, JSON.stringify({ student_page_enabled: true }));
          localStorage.setItem(`gb-bundle-meta-${cid}`, JSON.stringify({ studentPage: true }));
        }
      },
      [
        TEST_COURSE,
        { cid: ONE, student: { ...TEST_STUDENTS[0], id: ALICE } },
        { cid: TWO, student: { ...TEST_STUDENTS[1], id: BEN } },
        EMPTY,
      ],
    );
    // The stand-in server knows no bulletins, so the first read fails.
    await page.goto(NEW_APP + '/bulletins');
    await expect(page.getByRole('alert')).toBeVisible();
    await page.evaluate(() => {
      const { rpc } = window._supabase;
      window.__answer = {};
      window._supabase.rpc = (name, params) =>
        name === 'list_bulletins'
          ? new Promise(resolve => {
              window.__answer[params.p_course_id] = (data, error = null) => resolve({ data, error });
            })
          : rpc(name, params);
    });
  });

  const answer = async (page, cid, ...reply) => {
    await page.waitForFunction(id => window.__answer[id], cid);
    await page.evaluate(([id, all]) => window.__answer[id](...all), [cid, reply]);
  };

  test('never calls bulletins that did not load none, and Try Again brings them (M9)', async ({ page }) => {
    await expect(page.getByRole('alert')).toContainText('Bulletins Didn’t LoadTry again in a moment.');
    await expect(page.getByText('Nothing Posted Yet')).toHaveCount(0);
    await expect(link(main(page), 'View as Student')).toBeVisible(); // as today's: by the class's own setting
    await page.getByRole('button', { name: 'Try Again', exact: true }).click();
    await answer(page, ONE, said('From the server'));
    await expect(cards(page)).toContainText('From the server');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('offers nothing to write with where the server has no bulletins (M10)', async ({ page }) => {
    await expect(link(main(page), 'Write a Bulletin')).toBeVisible();
    await page.getByRole('button', { name: 'Try Again', exact: true }).click();
    await answer(page, ONE, null, { message: 'Could not find the function', code: 'PGRST202' });
    await expect(main(page)).toContainText('Bulletins are not available yet.');
    await expect(link(main(page), 'Write a Bulletin')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Try Again', exact: true })).toHaveCount(0);
  });

  test('offers no View as Student in a class with no students (N4)', async ({ page }) => {
    await page.getByRole('button', { name: 'Try Again', exact: true }).click();
    await answer(page, ONE, said('For the first class'));
    await expect(link(main(page), 'View as Student')).toBeVisible();
    await page.getByLabel('Select course').selectOption({ label: 'Art 9' });
    await answer(page, EMPTY, said('For Art 9'));
    await expect(cards(page)).toContainText('For Art 9');
    await expect(link(main(page), 'View as Student')).toHaveCount(0);
  });

  test('shows View as Student beside the notice when another device has turned the Student Page off, as today’s page does', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Try Again', exact: true }).click();
    await answer(page, ONE, { ...said('Still here'), page_on: false });
    await expect(main(page)).toContainText('Students cannot see Bulletins until the Student Page is turned on.');
    await expect(link(main(page), 'View as Student')).toBeVisible();
  });

  test('reading only: never shows one class’s bulletin on another’s page, though its answer comes late', async ({
    page,
  }) => {
    await page.getByRole('button', { name: 'Try Again', exact: true }).click();
    await page.waitForFunction(id => window.__answer[id], ONE);
    await page.getByLabel('Select course').selectOption({ label: 'Math 9' });
    await expect(page.getByRole('complementary', { name: 'Student roster' })).toContainText(TEST_STUDENTS[1].lastName);
    await answer(page, ONE, said('For the first class'));
    await page.waitForFunction(id => window.__answer[id], TWO);
    await expect(cards(page)).toHaveCount(0);
    await expect(page.getByText('For the first class')).toHaveCount(0);
    await answer(page, TWO, said('For Math 9'));
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText('For Math 9');
  });
});
