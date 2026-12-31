// The rebuilt Student page (features/student/): its header, the students either side, and its tabs. Each test names the
// lines of docs/plans/student-parity.md it holds. Every figure is held to today's by tests/student-same-as-today.test.js.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const main = page => page.getByRole('main');
const heading = page => main(page).getByRole('heading', { level: 1 });
const roster = page => page.getByRole('complementary', { name: 'Student roster' });
const row = (page, name) => roster(page).getByRole('link', { name });
const tab = (page, name) => page.getByRole('tab', { name });
const chosen = page => page.getByRole('tab', { selected: true });
const step = (page, way) => page.getByRole('button', { name: new RegExp(`^${way} Student`) });
const at = asks => `${NEW_APP}/student?${new URLSearchParams(asks)}`;
const asked = (page, name) => new URL(page.url()).searchParams.get(name);

/** Changes what one of the class's saved parts holds, then opens this link. */
async function openWith(page, part, change, asks) {
  await page.evaluate(
    ([key, code]) => {
      const held = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify(new Function('held', `return (${code})(held)`)(held) ?? held));
    },
    [`gb-${part}`, String(change)],
  );
  await page.goto(at(asks));
}

test.beforeEach(({ page }) => openDemo(page));

test('a link opens its student on the tab it names, or the last one opened here (A1 A2 A3 D3)', async ({ page }) => {
  await page.goto(at({ id: 'st1', course: 'sci8' }));
  await expect(heading(page)).toHaveText('Cece Adeyemi');
  await expect(page).toHaveTitle('FullVision — Cece Adeyemi');
  await expect(chosen(page)).toContainText('Overview');
  await expect(
    page.getByRole('navigation').getByRole('link', { name: 'Dashboard', exact: true }).first(),
  ).toHaveAttribute('aria-current', 'page');

  await tab(page, /^Grades/).click();
  expect(asked(page, 'tab')).toBe('grades');
  await page.reload();
  await expect(chosen(page)).toContainText('Grades');
  await page.goto(at({ id: 'st2', course: 'sci8' }));
  await expect(chosen(page)).toContainText('Grades');
  for (const [asks, name] of [
    [{ tab: 'comps' }, 'Competencies'],
    [{ tab: 'goals' }, 'Learner Profile'],
    [{ tab: 'breakdown' }, 'Grades'],
    [{ ob: 'any' }, 'Observations'],
  ]) {
    await page.goto(at({ id: 'st2', course: 'sci8', ...asks }));
    await expect(chosen(page)).toContainText(name);
  }
});

test('says so when the student isn’t in the class (A5)', async ({ page }) => {
  await page.goto(at({ id: 'nobody', course: 'sci8' }));
  await expect(heading(page)).toHaveText('Student not found');
  await expect(main(page)).toContainText('This student may have been removed or the link is outdated.');
  await main(page).getByRole('link', { name: 'Back to Dashboard' }).click();
  await expect(page).toHaveURL(`${NEW_APP}/dashboard`);
});

test('a link to one observation keeps its tab for the next student in the list (A6)', async ({ page }) => {
  await page.goto(at({ id: 'st1', course: 'sci8', tab: 'overview' }));
  await tab(page, /^Grades/).click();
  await page.goto(at({ id: 'st1', course: 'sci8', ob: 'any' }));
  await expect(chosen(page)).toContainText('Observations');
  await roster(page).getByRole('link').nth(1).click();
  await expect(heading(page)).not.toHaveText('Cece Adeyemi');
  await expect(chosen(page)).toContainText('Observations');
});

test('goes from student to student by the list and the arrows, on the same tab (A6 B1 B2)', async ({ page }) => {
  await row(page, 'Cece Adeyemi').click();
  await expect(row(page, 'Cece Adeyemi')).toHaveAttribute('aria-current', 'page');
  await expect(step(page, 'Previous')).toBeDisabled();
  await tab(page, /^Competencies/).click();

  const next = await step(page, 'Next').getAttribute('aria-label');
  await expect(step(page, 'Next')).toHaveAttribute('title', next);
  await step(page, 'Next').click();
  await expect(heading(page)).toHaveText(next.replace('Next Student: ', ''));
  await expect(chosen(page)).toContainText('Competencies');
  await step(page, 'Previous').click();
  await expect(heading(page)).toHaveText('Cece Adeyemi');

  const names = roster(page).getByRole('link');
  await names.nth(-2).click();
  await step(page, 'Next').press('Enter');
  await expect(names.last()).toHaveAttribute('aria-current', 'page');
  await expect(step(page, 'Next')).toBeFocused(); // at the end, and the keyboard keeps its place
  await page.goBack();
  await page.goBack();

  await roster(page).getByRole('link').last().click();
  await expect(step(page, 'Next')).toBeDisabled();
  await expect(chosen(page)).toContainText('Competencies');
  await page.goBack();
  await expect(heading(page)).toHaveText('Cece Adeyemi');

  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Dashboard' }).press('Enter');
  await expect(page).toHaveURL(`${NEW_APP}/dashboard`);
});

/** Demo Mode's class twice over, the second one perhaps archived. */
const addTwin = (page, isArchived = false) =>
  page.evaluate(archived => {
    for (const key of Object.keys(localStorage).filter(name => name.endsWith('-sci8')))
      localStorage.setItem(key.replace(/sci8$/, 'twin'), localStorage.getItem(key));
    const course = (id, name) => ({ id, name, gradingSystem: 'proficiency' });
    const both = { sci8: course('sci8', 'First Class'), twin: { ...course('twin', 'Second Class'), archived } };
    localStorage.setItem('gb-courses', JSON.stringify(both));
  }, isArchived);

test('a link opens another class first, and picking a class goes to its Dashboard (A1 A7)', async ({ page }) => {
  await addTwin(page);
  const picked = page.getByLabel('Select course').getByRole('option', { selected: true });
  await page.goto(at({ id: 'st1', course: 'twin' }));
  await expect(heading(page)).toHaveText('Cece Adeyemi');
  await expect(picked).toHaveText('Second Class');
  await page.getByLabel('Select course').selectOption('First Class');
  await expect(page).toHaveURL(`${NEW_APP}/dashboard`);
  await expect(picked).toHaveText('First Class');
});

test('leaving while another class loads stays left (A7)', async ({ page }) => {
  await addTwin(page);
  await page.goto(at({ id: 'st1', course: 'sci8' }));
  await page.getByLabel('Select course').selectOption('Second Class');
  await page.getByRole('link', { name: 'Observations', exact: true }).click();
  await expect(page.getByLabel('Select course').getByRole('option', { selected: true })).toHaveText('Second Class');
  await expect(page).toHaveURL(`${NEW_APP}/observations`);
});

// As on today's page, everything about them shows and can still be changed, and the pages it leads to stay in the class.
test('an archived class’s student has that class’s marks, and changes save to it alone (A1)', async ({ page }) => {
  const picked = page.getByLabel('Select course').getByRole('option', { selected: true });
  const panel = page.getByRole('tabpanel');
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(at({ id: 'st1', course: 'sci8', tab: 'grades' }));
  await expect(panel).toContainText('Course Grade');
  const marks = await panel.innerText();
  await addTwin(page, true);
  await page.evaluate(() => localStorage.setItem('gb-scores-sci8', '{}'));
  await page.goto(at({ id: 'st1', course: 'sci8', tab: 'grades' }));
  await expect(panel).toContainText('Course Grade');
  expect(await panel.innerText()).not.toBe(marks);

  await page.goto(at({ id: 'st1', course: 'twin', tab: 'grades' }));
  await expect(picked).toHaveText('Second Class');
  await expect.poll(() => panel.innerText()).toBe(marks);
  await tab(page, /^Competencies/).click();
  await panel.getByRole('button', { name: /^Sustained Inquiry/ }).click();
  await button('Override Proficiency').click();
  await button('4 Extending').click();
  await page.getByLabel('Reason (required)').fill('Seen in class');
  await button('Save Override').click();
  await expect(button('Edit Override')).toBeVisible();
  const kept = await page.evaluate(() => ['twin', 'sci8'].map(id => JSON.stringify(window.getOverrides(id))));
  expect(kept.map(words => words.includes('Seen in class'))).toEqual([true, false]);

  await tab(page, /^Grades/).click();
  await panel.getByRole('link', { name: 'Open in Gradebook' }).click();
  await expect(page).toHaveURL(`${NEW_APP}/gradebook`);
  await expect(picked).toHaveText('Second Class');
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard', exact: true }).first().click();
  await expect(picked).toHaveText('First Class');
});

test('counts the year so far, whatever term was in view (A8)', async ({ page }) => {
  await page.goto(at({ id: 'st1', course: 'sci8', tab: 'overview' }));
  await expect(chosen(page)).toBeVisible();
  const shown = await main(page).locator('header:has(h1), [role=tablist]').allInnerTexts();
  await page.getByRole('navigation').getByRole('link', { name: 'Reporting', exact: true }).click();
  const report = page.getByLabel('Report', { exact: true }).and(page.locator('select'));
  await report.selectOption({ label: 'Term 1' });
  await expect(report).toHaveValue('1');
  await page.getByRole('navigation').getByRole('link', { name: 'Bulletins', exact: true }).click();
  await expect(page.getByRole('tab', { selected: true })).toHaveCount(0);
  await row(page, 'Cece Adeyemi').click();
  await expect(chosen(page)).toBeVisible();
  await expect.poll(() => main(page).locator('header:has(h1), [role=tablist]').allInnerTexts()).toEqual(shown);
});

test('says who the student is, and copies their number (C1 C2 C3 C4 C10)', async ({ page, context, browserName }) => {
  // Each browser knows its own permissions; Firefox has none for the clipboard.
  const allowed = { chromium: ['clipboard-read', 'clipboard-write'], webkit: ['clipboard-read'], firefox: [] };
  await context.grantPermissions(allowed[browserName], { origin: NEW_APP });
  const change = all => void Object.assign(all[0], { designations: ['A', 'ELL'], dateOfBirth: '2012-04-11' });
  await openWith(page, 'students-sci8', change, { id: 'st1', course: 'sci8' });
  const tag = main(page).getByText('A Physically Dependent', { exact: true });
  await expect(tag).toHaveAttribute('title', 'A — Physically Dependent · IEP Required · Modified Program');
  for (const words of ['IEP', 'Modified', 'ELL English Language Learner', 'she/her', 'Apr 11, 2012'])
    await expect(main(page).getByText(words, { exact: true })).toBeVisible();
  await expect(main(page)).not.toContainText('@');
  await expect(main(page)).toContainText(/she\/her.*STU-201.*Apr 11, 2012/s);

  await page.getByRole('button', { name: 'Student number STU-201, copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied!' })).toBeVisible();
  await expect(main(page).getByRole('status').filter({ hasText: 'Copied!' })).toBeAttached();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('STU-201');
  await expect(page.getByRole('button', { name: 'Student number STU-201, copy' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Write Comments' })).toHaveAttribute(
    'href',
    /\/reports\?course=sci8&tab=questionnaire&student=st1$/,
  );

  const none = all => void Object.assign(all[0], { pronouns: '', studentNumber: '', dateOfBirth: '' });
  await openWith(page, 'students-sci8', none, { id: 'st1', course: 'sci8' });
  await expect(page.getByRole('link', { name: 'Write Comments' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Student number/ })).toHaveCount(0);
  await expect(main(page).getByTitle('Birthday')).toHaveCount(0);
});

test('says Copied! of the number that was copied, not of the next student’s (C4)', async ({
  page,
  context,
  browserName,
}) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-write'], { origin: NEW_APP });
  await page.goto(at({ id: 'st1', course: 'sci8' }));
  await page.getByRole('button', { name: /^Student number/ }).click();
  await expect(page.getByRole('button', { name: 'Copied!' })).toBeVisible();
  await step(page, 'Next').click();
  await expect(heading(page)).not.toHaveText('Cece Adeyemi');
  // Asked once: it goes by itself after a second and a half.
  expect(await page.getByRole('button', { name: 'Copied!' }).count()).toBe(0);
});

test('counts work missing, excused and late, only when there is some (C6 D4)', async ({ page }) => {
  await openWith(page, 'statuses-sci8', () => ({}), { id: 'st1', course: 'sci8' });
  await expect(tab(page, /^Overview/)).toHaveText('Overview0 Missing');
  await expect(
    main(page)
      .getByText(/^\d+ (Missing|Excused|Late)$/)
      .filter({ visible: true }),
  ).toHaveCount(1);

  const titles = await page.evaluate(() => JSON.parse(localStorage.getItem('gb-assessments-sci8')).map(a => a.title));
  const some = () => ({ 'st1:sci8a1': 'NS', 'st1:sci8a2': 'NS', 'st1:sci8a3': 'EXC', 'st1:sci8a4': 'LATE' });
  await openWith(page, 'statuses-sci8', some, { id: 'st1', course: 'sci8' });
  await expect(tab(page, /^Overview/)).toHaveText('Overview2 Missing');
  const missing = main(page).getByRole('button', { name: '2 Missing' });
  const [tip, list] = [page.getByRole('tooltip'), page.getByRole('dialog', { name: 'Missing Work' })];
  const says = async where => {
    await expect(where.getByRole('listitem')).toHaveCount(2);
    for (const title of await where.getByRole('listitem').allTextContents()) expect(titles).toContain(title);
  };
  await missing.hover();
  await says(tip);
  await heading(page).hover();
  await expect(tip).toHaveCount(0);

  await missing.click();
  await says(list);
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await page.waitForTimeout(300); // the pointer is still on the count, so they would be back by now
  await expect(tip).toHaveCount(0);
  await missing.click();
  await page.mouse.move(700, 600);
  await says(list); // it stays with the pointer gone
  await page.mouse.click(700, 600);
  await expect(list).toHaveCount(0);

  await missing.focus();
  await page.keyboard.press('Enter');
  await says(list);
  await expect(list).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(missing).toBeFocused();
});

test('a finger’s press opens the missing work, and one elsewhere puts it away (C6)', async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true });
  await openDemo(page);
  await openWith(page, 'statuses-sci8', () => ({ 'st1:sci8a1': 'NS' }), { id: 'st1', course: 'sci8' });
  await main(page).getByRole('button', { name: '1 Missing' }).tap();
  await expect(page.getByRole('dialog', { name: 'Missing Work' })).toBeVisible();
  await page.touchscreen.tap(700, 600);
  await expect(page.getByRole('dialog', { name: 'Missing Work' })).toHaveCount(0);
  await page.close();
});

test('a long list stays inside the window, and its last title can be reached every way (C6)', async ({
  browser,
  browserName,
}) => {
  const page = await browser.newPage({ hasTouch: true });
  await openDemo(page);
  await page.setViewportSize({ width: 1024, height: 768 }); // where the class list is put away
  const forty = await page.evaluate(() => {
    const work = JSON.parse(localStorage.getItem('gb-assessments-sci8')).slice(0, 40);
    localStorage.setItem(
      'gb-statuses-sci8',
      JSON.stringify(Object.fromEntries(work.map(({ id }) => ['st1:' + id, 'NS']))),
    );
    return work.length;
  });
  await page.goto(at({ id: 'st1', course: 'sci8' }));
  const count = main(page).getByRole('button', { name: `${forty} Missing` });
  await count.hover();
  await expect(page.getByRole('tooltip').getByRole('listitem').last()).toHaveText(`${forty - 8} More`);
  await expect(page.getByRole('tooltip')).toBeInViewport({ ratio: 1 });

  const list = page.getByRole('dialog', { name: 'Missing Work' });
  const last = list.getByRole('listitem').last();
  const isCut = async () => {
    await expect(list.getByRole('listitem')).toHaveCount(forty);
    await expect(last).not.toBeInViewport();
  };
  await count.click();
  await isCut();
  const [box, name] = [await list.locator('..').boundingBox(), await count.boundingBox()];
  expect(box.y + box.height).toBeLessThanOrEqual(768);
  expect(box.y).toBeGreaterThanOrEqual(name.y + name.height);
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.wheel(0, 3000);
  await expect(last).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');

  await count.press('Enter');
  await isCut();
  await expect(list).toBeFocused();
  await page.keyboard.press('End');
  await expect(last).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');

  await count.tap();
  await isCut();
  // Only Chrome's tools draw a finger along a page.
  if (browserName !== 'chromium') return page.close();
  // A finger drawn up the list, as often as it takes: one made-up fling does not move it on every machine.
  const hand = await page.context().newCDPSession(page);
  const reach = box.height / 3;
  const finger = (type, y) =>
    hand.send('Input.dispatchTouchEvent', { type, touchPoints: y === null ? [] : [{ x: middle.x, y }] });
  await expect(async () => {
    await finger('touchStart', middle.y + reach);
    for (let y = middle.y + reach; y >= middle.y - reach; y -= 16) await finger('touchMove', y);
    await finger('touchEnd', null);
    await expect(last).toBeInViewport({ ratio: 1, timeout: 500 });
  }).toPass({ timeout: 30_000 });
  await page.close();
});

test('an open list goes to the next student’s titles, and away when they owe none (C6)', async ({ page }) => {
  await openWith(page, 'statuses-sci8', () => ({ 'st1:sci8a1': 'NS', 'st1:sci8a2': 'NS' }), {
    id: 'st1',
    course: 'sci8',
  });
  await openWith(page, 'statuses-sci8', held => ({ ...held, 'st2:sci8a3': 'NS' }), { id: 'st1', course: 'sci8' });
  await row(page, /Noor/).click();
  await row(page, /Hannah/).click();
  await page.goBack();
  await page.goBack();
  const titles = page.getByRole('dialog', { name: 'Missing Work' }).getByRole('listitem');
  await main(page).getByRole('button', { name: '2 Missing' }).click();
  await expect(titles).toHaveCount(2);
  const [third] = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('gb-assessments-sci8'))
      .filter(({ id }) => id === 'sci8a3')
      .map(({ title }) => title),
  );
  await page.goForward();
  await expect(titles).toHaveText([third]);
  await page.goForward();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('counts missing work in a 0% category on the tab as in the header (D4)', async ({ page }) => {
  await page.evaluate(() => {
    const work = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
    work[0].categoryId = 'zero';
    localStorage.setItem('gb-assessments-sci8', JSON.stringify(work));
    localStorage.setItem('gb-categories-sci8', JSON.stringify([{ id: 'zero', name: 'Practice', weight: 0 }]));
    localStorage.setItem('gb-statuses-sci8', JSON.stringify({ ['st1:' + work[0].id]: 'NS' }));
  });
  await page.goto(at({ id: 'st1', course: 'sci8' }));
  await expect(main(page).getByRole('button', { name: '1 Missing' })).toBeVisible();
  await expect(tab(page, /^Overview/)).toHaveText('Overview1 Missing');
});

test('offers View as Student only with the Student Page on (B3)', async ({ page }) => {
  const button = name => main(page).getByRole('button', { name, exact: true });
  await page.goto(at({ id: 'st1', course: 'sci8' }));
  await page.evaluate(() => setStudentPageSwitch('sci8', true));
  await expect(button('View as Student')).toBeVisible();
  await page.evaluate(() => setStudentPageSwitch('sci8', false));
  await expect(button('View as Student')).toHaveCount(0);
  await expect(button('Edit Student')).toBeVisible();
});

test('the arrow keys, Home and End open tabs and keep the keyboard (D1 D2)', async ({ page }) => {
  await page.goto(at({ id: 'st1', course: 'sci8', tab: 'overview' }));
  await chosen(page).click();
  const names = await page.getByRole('tab').allTextContents();
  for (const [key, index] of [
    ['ArrowLeft', names.length - 1],
    ['ArrowRight', 0],
    ['ArrowRight', 1],
    ['End', names.length - 1],
    ['Home', 0],
  ]) {
    await page.keyboard.press(key);
    await expect(chosen(page)).toHaveText(names[index]);
    await expect(chosen(page)).toBeFocused();
  }
});

test('Work shows while the class takes work, and Overview opens when it goes (D7 D8 D9)', async ({ page }) => {
  const on = held => ({ ...held, course: { ...held.course, send_work: true } });
  await openWith(page, 'student-work-sci8', on, { id: 'st1', course: 'sci8', tab: 'work' });
  await expect(chosen(page)).toHaveText(/^Work(\d+ Pieces?|\d+ to Grade)$/);
  await page.evaluate(() => {
    saveDemoStudentWork('sci8', { course: { send_work: false }, assessments: [], submissions: [] });
    setActiveTerm('sci8', null);
  });
  await expect(tab(page, /^Work/)).toHaveCount(0);
  await expect(chosen(page)).toContainText('Overview');
});

test('a change keeps the scroll, and the keyboard on the tab pressed (A10 A11)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 320 });
  await page.goto(at({ id: 'st1', course: 'sci8', tab: 'overview' }));
  await tab(page, /^Observations/).click();
  const before = await chosen(page).textContent();
  const scrolled = () => main(page).evaluate(all => Math.max(...[...all.querySelectorAll('*')].map(e => e.scrollTop)));
  await page.getByRole('tabpanel').getByRole('heading', { name: 'Seen in Class' }).scrollIntoViewIfNeeded();
  const kept = await scrolled();
  expect(kept).toBeGreaterThan(0);
  await page.evaluate(() => saveQuickObs('sci8', {}));
  await expect(chosen(page)).not.toHaveText(before);
  await expect(chosen(page)).toBeFocused();
  expect(await scrolled()).toBe(kept);
});

test('fits a phone and an iPad, with the boxes 12 px in and the tabs on their panel (B5 D13 K6)', async ({ page }) => {
  const statuses = { 'st1:sci8a1': 'NS', 'st1:sci8a3': 'EXC', 'st1:sci8a4': 'LATE' };
  await page.evaluate(all => localStorage.setItem('gb-statuses-sci8', JSON.stringify(all)), statuses);
  const change = all => void Object.assign(all[0], { designations: ['G', 'ELL'] });
  await openWith(page, 'students-sci8', change, { id: 'st1', course: 'sci8', tab: 'overview' });
  await expect(chosen(page)).toBeVisible();
  const box = locator => locator.boundingBox();
  const [edge, header, open, panel] = await Promise.all(
    [main(page), main(page).locator('header:has(h1)'), chosen(page), page.getByRole('tabpanel')].map(box),
  );
  expect(header.x - edge.x).toBe(12);
  expect(panel.x).toBe(header.x);
  expect(edge.x + edge.width - (panel.x + panel.width)).toBeLessThanOrEqual(12 + 16); // a scroll bar may take some
  expect(open.y + open.height - panel.y).toBe(1);

  for (const width of [834, 600, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await expect.poll(over).toBeLessThanOrEqual(0);
    const cut = await page.getByRole('tab').evaluateAll(
      tabs =>
      tabs.flatMap(each => [...each.children]).filter(part => part.scrollWidth > part.clientWidth + 1).length, // prettier-ignore
    );
    expect(cut, `cut off at ${width}`).toBe(0);
    if (width !== 834) continue;
    // Upright, an iPad has every tab in view, and the name on a line with its tags.
    for (const each of await page.getByRole('tab').all()) await expect(each).toBeInViewport({ ratio: 1 });
    const [name, last] = await Promise.all([heading(page), main(page).getByText('IEP', { exact: true })].map(box));
    expect(Math.abs(name.y + name.height / 2 - (last.y + last.height / 2))).toBeLessThan(3);
  }
  // On a phone the name has the header's width, not a strip beside the counts.
  const [name, late] = await Promise.all([heading(page), main(page).getByText('1 Late', { exact: true })].map(box));
  expect(late.y).toBeGreaterThan(name.y + name.height);
  const [crumbs, next] = [
    await box(page.getByRole('navigation', { name: 'Breadcrumb' })),
    await box(step(page, 'Next')),
  ];
  expect(next.y).toBeGreaterThanOrEqual(crumbs.y + crumbs.height);
  await tab(page, /^Learner Profile/).scrollIntoViewIfNeeded();
  await expect(tab(page, /^Learner Profile/)).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => new Promise(requestAnimationFrame)); // a hand's scroll is over before its tap
  await tab(page, /^Learner Profile/).click();
  await expect(chosen(page)).toBeInViewport({ ratio: 1 });
});

test('keeps a long name beside its initials, and what wraps in the bar at its edge (B5)', async ({ page }) => {
  const long = all => void Object.assign(all[0], { preferred: '', lastName: 'Featherstonehaugh-Papadopoulos-Adeyemi' });
  await page.setViewportSize({ width: 640, height: 900 });
  await openWith(page, 'students-sci8', long, { id: 'st1', course: 'sci8' });
  const [initials, name, crumbs, ways] = [
    await main(page).locator('header:has(h1)').getByText('CF', { exact: true }).boundingBox(),
    await heading(page).boundingBox(),
    await page.getByRole('navigation', { name: 'Breadcrumb' }).boundingBox(),
    await main(page)
      .getByRole('button', { name: /^View as Student/ })
      .boundingBox(),
  ];
  expect(name.x).toBeGreaterThan(initials.x + initials.width);
  expect(name.y).toBeLessThan(initials.y + initials.height);
  expect(ways.y).toBeGreaterThan(crumbs.y + crumbs.height);
  expect(ways.x).toBe(crumbs.x);
});

for (const colorScheme of ['light', 'dark'])
  test(`“No Evidence” is 4.5:1 or more on its tint, in ${colorScheme} (C8)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const add = all => void all.push({ ...all[1], id: 'fresh' });
    await openWith(page, 'students-sci8', add, { id: 'fresh', course: 'sci8' });
    await expect(main(page).getByText('No Evidence')).toBeVisible();
    const { passes } = await new AxeBuilder({ page })
      .include('main header:has(h1) p')
      .withRules('color-contrast')
      .analyze();
    expect(
      passes
        .flatMap(({ nodes }) => nodes)
        .map(({ html }) => html)
        .join(),
    ).toContain('No Evidence');
  });

test('has nothing a screen reader trips on', async ({ page }) => {
  await page.goto(at({ id: 'st1', course: 'sci8' }));
  await expect(chosen(page)).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .disableRules('color-contrast')
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
});

/** Signed in with two classes of one student each, and the second not the open one. A class is saved on this device once it
    has loaded: only a server id's is. */
const [CID, SID, NOBODY, OTHER] = [1, 2, 3, 4].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
async function signedIn(browser) {
  const page = await browser.newPage();
  await mockAuth(page);
  await page.addInitScript(
    ([id, course, student, other]) => {
      if (localStorage.getItem('gb-courses')) return;
      localStorage.setItem(
        'gb-courses',
        JSON.stringify({ [id]: { ...course, id }, [other]: { ...course, id: other } }),
      );
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: id }));
      for (const each of [id, other]) localStorage.setItem('gb-students-' + each, JSON.stringify([student]));
    },
    [CID, TEST_COURSE, { ...TEST_STUDENTS[0], id: SID }, OTHER],
  );
  return page;
}

test('says a student isn’t in the class only once the class is known to be whole (A5)', async ({ browser }) => {
  const page = await signedIn(browser);
  // The class's answer waits until the test lets it go.
  let answerNow;
  let answer;
  const hold = () => (answer = new Promise(resolve => (answerNow = resolve)));
  await page.exposeFunction('__answer', () => answer);
  await page.addInitScript(other => {
    const { rpc } = window._supabase;
    window._supabase.rpc = async (name, params) => {
      const isIt = name === 'get_class_bundle' && params.p_course_id === other;
      const isRefused = isIt && (await window.__answer()) === 'refused';
      return isRefused ? { data: null, error: { message: 'offline', code: '504' }, status: 504 } : rpc(name, params);
    };
  }, OTHER);
  const says = words => expect(main(page)).toContainText(words);
  const opening = 'Opening your gradebook…';
  const notFound = 'Student not found';
  const isFree = () => expect(main(page)).toHaveAttribute('aria-busy', 'false');
  /** This device has a whole copy of the class (shared/data-class-bundle.ts, `store`). */
  const isSaved = () =>
    page.evaluate(id => Boolean(JSON.parse(localStorage.getItem(`gb-bundle-meta-${id}`))?.store), OTHER);

  hold(); // nothing saved here yet: coming
  await page.goto(at({ id: NOBODY, course: OTHER }));
  await says(opening);
  answerNow('refused');
  await says('This Class Didn’t Load');

  hold();
  answerNow('given');
  await page.reload();
  await says(notFound); // here
  // A class that arrives while a save is on its way keeps no copy, as on a slow computer. Opened again, it does.
  await expect(async () => {
    await page.goto(at({ id: SID, course: OTHER }));
    await expect(heading(page)).toContainText(TEST_STUDENTS[0].lastName);
    expect(await isSaved()).toBe(true);
  }).toPass();

  hold(); // a copy saved here, and a slow server: the page is let go after 3 seconds, still unchecked
  await page.goto(at({ id: NOBODY, course: OTHER }));
  await says(opening);
  await isFree();
  await says(opening);
  await page.context().setOffline(true);
  await says(notFound); // the copy is all there is
  await page.context().setOffline(false);
  await says(opening);
  answerNow('given');
  await says(notFound);

  hold(); // that copy, and a server that refuses: they show, with nothing said to be none, and Try Again asks again
  await page.goto(at({ id: SID, course: OTHER }));
  answerNow('refused');
  await says('This Class Didn’t Load');
  await expect(heading(page)).toContainText(TEST_STUDENTS[0].lastName);
  await expect(tab(page, 'Overview')).toHaveText('Overview');
  hold(); // pressed before the server answers: once it does, the app's own next try takes the button away
  await main(page).getByRole('button', { name: 'Try Again' }).click();
  answerNow('given');
  await expect(tab(page, /^Overview/)).toContainText('0 Missing');
  await expect(main(page)).not.toContainText('This Class Didn’t Load');
  await page.close();
});

test('signed in, a tab press asks again for what students sent, once it is old (A10 D7)', async ({ browser }) => {
  const page = await signedIn(browser);
  await page.goto(at({ id: SID, course: CID, tab: 'overview' }));
  await expect(heading(page)).toContainText(TEST_STUDENTS[0].lastName);
  await page.evaluate(() => {
    const { rpc } = window._supabase;
    window.asked = 0;
    window._supabase.rpc = (name, ...rest) => {
      if (name !== 'list_course_submissions_since') return rpc(name, ...rest);
      window.asked += 1;
      return Promise.resolve({ data: { version: 'v1', submissions: [], course: { send_work: true } }, error: null });
    };
  });
  const asks = () => page.evaluate(() => window.asked);
  // The server the tests sign in to has no answer to the first ask, so this press asks again, and is answered.
  await tab(page, /^Grades/).click();
  await expect.poll(asks).toBe(1);
  await tab(page, /^Observations/).click();
  await expect(chosen(page)).toContainText('Observations');
  expect(await asks()).toBe(1);
  await page.evaluate(() => {
    const { now } = Date;
    Date.now = () => now() + 31_000;
  });
  await tab(page, /^Competencies/).click();
  await expect.poll(asks).toBe(2);
  await page.close();
});

test('a save the server refuses shows on the sync dot and nowhere else, and stays on the page (AC4)', async ({
  browser,
}) => {
  const page = await signedIn(browser);
  await page.goto(at({ id: SID, course: CID }));
  await expect(heading(page)).toContainText(TEST_STUDENTS[0].lastName);
  const dot = page.getByRole('navigation', { name: 'Main navigation' }).locator('button[aria-disabled]');
  await expect(dot).toHaveAccessibleName('All changes saved');
  await page.evaluate(() => {
    const { rpc } = window._supabase;
    window.refused = [];
    window._supabase.rpc = async (name, params) => {
      if (!JSON.stringify(params ?? {}).includes('Refused')) return rpc(name, params);
      window.refused.push(name);
      return { data: null, error: { message: 'no', code: '22023' }, status: 400 };
    };
  });
  await page.getByRole('button', { name: 'Edit Student', exact: true }).click();
  await page.getByLabel(/^Last Name/).fill('Refused');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dot).toHaveAttribute('aria-disabled', 'false');
  await expect(dot).not.toHaveAccessibleName('All changes saved');
  expect(await page.evaluate(() => window.refused.length)).toBeGreaterThan(0);
  await expect(heading(page)).toContainText('Refused');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.close();
});
