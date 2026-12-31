// The rebuilt Bulletins page (features/bulletins/), to read. Writing is new-bulletins-write.spec.js. Each test names the lines of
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
const viewAs = page => main(page).getByRole('button', { name: 'View as Student' });
const link = (within, name) => within.getByRole('link', { name });
const tab = (page, name) => link(page.getByRole('navigation'), name);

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
      'BulletinsView as Student',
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

  test('a new one glides in, and the keyboard stays where it was (M8 S3)', async ({ page }) => {
    const gliding = () =>
      cards(page).evaluateAll(all => all.filter(each => getComputedStyle(each).animationName !== 'none').length);
    expect(await gliding()).toBe(0);
    const held = card(page, 'Lab safety form').getByRole('button', { name: 'More' });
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
      window.setStudentPageSwitch('sci8', false);
    });
    await comeBack(page);
    await expect(main(page)).toContainText('Nothing Posted YetWrite the first bulletin above.');
    await expect(main(page)).toContainText('Students cannot see Bulletins until the Student Page is turned on.');
    const settings = '/class-settings?manage=student-page&course=sci8';
    await expect(link(main(page), 'Class Settings →')).toHaveAttribute('href', settings);
    await expect(viewAs(page)).toHaveCount(0);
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
});
