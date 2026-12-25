// The rebuilt Reporting page (features/reporting/), Write Comments: reading, writing and approving. Each test names the lines of
// docs/plans/reporting-parity.md it holds. The words themselves are held to today's page by
// tests/reporting-read-same-as-today.test.js.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const roster = page => page.getByRole('complementary', { name: 'Student roster' });
const rows = page => roster(page).getByRole('listitem');
const shownRow = page => roster(page).locator('[aria-current]');
const main = page => page.locator('section', { has: page.getByRole('heading', { name: 'Teacher Comment' }) });
const student = page => page.getByRole('heading', { level: 1 });
const report = page => page.getByLabel('Report', { exact: true }).and(page.locator('select, button'));
const tab = (page, name) => page.getByRole('tab', { name, exact: true });
const copyButton = page => page.getByRole('button', { name: /^(Copy|Copied)$/ });
const typing = page => page.getByRole('textbox', { name: 'Teacher comment. Click to type.' });
const box = (page, name) => page.getByRole('region', { name, exact: true });
const open = (page, name) =>
  page.getByRole('main').getByRole('heading', { level: 2 }).getByRole('button', { name }).click();
const approve = page => page.getByRole('button', { name: 'Approve and Next ›' });
const message = page => page.getByRole('alert');
const asks = page => Object.fromEntries(new URL(page.url()).searchParams);

const APPROVED = '2026-12-09T19:00:00Z';

/** Demo Mode's class with these comments in place of its own: by the student's place in the list, then by report. */
async function openWith(page, comments, address = '/reports') {
  await openDemo(page);
  await page.evaluate(all => {
    const students = JSON.parse(localStorage.getItem('gb-students-sci8'));
    students.sort((a, b) => (a.lastName + a.firstName).localeCompare(b.lastName + b.firstName));
    const made = Object.entries(all).map(([at, own]) => [
      students[at].id,
      Object.fromEntries(Object.entries(own).map(([n, each]) => [`term-${n}`, each])),
    ]);
    localStorage.setItem('gb-term-ratings-sci8', JSON.stringify(Object.fromEntries(made)));
  }, comments);
  await page.goto(NEW_APP + address);
  await expect(student(page)).not.toHaveText('Write Comments'); // the heading until there is a student
}
const pick = async (page, name) => report(page).selectOption({ label: name });
const reports = page => report(page).locator('option').allTextContents();

test.describe('in Demo Mode', () => {
  test('opens on the first student and now’s report, and keeps the class, tab and student in the address (A1 A2 A3 A4 A19 B5 D16)', async ({
    page,
  }) => {
    await openDemo(page);
    await page.getByRole('navigation').getByRole('link', { name: 'Reporting', exact: true }).click();
    await expect(page).toHaveTitle('FullVision — Reporting');
    await expect(tab(page, 'Write Comments')).toHaveAttribute('aria-selected', 'true');
    await expect(tab(page, 'Write Comments')).toHaveAttribute(
      'title',
      'Write and approve each student’s report comment.',
    );
    await expect(tab(page, 'Print Reports')).toHaveAttribute('title', 'Build and print the class’s report cards.');
    const first = await rows(page).first().getByRole('link').getAttribute('href');
    await expect.poll(() => page.url()).toBe(NEW_APP + first);
    expect(asks(page)).toMatchObject({ course: 'sci8', tab: 'questionnaire' });

    await rows(page).nth(3).getByRole('link').click();
    await expect(shownRow(page)).toHaveCount(1);
    await expect(rows(page).nth(3).locator('[aria-current]')).toHaveCount(1);
    const fourth = page.url();
    const name = await student(page).textContent();
    await page.reload();
    await expect(student(page)).toHaveText(name);
    // Back on the page later, the same student is open.
    await page.getByRole('navigation').getByRole('link', { name: 'Gradebook', exact: true }).click();
    await expect(page.getByRole('grid')).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: 'Reporting', exact: true }).click();
    await expect(student(page)).toHaveText(name);
    await expect.poll(() => page.url()).toBe(fourth);
    // And the report is now's again, not the one picked before.
    const now = await report(page).locator('option:checked').textContent();
    await pick(
      page,
      (await reports(page)).find(each => each !== now),
    );
    await page.getByRole('navigation').getByRole('link', { name: 'Gradebook', exact: true }).click();
    await expect(page.getByRole('grid')).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: 'Reporting', exact: true }).click();
    await expect(report(page).locator('option:checked')).toHaveText(now);
  });

  test('says where each comment stands, and how many are ready, with no grade in the list (C2 C3 C4 D1 D2 D9)', async ({
    page,
  }) => {
    await openWith(page, {
      0: { 1: { narrative: 'Approved words.', approvedAt: APPROVED } },
      1: { 1: { narrative: 'Draft words.' } },
    });
    await pick(page, (await reports(page))[0]);
    await expect(page.getByText('1 of 27 Ready')).toBeVisible();
    const bar = page.getByRole('progressbar', { name: 'Students Ready' });
    await expect(bar).toHaveAttribute('aria-valuetext', '1 of 27 Ready');
    await expect(rows(page).nth(0).getByRole('img', { name: 'Ready' })).toBeVisible();
    await expect(rows(page).nth(0)).not.toContainText(/No Comment|Needs Approval/);
    await expect(rows(page).nth(1)).toContainText('Needs Approval');
    await expect(rows(page).nth(2)).toContainText('No Comment');
    await expect(main(page)).toContainText('Approved Dec 9');
    await expect(main(page)).toContainText('Approved words.');
    await rows(page).nth(1).getByRole('link').click();
    await expect(main(page)).toContainText('Draft words.');
    await expect(main(page)).not.toContainText('Approved');
    const words = await roster(page).innerText();
    expect(words).not.toMatch(/\d%|Emerging|Developing|Proficient|Extending/);
  });

  test('says All 27 Ready once they all are (C3)', async ({ page }) => {
    const each = { 1: { narrative: 'Done.', approvedAt: APPROVED } };
    await openWith(page, Object.fromEntries(Array.from({ length: 27 }, (_, i) => [i, each])));
    await pick(page, (await reports(page))[0]);
    await expect(page.getByText('All 27 Ready')).toBeVisible();
    await expect(roster(page).getByRole('img', { name: 'Ready' })).toHaveCount(27);
  });

  test('each report keeps its own comment, and an earlier one is read only (B5 B7 K23 K25 K26 K28)', async ({
    page,
  }) => {
    await openWith(page, {
      0: {
        1: { narrative: '<p>First <b>report</b>.</p><p>Its end.</p>' },
        2: { narrative: 'x'.repeat(1032), approvedAt: APPROVED },
      },
      1: { 1: { narrative: 'Before.' } },
    });
    const [one, two] = await reports(page);
    await expect(page.getByTitle(/^The report you are working on\. Each report keeps/)).toBeVisible();
    await pick(page, one);
    await expect(typing(page)).toHaveJSProperty('innerText', 'First report.\nIts end.');
    await expect(main(page)).toContainText('22 characters');
    await expect(tab(page, 'This Report')).toHaveCount(0);

    await pick(page, two);
    await expect(main(page)).toContainText('1,032 characters');
    await expect(main(page)).toContainText('Approved Dec 9');
    await tab(page, one).click();
    await expect(main(page)).toContainText(`${one} · read only`);
    await expect(main(page)).toContainText('Its end.');
    await expect(main(page)).not.toContainText('Approved');
    await expect(copyButton(page)).toHaveCount(0);

    await rows(page).nth(1).getByRole('link').click();
    await expect(main(page)).toContainText('No comment yet');
    await expect(tab(page, 'This Report')).toHaveAttribute('aria-selected', 'true');
    expect(await main(page).getByRole('tab').allTextContents()).toEqual(['This Report', one]);
    await expect(copyButton(page)).toHaveCount(0);
    await expect(main(page)).not.toContainText('character');
  });

  test('copies the comment as plain text, by the button or ⌘⇧C (K24 N15)', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = async text => void (window.__copied = text);
    });
    await openWith(page, { 0: { 1: { narrative: '<p>One &amp; two.</p><p>Three.</p>' } } });
    await pick(page, (await reports(page))[0]);
    await copyButton(page).click();
    await expect(copyButton(page)).toHaveText('Copied');
    expect(await page.evaluate(() => window.__copied)).toBe('One & two.\nThree.');
    await expect(copyButton(page)).toHaveText('Copy');
    await page.evaluate(() => (window.__copied = ''));
    await page.keyboard.press('ControlOrMeta+Shift+C');
    await expect(copyButton(page)).toHaveText('Copied');
    expect(await page.evaluate(() => window.__copied)).toBe('One & two.\nThree.');
  });

  test('the arrows go through the list, past the last to Print Reports (D12 D13 N16)', async ({ page }) => {
    await openWith(page, {});
    await rows(page).nth(1).getByRole('link').click();
    await page.keyboard.press('ArrowDown');
    await expect(rows(page).nth(2).locator('[aria-current]')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(rows(page).nth(0).locator('[aria-current]')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Shift+ArrowDown');
    await roster(page).getByRole('combobox').or(roster(page).getByRole('textbox')).last().press('ArrowDown');
    await expect(rows(page).nth(0).locator('[aria-current]')).toHaveCount(1);

    await rows(page).last().getByRole('link').click();
    await expect(shownRow(page)).toBeInViewport();
    await page.keyboard.press('ArrowDown');
    await expect(tab(page, 'Print Reports')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('button', { name: 'Print Reports' })).toBeVisible();
    // The list is the class's again, grades and all.
    await expect(roster(page)).not.toContainText('No Comment');
  });

  test('a class of two courses has one comment for each student, in both tabs, and one overall (A15 S21)', async ({
    page,
  }) => {
    await openWith(page, { 0: { 1: { narrative: 'She sings.' } } });
    const first = asks(page).student;
    await page.evaluate(() => {
      const map = JSON.parse(localStorage.getItem('gb-learningmap-sci8'));
      const [one] = map.subjects;
      map.subjects.push({ id: 'ART8', name: 'Art 8', color: one.color });
      map.sections.forEach((section, i) => {
        if (i % 3 === 0) section.subject = 'ART8';
      });
      localStorage.setItem('gb-learningmap-sci8', JSON.stringify(map));
      const parts = ['header', 'proficiency', 'teacher-narrative'];
      const feedback = { rubrics: false, comments: false, observations: false };
      localStorage.setItem('gb-report-config-sci8', JSON.stringify({ one: { v: 1, setup: '', parts, feedback } }));
    });
    await page.reload();
    await pick(page, (await reports(page))[0]);
    await expect(main(page)).toHaveCount(1);
    await typing(page).press('Enter');
    await page.keyboard.type(' She paints.');
    await page.keyboard.press('Tab');
    await expect(typing(page)).toHaveText('She sings. She paints.');
    const saved = await page.evaluate(id => JSON.parse(localStorage.getItem('gb-term-ratings-sci8'))[id], first);
    expect(saved['term-1'].narrative).toBe('She sings. She paints.');

    console.log(
      'LOOK before',
      page.url(),
      await report(page).evaluate(e => e.value + ' ' + e.textContent.slice(0, 200)),
    );
    await tab(page, 'Print Reports').click();
    const pages = page.locator('[data-pages]');
    await expect(pages.locator('[data-part="teacher-narrative"]')).toHaveCount(1);
    for (const ms of [0, 1500]) {
      await page.waitForTimeout(ms);
      console.log(
        'LOOK after',
        page.url(),
        'first',
        first,
        JSON.stringify(await page.getByRole('main').innerText()).slice(0, 1500),
      );
      console.log(
        'LOOK kept',
        JSON.stringify(await page.evaluate(() => localStorage.getItem('gb-term-ratings-sci8'))).slice(0, 600),
      );
    }
    await expect(pages.locator('[data-part="teacher-narrative"]')).toContainText('She sings. She paints.');
    await expect(pages.getByRole('row', { name: /^Overall/ })).toHaveCount(1);
  });

  test('a class with no students says so, under a heading', async ({ page }) => {
    await openDemo(page);
    await page.evaluate(() => {
      localStorage.setItem('gb-students-sci8', '[]');
      localStorage.setItem('gb-data-wiped', '1'); // or Demo Mode puts its students back
    });
    await page.goto(NEW_APP + '/reports');
    await expect(page.getByText('No students', { exact: true })).toBeVisible();
    await expect(student(page)).toHaveText('Write Comments');
    await expect(page.getByText(/Ready|Loading this class/)).toHaveCount(0);
  });

  test('never opens another student in place of one who can’t be found', async ({ page }) => {
    await openDemo(page);
    await page.goto(NEW_APP + '/reports?course=sci8&tab=questionnaire&student=gone');
    await expect(page.getByText('Student Not Found')).toBeVisible();
    await expect(page.getByText('Choose a student from the list.')).toBeVisible();
    await expect(student(page)).toHaveText('Write Comments');
    await expect(page.getByRole('heading', { name: 'Teacher Comment' })).toHaveCount(0);
    await expect(shownRow(page)).toHaveCount(0);
    expect(asks(page).student).toBe('gone');
    await page.setViewportSize({ width: 400, height: 800 });
    await page.reload();
    await expect(rows(page).nth(1)).toBeInViewport();
    await rows(page).nth(1).getByRole('link').click();
    // The list closes over the page, so it is looked for among what is hidden.
    const second = page
      .getByRole('complementary', { name: 'Student roster', includeHidden: true })
      .getByRole('listitem', { includeHidden: true })
      .nth(1);
    await expect(second.locator('[aria-current]')).toHaveCount(1);
    await expect(second).toBeHidden();
    await expect(main(page)).toBeVisible();
    // And one taken out of the class while open here.
    await page.evaluate(gone => {
      const left = window.getStudents('sci8').filter(({ id }) => id !== gone);
      window.saveStudents('sci8', left);
    }, asks(page).student);
    await expect(page.getByText('Student Not Found')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Teacher Comment' })).toHaveCount(0);
  });

  test('leaves cleanly, and is sound for a screen reader (N27 N63)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openWith(page, { 0: { 1: { narrative: 'Words.', approvedAt: APPROVED }, 2: { narrative: 'More.' } } });
    await pick(page, (await reports(page))[1]);
    expect((await roster(page).boundingBox()).width).toBe(220);
    // Stacked at this width, the comment under the boxes.
    const [first, card] = [await box(page, 'Grade').boundingBox(), await main(page).boundingBox()];
    expect(card.x).toBe(first.x);
    expect(card.y).toBeGreaterThan(first.y);
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      const found = violations
        .flatMap(({ id, nodes }) => nodes.map(({ target }) => `${id}: ${target.join(' ')}`))
        // The page switcher's and the tabs' colours are the owner's to change (new-app-accessibility.spec.js).
        .filter(each => !/^color-contrast: (a\[href|\.active|span\[data-name)/.test(each));
      expect(found).toEqual([]);
    }
    await page.getByRole('navigation').getByRole('link', { name: 'Observations', exact: true }).click();
    await expect(page.getByRole('article').first()).toBeVisible();
    await expect(page).toHaveURL(NEW_APP + '/observations');
    await expect(roster(page)).not.toContainText('Needs Approval');
  });
});

test.describe('signed in', () => {
  const OTHER = 'sci9';
  const people = cid => [
    { id: `ana-${cid}`, firstName: 'Ana', lastName: 'Ruiz', designations: [] },
    { id: `ben-${cid}`, firstName: 'Ben', lastName: 'Singh', designations: [] },
  ];
  /** Two classes. Each comment names its class, student and report. */
  async function openSignedIn(page, address, failing = false, ids = [TEST_COURSE.id, OTHER]) {
    await mockAuth(page);
    const classes = ids.map(id => {
      const students = people(id);
      const said = s => Object.fromEntries([1, 2].map(n => [`term-${n}`, { narrative: `${s.id} in ${n}` }]));
      return { id, students, ratings: Object.fromEntries(students.map(s => [s.id, said(s)])) };
    });
    await page.addInitScript(
      ([course, all, isFailing]) => {
        window.__e2eFailReads = isFailing;
        if (localStorage.getItem('gb-courses')) return;
        const courses = all.map(({ id }) => [id, { ...course, id, name: `Class ${id}` }]);
        localStorage.setItem('gb-courses', JSON.stringify(Object.fromEntries(courses)));
        localStorage.setItem('gb-config', JSON.stringify({ activeCourse: all[0].id }));
        for (const { id, students, ratings } of all) {
          localStorage.setItem('gb-students-' + id, JSON.stringify(students));
          localStorage.setItem('gb-termRatings-' + id, JSON.stringify(ratings));
        }
      },
      [TEST_COURSE, classes, failing],
    );
    await page.goto(NEW_APP + address);
  }

  test('opens the class, tab and student a link names (A7 A19)', async ({ page }) => {
    await openSignedIn(page, `/reports?course=${OTHER}&tab=questionnaire&student=ben-${OTHER}`);
    await expect(main(page)).toContainText(`ben-${OTHER} in 1`);
    await expect(student(page)).toHaveText('Ben Singh');
    expect(asks(page)).toEqual({ course: OTHER, tab: 'questionnaire', student: `ben-${OTHER}` });
  });

  test('never shows another class’s, student’s or report’s words while one is loading', async ({ page }) => {
    await openSignedIn(page, '/reports');
    await expect(main(page)).toContainText('ana-sci8 in 1');
    // Every comment drawn from here on, as it is drawn: the class, student and report the page said it was, and the words.
    await page.evaluate(() => {
      window.__seen = new Set();
      const look = () => {
        const name = document.querySelector('h1')?.textContent ?? '';
        const picked = document.querySelector('[aria-label="Report"]:is(select, button)');
        const words = /\w+-sci\d in \d/.exec(document.querySelector('#root, body').innerText)?.[0] ?? '';
        const course = document.querySelector('[aria-label="Select course"]')?.selectedOptions?.[0]?.text.slice(-4);
        if (words) window.__seen.add(`${course}|${name}|${picked?.selectedOptions?.[0]?.text}|${words}`);
      };
      new MutationObserver(look).observe(document.body, { subtree: true, childList: true, characterData: true });
      const { rpc } = window._supabase;
      window.__held = [];
      window._supabase.rpc = (name, params) =>
        name === 'get_class_bundle'
          ? new Promise(done => window.__held.push(done)).then(() => rpc(name, params))
          : rpc(name, params);
    });
    const classes = roster(page).getByLabel('Select course');
    await classes.selectOption({ label: 'Class sci9' });
    await page.waitForFunction(() => window.__held.length > 0);
    await expect(page.getByText(/-sci8 in/)).toHaveCount(0);
    await expect(student(page)).toHaveText('Write Comments');
    await expect(page.getByText('Loading this class…')).toBeVisible();
    await expect(page.getByText('No comment yet')).toHaveCount(0);
    await expect(roster(page).getByText('No Comment')).toHaveCount(0);
    // Back before it lands, then its answer comes.
    await classes.selectOption({ label: 'Class sci8' });
    await page.evaluate(() => window.__held.forEach(done => done()));
    await expect(main(page)).toContainText('ana-sci8 in 1');
    await pick(page, 'Report 2');
    await expect(main(page)).toContainText('ana-sci8 in 2');
    await rows(page).nth(1).getByRole('link').click();
    await expect(main(page)).toContainText('ben-sci8 in 2');
    // And to the other class again, held, then let through.
    await page.evaluate(() => (window.__held = []));
    await classes.selectOption({ label: 'Class sci9' });
    await expect(page.getByText(/-sci8 in/)).toHaveCount(0);
    const letThrough = setInterval(
      () => page.evaluate(() => window.__held.forEach(done => done())).catch(() => {}),
      200,
    );
    await expect(main(page)).toContainText(/-sci\d in \d/);
    clearInterval(letThrough);
    await expect(main(page)).toContainText('ana-sci9 in 1');
    const seen = await page.evaluate(() => [...window.__seen]);
    expect(seen.length).toBeGreaterThan(1);
    for (const each of seen) {
      const [, course, name, number] = /^(\w+)\|(\w+) \w+\|Report (\d)\|/.exec(each) ?? [];
      expect(each).toContain(`|${name?.toLowerCase()}-${course} in ${number}`);
    }
  });

  test('says nothing of a comment the server has not told of yet, after the page unlocks too', async ({ page }) => {
    // A class is kept on this device only under the server's kind of id.
    const cid = 'c1a55e00-0000-4000-8000-0000000c0b1e';
    await openSignedIn(page, '/reports', false, [cid]);
    await expect(main(page)).toContainText(`ana-${cid} in 1`);
    await pick(page, 'Report 3');
    await expect(roster(page).getByText('No Comment')).toHaveCount(2);
    await page.waitForFunction(id => localStorage.getItem(`gb-bundle-meta-${id}`), cid);
    // Opened again from this device's copy, with the server slow to answer.
    await page.addInitScript(() => {
      const { rpc } = window._supabase;
      window._supabase.rpc = (name, params) =>
        name === 'get_class_bundle'
          ? new Promise(done => (window.__answer = done)).then(() => rpc(name, params))
          : rpc(name, params);
    });
    await page.reload();
    await expect(main(page)).toContainText(`ana-${cid} in 1`);
    await page.waitForFunction(() => window.__answer);
    await expect(page.locator('body')).not.toHaveClass(/fv-checking-class/, { timeout: 10_000 });
    await pick(page, 'Report 3');
    await expect(page.getByText('Loading this class…')).toBeVisible();
    await expect(page.getByText(/No Comment|No comment yet|Ready/)).toHaveCount(0);
    await page.evaluate(() => window.__answer());
    await expect(main(page)).toContainText('No comment yet');
    await expect(page.getByText('0 of 2 Ready')).toBeVisible();
  });

  test('with no internet, counts what this device has, beside the line that says so', async ({ page }) => {
    const cid = 'c1a55e00-0000-4000-8000-0000000c0b1f';
    await openSignedIn(page, '/reports', false, [cid]);
    await expect(main(page)).toContainText(`ana-${cid} in 1`);
    await page.waitForFunction(id => localStorage.getItem(`gb-bundle-meta-${id}`), cid);
    // Opened again with the server out of reach. The page itself still loads.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'onLine', { get: () => false });
      window.__e2eFailReads = true;
    });
    await page.reload();
    await expect(main(page)).toContainText(`ana-${cid} in 1`);
    await expect(page.getByRole('status').filter({ hasText: /^Offline\. / })).toBeVisible();
    await expect(page.getByText('0 of 2 Ready')).toBeVisible();
    await pick(page, 'Report 3');
    await expect(main(page)).toContainText('No comment yet');
  });

  test('says a class did not load, never that a comment was not written, and Try Again brings it', async ({ page }) => {
    await openSignedIn(page, '/reports', true);
    await expect(page.getByRole('alert')).toContainText('This Class Didn’t Load');
    // Whoever is in the copy saved on this device still shows, as on every page. Their comment isn't known.
    await expect(student(page)).toHaveText('Ana Ruiz');
    await expect(page.getByText(/No Comment|No comment yet|No students|Ready/)).toHaveCount(0);
    await page.evaluate(() => (window.__e2eFailReads = false));
    await page.getByRole('button', { name: 'Try Again', exact: true }).click();
    await expect(main(page)).toContainText('ana-sci8 in 1');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});
