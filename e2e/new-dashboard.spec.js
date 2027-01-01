// The rebuilt Dashboard (features/dashboard/), its first step: the three cards. Each test names the lines of
// dashboard-parity.md (git tag before-lean) it holds.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { comment, grader, nameShown } from './new-grader.js';
import { WIDE_CSS } from './wide-font.js';

const cards = page => page.getByRole('region', { name: 'Class at a Glance' });
const card = (page, title) => cards(page).getByRole('link').filter({ hasText: title });
const names = page => page.getByRole('rowheader').filter({ hasNotText: 'Class Average' });
const reportOn = page => page.getByLabel('Report', { exact: true }).and(page.locator('select'));
const TODAY = 'https://fullvision.ca';

const pupil = (id, firstName, lastName) => ({ id, firstName, lastName, sortName: `${lastName} ${firstName}` });
const quiz = (id, title) => ({
  id,
  title,
  date: '2026-10-11',
  type: 'summative',
  scoreMode: 'points',
  maxPoints: 10,
  categoryId: 'tests',
});
const mark = (assessmentId, score) => ({ assessmentId, tagId: assessmentId, score, date: '2026-10-11' });
const ENGLISH = {
  id: 'eng',
  name: 'English 12',
  gradingSystem: 'letter',
  parts: {
    students: [pupil('ava', 'Ava', 'Adams'), pupil('ben', 'Ben', 'Brown'), pupil('cal', 'Cal', 'Chen')],
    assessments: [
      quiz('one', 'Quiz One'),
      quiz('two', 'Quiz Two'),
      { ...quiz('due', 'Overdue'), dueDate: '2026-10-12' },
    ],
    scores: { ava: [mark('one', 5), mark('two', 10)], ben: [mark('one', 8)] },
    categories: [{ id: 'tests', name: 'Tests', weight: 100, displayOrder: 0 }],
    statuses: { 'ben:two': 'LATE' },
  },
};
const NEW = { id: 'new', name: 'New Class', gradingSystem: 'proficiency' };

/** Demo Mode with these classes in place of its own, the first one open. */
async function openWith(page, made, path = '/dashboard') {
  await openDemo(page);
  await page.evaluate(list => {
    const courses = Object.fromEntries(list.map(({ parts: _parts, ...course }) => [course.id, course]));
    localStorage.setItem('gb-courses', JSON.stringify(courses));
    localStorage.setItem('gb-config', JSON.stringify({ activeCourse: list[0].id }));
    for (const { id, parts = {} } of list)
      for (const [part, value] of Object.entries(parts))
        localStorage.setItem(`gb-${part}-${id}`, JSON.stringify(value));
  }, made);
  await page.goto(NEW_APP + path);
}

/** Demo Mode's class, counted by hand. Handed in and not graded: Light Refraction Lab 4, Plate Boundaries Explainer 2, and a
    group's one Conscription Crisis. Quizzes to look over: Plant Growth 18, Growth Journal 5, Plant Words 3. Of the work that
    is no quiz, the Conscription Crisis came in last (Dec 24, 7:05 p.m.). */
const TO_GRADE = 4 + 2 + 1 + 18 + 5 + 3;
const NEWEST = 'The Conscription Crisis';

test('shows the class’s real numbers, each a link, one To Grade everywhere (A13 A18 C1 C2 C7)', async ({ page }) => {
  await openDemo(page);
  await expect(page).toHaveTitle('FullVision — Dashboard');
  await expect(card(page, 'To Grade')).toHaveText(new RegExp(`^To Grade${TO_GRADE}\\d+ Not Returned`));
  await expect(card(page, 'To Grade')).toHaveAccessibleName(new RegExp(`^${TO_GRADE} to grade, .*: start grading$`));
  await expect(card(page, 'Class Average')).toHaveAccessibleName(
    /^Class Average \d\.\d ?(Emerging|Developing|Proficient|Extending) \d+ /,
  );
  await expect(card(page, 'Missing and Late')).toHaveText(/^Missing and Late\d+\d+ Missing · \d+ Late$/);
  // Every box is 12 px from the next, and in line with the bar's first button.
  const boxes = await cards(page)
    .locator('> *')
    .evaluateAll(all => all.map(el => el.getBoundingClientRect().toJSON()));
  expect(boxes.slice(1).map((box, i) => Math.round(box.left - boxes[i].right))).toEqual([12, 12, 12]);
  const settings = page.getByRole('link', { name: 'Class Settings', exact: true });
  expect((await settings.boundingBox()).x).toBe(boxes[0].left);
  await expect(settings).toHaveAttribute('href', '/class-settings?manage=details&course=sci8'); // A10

  await card(page, 'Class Average').click();
  await expect(page).toHaveURL(NEW_APP + '/gradebook');
  await expect(page.getByRole('group', { name: 'Show' }).getByRole('button', { name: /^To Grade/ })).toContainText(
    String(TO_GRADE),
  );
});

test('To Grade opens the Grader on the newest stack, and comes back to its card with one less to grade (C10)', async ({
  page,
}) => {
  await openDemo(page);
  const link = card(page, 'To Grade');
  await expect(link).toHaveAttribute('href', '/assignments?course=sci8&show=tograde');
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toBeVisible();
  await expect(grader(page)).toContainText(NEWEST);
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await comment(page).fill('Seen.');
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(grader(page)).toHaveCount(0);
  await expect(link).toBeFocused();
  await expect(link).toHaveText(new RegExp(`^To Grade${TO_GRADE - 1}\\d`));
});

test('Missing and Late opens the Gradebook on only what is marked so (C11 C12 C13)', async ({ page }) => {
  const { assessments, statuses } = ENGLISH.parts;
  const draft = {
    assessments: [...assessments, { ...quiz('draft', 'Draft'), isDraft: true }],
    statuses: { ...statuses, 'ava:draft': 'NS' },
  };
  await openWith(page, [{ ...ENGLISH, parts: { ...ENGLISH.parts, ...draft } }]);
  const link = page.getByRole('link', { name: '1 missing or late, all late: open the Gradebook' });
  // An empty cell past its due day is not Missing, and neither is a draft.
  await expect(link).toHaveText('Missing and Late1All Late');
  const isNarrowed = async () => {
    await expect(names(page)).toHaveText([/^Ben/]);
    await expect(page.getByRole('columnheader').filter({ hasText: /Quiz|Overdue/ })).toHaveText(/Quiz Two/);
  };
  await link.click();
  await isNarrowed();
  await page.goBack();
  await expect(link).toBeFocused();
  // Once: a reload starts afresh.
  await page.reload();
  await expect(link).toBeVisible();
  await expect(link).not.toBeFocused();
  await link.focus();
  await page.keyboard.press('Enter');
  await isNarrowed();
  // Clear Filters unticks the panel, and leaves what the link asked for.
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  const panel = page.getByRole('group', { name: 'Filter', exact: true });
  await panel.getByRole('checkbox', { name: 'Tests' }).click();
  await panel.getByRole('button', { name: 'Clear Filters' }).click();
  await isNarrowed();
  await page.reload();
  await isNarrowed();
  await page.getByRole('button', { name: 'Remove Filter: Showing 1 Assessment' }).click();
  await expect(page.getByRole('columnheader').filter({ hasText: 'Quiz One' })).toHaveCount(1);
  await expect(page).toHaveURL(NEW_APP + '/gradebook');
});

test('with nothing Missing or Late it opens the whole Gradebook, and says so (C12 C13)', async ({ page }) => {
  await openWith(page, [{ ...ENGLISH, parts: { ...ENGLISH.parts, statuses: {} } }]);
  await page.getByRole('link', { name: 'Nothing is missing or late: open the Gradebook' }).click();
  await expect(names(page)).toHaveText([/^Ava/, /^Ben/, /^Cal/]);
  await expect(page.getByRole('columnheader').filter({ hasText: /Quiz|Overdue/ })).toHaveCount(3);
  await expect(page.getByRole('button', { name: /^Remove Filter/ })).toHaveCount(0);
});

test('every figure is the year so far, and changes when a mark does (A6 A14 C2)', async ({ page }) => {
  // Nothing of theirs is in Term 1, which ended before it.
  const reportingTerms = [
    { ordinal: 1, label: 'Term 1', starts_on: '2026-09-01', ends_on: '2026-10-01' },
    { ordinal: 2, label: 'Term 2', starts_on: '2026-10-02', ends_on: '2027-01-31' },
  ];
  await openWith(page, [{ ...ENGLISH, parts: { ...ENGLISH.parts, courseconfig: { reportingTerms } } }]);
  await expect(card(page, 'Class Average')).toContainText('B 77.5%');
  // A term is picked in Reporting, and the Dashboard goes back to the year as it opens.
  await page.getByRole('navigation').getByRole('link', { name: 'Reporting' }).click();
  await reportOn(page).selectOption({ label: 'Term 1' });
  await expect(reportOn(page)).toHaveValue('1');
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
  await expect(card(page, 'Class Average')).toContainText('B 77.5%');
  await page.evaluate(() => window.setAssignmentStatus('eng', 'cal', 'one', 'NS'));
  await expect(card(page, 'Missing and Late')).toHaveText('Missing and Late21 Missing · 1 Late');
});

test('Competencies slides away, the Inbox and Bulletins take its room, and it stays away until asked for', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 860 });
  await openDemo(page);
  const tile = page.getByRole('region', { name: 'Competencies' });
  const across = name => page.getByRole('region', { name }).evaluate(el => el.getBoundingClientRect().right);
  const edge = await cards(page).evaluate(el => el.getBoundingClientRect().right);
  const [inbox, hide] = [await across('Inbox'), page.getByRole('button', { name: 'Hide Competencies' })];
  await hide.focus();
  await page.keyboard.press('Enter');
  const show = page.getByRole('button', { name: 'Competencies', exact: true });
  await expect(show).toBeFocused();
  await expect(tile).toBeHidden();
  for (const name of ['Inbox', 'Bulletins']) await expect.poll(() => across(name)).toBeCloseTo(edge, 0);
  // Nothing of it is left to scroll to.
  expect(await page.locator('main').evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.reload();
  await expect(show).toBeVisible();
  await expect(tile).toBeHidden();
  await show.press('Enter');
  await expect(hide).toBeFocused();
  await expect(show).toHaveCount(0);
  await expect.poll(() => across('Inbox')).toBeCloseTo(inbox, 0);
});

test('a class with no students says so in every part, and how to add some (A17)', async ({ page }) => {
  await openWith(page, [NEW]);
  await expect(page.getByRole('heading', { name: 'No Students Yet' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add Students' })).toHaveAttribute(
    'href',
    '/class-settings?manage=students&course=new',
  );
  await expect(card(page, 'Class Average')).toHaveText('Class Average—No scores yet.');
  await expect(card(page, 'Missing and Late')).toHaveText('Missing and Late0Nothing is missing or late.');
  await expect(card(page, 'To Grade')).toHaveCount(0); // C1
});

test('an address opens its class, or its part of Class Settings (A1 A3)', async ({ page }) => {
  await openWith(page, [ENGLISH, NEW], '/no-such-page');
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await expect(card(page, 'Class Average')).toContainText('B 77.5%');
  await page.goto(NEW_APP + '/dashboard?course=new');
  await expect(page.getByText('No Students Yet')).toBeVisible();
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await page.route(TODAY + '/**', route => route.fulfill({ contentType: 'text/html', body: 'Today' }));
  await page.goto(NEW_APP + '/dashboard?course=eng&manage=grading');
  await expect(page).toHaveURL(NEW_APP + '/class-settings?manage=grading&course=eng');
  await page.goto(NEW_APP + '/dashboard?manage=starters');
  await expect(page).toHaveURL(NEW_APP + '/observations/starters');
});

test('a teacher with no classes can make one, or open Demo Mode (A4)', async ({ page }) => {
  await mockAuth(page);
  await page.goto(NEW_APP + '/dashboard');
  await expect(page.getByRole('heading', { name: 'No Classes Yet' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create a Class' })).toHaveAttribute(
    'href',
    '/class-settings?manage=new',
  );
  await expect(cards(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Open Demo Mode' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Open Demo Mode' }).click();
  await expect(card(page, 'To Grade')).toBeVisible();
});

// 'No room' is a window hardly larger than the question: there it stays where it is, and can still be answered.
for (const [size, width, height, isMoved] of [
  ['an ordinary window', 1280, 720, true],
  ['a short window', 1280, 330, true],
  ['a window shorter than the question', 1280, 220, true],
  ['a window with no room beside it', 380, 260, false],
])
  test(`a question’s buttons can be pressed, and a second press doesn’t answer it, in ${size}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await mockAuth(page);
    await page.goto(NEW_APP + '/dashboard');
    const opener = page.locator('main').getByRole('button', { name: 'Open Demo Mode' });
    const question = page.getByRole('alertdialog');
    const yes = question.getByRole('button', { name: 'Open Demo Mode' });
    const placeOf = async at => {
      const { x, y, width: w, height: h } = await at.boundingBox();
      return { x: x + w / 2, y: y + h / 2 };
    };
    // Opened by a key, to see where Yes stands. Then what opens it is put there, under the pointer.
    await opener.press('Enter');
    await yes.scrollIntoViewIfNeeded();
    const there = await placeOf(yes);
    await question.getByRole('button', { name: 'Cancel' }).press('Enter');
    await opener.evaluate((button, { x, y }) => {
      Object.assign(button.style, { position: 'fixed', left: `${x - 40}px`, top: `${y - 10}px`, zIndex: 9 });
    }, there);
    await page.mouse.click(there.x, there.y);
    await expect(question).toBeVisible();
    if (isMoved) {
      await page.mouse.click(there.x, there.y);
      await expect(question).toBeVisible();
      await expect(page).toHaveURL(NEW_APP + '/dashboard');
    }
    const box = await question.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await yes.click({ timeout: 5000 });
    await expect(page).not.toHaveURL(NEW_APP + '/dashboard');
  });

for (const scheme of ['light', 'dark'])
  test(`every word can be read and fits, ${scheme} (A19 A20)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openDemo(page);
    await expect(card(page, 'To Grade')).toBeVisible();
    // The level's word, in today's page's colour for each level.
    const colours = await card(page, 'Class Average').evaluate(link => {
      const word = link.querySelector('[data-level]');
      const [own, colourNow] = [word.dataset.level, () => getComputedStyle(word).color];
      const all = [1, 2, 3, 4].map(level => {
        word.dataset.level = level;
        const now = colourNow();
        word.style.color = `var(--score-${level}-text)`;
        const todays = colourNow();
        word.style.color = '';
        return [now, todays];
      });
      word.dataset.level = own;
      return all;
    });
    for (const [now, todays] of colours) expect(now).toBe(todays);
    expect(new Set(colours.flat()).size).toBe(4);
    const { violations } = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(violations.flatMap(({ id, nodes }) => nodes.map(node => `${id} ${node.failureSummary}`))).toEqual([]);
    await page.addStyleTag({ content: WIDE_CSS });
    for (const width of [1440, 1024, 800]) {
      await page.setViewportSize({ width, height: 800 });
      const bad = await page.locator('main').evaluate(main =>
        [main, ...main.querySelectorAll('*')]
          // A count sits on its stack's corner, a page of Competencies waits beside the other, and what says "…" is cut on purpose.
          .filter(el => !el.closest('[data-moves]') && !el.querySelector('[data-moves], [data-page]'))
          .filter(el => !el.matches('[data-page], [data-inert]') && !el.closest('[data-inert]'))
          .filter(el => getComputedStyle(el).textOverflow !== 'ellipsis')
          .filter(el => el.clientWidth > 1) // not the heading only a screen reader reads
          .filter(el => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline')
          .concat([...main.querySelectorAll('*')].filter(el => parseFloat(getComputedStyle(el).fontSize) < 12))
          .map(el => el.className),
      );
      expect(bad, String(width)).toEqual([]);
    }
  });
