// Class Settings' Students tab in the new web app (features/class-settings/): the table, its sort and search, typing in a
// row and designations. Each test names the lines of docs/plans/class-settings-parity.md it holds.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';
import { openDemo } from './new-app-demo.js';
import { NEW_APP } from './new-app.js';
import { changesMade } from './new-changes.js';
import { holdClock, pressTryAgain } from './try-again.js';

test.use({ viewport: { width: 1440, height: 900 } });

const CID = 'e2e00000-0000-4000-8000-000000000001';
const PAGE = `${NEW_APP}/class-settings?manage=students`;
const pupil = (n, firstName, lastName, more = {}) => ({
  id: `e2e00000-0000-4000-8000-00000000010${n}`,
  personId: `e2e00000-0000-4000-8000-00000000020${n}`,
  firstName,
  lastName,
  sortName: `${lastName} ${firstName}`,
  preferred: '',
  pronouns: '',
  studentNumber: '',
  dateOfBirth: '',
  email: '',
  designations: [],
  ...more,
});
const [ROWAN, MAYA, AIDEN, INES, SOL] = [
  pupil(1, 'Rowan', 'Fairweather', { preferred: 'Ro', pronouns: 'they/them', designations: ['Q', 'ELL'] }),
  pupil(2, 'Maya', 'Okonkwo', { studentNumber: 'STU-204', dateOfBirth: '2012-03-04' }),
  pupil(3, 'Aiden', 'Fairweather', { designations: ['K'] }),
  pupil(4, 'Inès', 'Abara'),
  pupil(5, 'Sol', 'Zimmer'),
];

const bar = page => page.getByRole('tabpanel');
const find = page => page.getByRole('textbox', { name: 'Find a Student' });
const addLink = page => page.getByRole('button', { name: 'Add Student', exact: true });
const box = (page, what, who) => page.getByLabel(`${what}, ${who}`, { exact: true });
const column = (page, what) => page.getByLabel(new RegExp(`^${what}, `));
const values = (page, what) => column(page, what).evaluateAll(boxes => boxes.map(each => each.value));
const sortBy = (page, name) => page.getByRole('button', { name, exact: true });
const plus = (page, who) => page.getByRole('button', { name: `Add a designation, ${who}` });
const stored = (page, id) => page.evaluate(([cid, sid]) => window.getStudents(cid).find(s => s.id === sid), [CID, id]);

/** A signed-in teacher with one class of five, on its Students tab. */
async function signIn(page, pupils = [ROWAN, MAYA, AIDEN, INES, SOL]) {
  await mockAuth(page);
  await page.addInitScript(
    ({ cid, map, students }) => {
      if (localStorage.getItem('e2e-seeded')) return;
      localStorage.setItem('e2e-seeded', '1');
      const course = { id: cid, name: 'Science 8', block: 'A', gradingSystem: 'proficiency' };
      localStorage.setItem('gb-courses', JSON.stringify({ [cid]: course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem(`gb-students-${cid}`, JSON.stringify(students));
      localStorage.setItem(`gb-learningMaps-${cid}`, JSON.stringify(map));
    },
    { cid: CID, map: TEST_LEARNING_MAP, students: pupils },
  );
  await page.goto(PAGE);
  await expect(bar(page)).toBeVisible();
}

test('the bar has Find a Student, the note and two buttons, and the table its columns (C4)', async ({ page }) => {
  await signIn(page);
  await expect(find(page)).toHaveAttribute('placeholder', 'Find a Student');
  await expect(bar(page).getByText('2 With Designations · 1 ELL')).toBeVisible();
  // Import Roster was a link to today's page until its file reading was built here (new-import-roster.spec.js).
  await expect(bar(page).getByRole('button', { name: 'Import Roster', exact: true })).toBeVisible();
  await expect(addLink(page)).toBeVisible();
  await expect(page.locator('[class*="_head_"] > span')).toHaveText([
    'Last Name ↑',
    'First Name',
    'Preferred',
    'Pronouns',
    'Student Number',
    'Date of Birth',
    'Designations',
    'ELL',
    '',
  ]);
  expect(await values(page, 'First name')).toEqual(['Inès', 'Aiden', 'Rowan', 'Maya', 'Sol']);
});

test('Last Name and First Name sort the table, with ↑ on the one in use (D3)', async ({ page }) => {
  await signIn(page);
  await sortBy(page, 'First Name').click();
  await expect(sortBy(page, 'First Name')).toHaveAttribute('aria-pressed', 'true');
  await expect(sortBy(page, 'First Name')).toHaveText('First Name ↑');
  await expect(sortBy(page, 'Last Name')).toHaveText('Last Name');
  expect(await values(page, 'First name')).toEqual(['Aiden', 'Inès', 'Maya', 'Rowan', 'Sol']);
  await sortBy(page, 'Last Name').click();
  expect(await values(page, 'First name')).toEqual(['Inès', 'Aiden', 'Rowan', 'Maya', 'Sol']);
});

test('Find a Student matches as it is typed, stays through another tab, and says when it finds no one (C2)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await find(page).fill('ro');
  expect(await values(page, 'First name')).toEqual(['Rowan']);
  const gradebook = page.getByRole('button', { name: 'Open Gradebook' });
  const before = await gradebook.boundingBox();
  await page.getByRole('tab', { name: 'Details' }).click();
  await expect(find(page)).toHaveCount(0);
  // The header stays still from tab to tab.
  expect(await gradebook.boundingBox()).toEqual(before);
  await page.getByRole('tab', { name: 'Students' }).click();
  await expect(find(page)).toHaveValue('ro');
  expect(await values(page, 'First name')).toEqual(['Rowan']);
  await find(page).fill(' nobody ');
  await expect(column(page, 'First name')).toHaveCount(0);
  // In sight however far the columns are scrolled.
  await page.setViewportSize({ width: 800, height: 900 });
  await page.locator('[class*="_scroll_"]').evaluate(el => (el.scrollLeft = el.scrollWidth));
  await expect(bar(page).getByText('No students match “nobody”.')).toBeInViewport({ ratio: 1 });
  await expect(sortBy(page, 'First Name')).toBeVisible();
});

test('a student found by a misspelled name stays while it is corrected, and the search keeps its cursor (C3)', async ({
  page,
}) => {
  await signIn(page);
  await find(page).fill('zimmer');
  await box(page, 'Last name', 'Sol Zimmer').fill('Bell');
  await page.keyboard.press('Tab');
  await expect(box(page, 'First name', 'Sol Bell')).toBeFocused();
  // The class changes under the search, as from another device.
  await find(page).fill('fair');
  await find(page).evaluate(search => search.setSelectionRange(2, 2));
  await page.evaluate(
    ([cid, sid]) =>
      window.saveStudents(
        cid,
        window.getStudents(cid).map(s => (s.id === sid ? { ...s, pronouns: 'he/him' } : s)),
      ),
    [CID, AIDEN.id],
  );
  await expect(box(page, 'Pronouns', 'Aiden Fairweather')).toHaveValue('he/him');
  await page.keyboard.type('X');
  await expect(find(page)).toHaveValue('faXir');
});

test('a class with no students says how to add them', async ({ page }) => {
  await signIn(page, []);
  await expect(bar(page).getByRole('heading', { name: 'Add Your Students' })).toBeVisible();
  await expect(find(page)).toHaveCount(0);
  await expect(addLink(page)).toBeVisible();
  await expect(bar(page).getByRole('link', { name: 'Show Me With Pictures' })).toHaveAttribute(
    'href',
    'https://fullvision.ca/help/get-a-class-list-from-myeducation-bc',
  );
});

test('a class that did not load never says it has no students', async ({ page }) => {
  await holdClock(page);
  await signIn(page, []);
  await expect(page.getByText('Add Your Students')).toBeVisible();
  await page.addInitScript(() => (window.__e2eFailReads = true));
  await page.reload();
  // This device holds a copy of it, with nobody in it.
  await expect(bar(page).getByText('This Class Didn’t Load')).toBeVisible();
  await expect(page.getByText('Add Your Students')).toHaveCount(0);
  await expect(page.getByText(/\d+ (Student|Assessment)s/)).toHaveCount(0);
  await page.getByRole('tab', { name: 'Details' }).click();
  await expect(page.getByRole('textbox', { name: 'Class Name' })).toHaveValue('Science 8');
  await page.getByRole('tab', { name: 'Students' }).click();
  await pressTryAgain(page, bar(page).getByRole('button', { name: 'Try Again' }));
  await expect(bar(page).getByText('Add Your Students')).toBeVisible();
});

test('the two names stay put as it scrolls sideways, with a note and a faded edge while there is more (D2)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signIn(page);
  const note = bar(page).getByText('Scroll sideways for more columns.');
  const table = page.locator('[class*="_table_"]');
  const scroller = page.locator('[class*="_scroll_"]');
  await expect(note).toBeVisible();
  await expect(table).toHaveAttribute('data-more', 'true');
  const fade = () => table.evaluate(el => getComputedStyle(el, '::after').opacity);
  await expect.poll(fade).toBe('1');
  const places = () =>
    Promise.all(
      ['Last name', 'First name', 'Date of birth'].map(what =>
        box(page, what, 'Maya Okonkwo').evaluate(el => Math.round(el.getBoundingClientRect().x)),
      ),
    );
  const before = await places();
  await scroller.evaluate(el => (el.scrollLeft = el.scrollWidth));
  const [last, first, born] = await places();
  expect(last).toBe(before[0]);
  expect(first - last).toBeGreaterThan(100);
  expect(born).toBeLessThan(before[2]);
  await expect(table).not.toHaveAttribute('data-more');
  await expect.poll(fade).toBe('0');
  await expect(note).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(note).toBeHidden();
  await expect(table).not.toHaveAttribute('data-more');
});

test('Escape puts back what was saved and leaves the box (D6)', async ({ page }) => {
  await signIn(page);
  const last = box(page, 'Last name', 'Sol Zimmer');
  await last.fill('Zed');
  await page.keyboard.press('Escape');
  await expect(last).toHaveValue('Zimmer');
  await expect(last).not.toBeFocused();
  expect(await changesMade(page, 'update_student')).toEqual([]);
});

test('a blank first name is refused: the saved one returns, with a red edge for a moment (D7)', async ({ page }) => {
  await signIn(page);
  const first = box(page, 'First name', 'Sol Zimmer');
  await first.fill('   ');
  await page.keyboard.press('Tab');
  await expect(first).toHaveValue('Sol');
  await expect(first).toHaveAttribute('aria-invalid', 'true');
  await expect(first).toHaveCSS('border-color', 'rgb(211, 47, 47)');
  await expect(first).toHaveAttribute('aria-invalid', 'false', { timeout: 3000 });
  // The words stay to be read, and go when the box is entered again.
  const said = page.getByRole('alert').filter({ hasText: 'First name is required.' });
  await expect(said).toBeInViewport();
  await expect(first).toHaveAccessibleDescription('First name is required.');
  await first.focus();
  await expect(said).toHaveCount(0);
  expect((await stored(page, SOL.id)).firstName).toBe('Sol');
});

test('a changed name keeps its row under the cursor (D8)', async ({ page }) => {
  await signIn(page);
  await box(page, 'Last name', 'Inès Abara').fill('Young');
  await page.keyboard.press('Tab');
  await expect(box(page, 'First name', 'Inès Young')).toBeFocused();
  expect(await values(page, 'Last name')).toEqual(['Young', 'Fairweather', 'Fairweather', 'Okonkwo', 'Zimmer']);
});

test('ELL is a box to tick, by a press or Enter, and the note keeps count (D9, C4)', async ({ page }) => {
  await signIn(page);
  const ell = box(page, 'English language learner', 'Maya Okonkwo');
  await ell.check();
  await expect(bar(page).getByText('2 With Designations · 2 ELL')).toBeVisible();
  await box(page, 'English language learner', 'Rowan Fairweather').press('Enter');
  await expect(bar(page).getByText('2 With Designations · 1 ELL')).toBeVisible();
});

test('designations are chips with ×, beside IEP and MOD, and each says its code and name in full (D10, D12)', async ({
  page,
}) => {
  await signIn(page);
  const chip = page.getByRole('button', { name: 'Remove Q Learning Disability' });
  await expect(chip).toHaveText('Q Learning Disability ×');
  await expect(chip).toHaveAttribute('title', 'Q — Learning Disability');
  const tags = who =>
    page.locator('[class*="_row_"]', { has: box(page, 'Last name', who) }).locator('[class*="chips"]');
  await expect(tags('Rowan Fairweather')).toHaveText('Q Learning Disability ×IEP+');
  await expect(tags('Aiden Fairweather')).toHaveText('K Mild Intellectual Disability ×IEPMOD+');
  await chip.focus();
  await page.keyboard.press('Enter');
  await expect(chip).toHaveCount(0);
  await expect(plus(page, 'Rowan Fairweather')).toBeFocused();
});

test('+ lists the codes a student doesn’t have; picking one adds it and the focus returns to + (D11)', async ({
  page,
}) => {
  await signIn(page);
  const add = plus(page, 'Aiden Fairweather');
  await add.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Add a designation, Aiden Fairweather' });
  await expect(menu.getByRole('menuitem')).toHaveCount(11);
  await expect(menu.getByRole('menuitem', { name: /^K / })).toHaveCount(0);
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(add).toBeFocused();
  await add.click();
  await menu.getByRole('menuitem', { name: 'G Autism Spectrum Disorder' }).click();
  await expect(page.getByRole('button', { name: 'Remove G Autism Spectrum Disorder' })).toBeVisible();
  await expect(add).toBeFocused();
});

test('a student is withdrawn, with Undo, and re-enrolled from the Withdrawn list (E1, E3-E5)', async ({ page }) => {
  await signIn(page);
  const more = page.getByRole('button', { name: 'More for Sol Zimmer' });
  const withdraw = async () => {
    await more.click();
    await page.getByRole('menuitem', { name: 'Withdraw' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Withdraw' }).click();
    await expect(box(page, 'First name', 'Sol Zimmer')).toHaveCount(0);
  };
  await withdraw();
  await page.getByRole('alert').getByRole('button', { name: 'Undo' }).click();
  await expect(box(page, 'First name', 'Sol Zimmer')).toBeVisible();
  await withdraw();
  const left = page.getByRole('region', { name: 'Withdrawn (1)' });
  await expect(left).toContainText('Sol Zimmer');
  await left.getByRole('button', { name: 'Re-enrol' }).click();
  await expect(box(page, 'First name', 'Sol Zimmer')).toBeVisible();
  await expect(left).toHaveCount(0);
});

test.describe('in Demo Mode', () => {
  test.beforeEach(async ({ page }) => {
    await openDemo(page);
    await page.goto(PAGE);
    await expect(addLink(page)).toBeVisible();
  });

  test('what is typed in a row and a designation given stay on this device, with nothing sent (A12)', async ({
    page,
  }) => {
    const sent = [];
    page.on('request', request => /^http(?!:..localhost)/.test(request.url()) && sent.push(request.url()));
    await expect(column(page, 'First name')).toHaveCount(27);
    await column(page, 'Preferred name').first().fill('Cee');
    await column(page, 'English language learner').first().check();
    await page.reload();
    await expect(column(page, 'First name')).toHaveCount(27);
    await expect(column(page, 'Preferred name').first()).toHaveValue('Cee');
    await expect(column(page, 'English language learner').first()).toBeChecked();
    expect(sent).toEqual([]);
  });

  test('from a phone to a wide screen the bar wraps, and only the table scrolls sideways (A15, D2)', async ({
    page,
  }) => {
    for (const width of [375, 768, 1024, 1440, 1680]) {
      await page.setViewportSize({ width, height: 800 });
      const over = await page
        .locator('main')
        .evaluate(main =>
          [main, ...main.querySelectorAll('section, header, aside, [role=tablist], [role=tabpanel]')]
            .filter(each => each.scrollWidth > each.clientWidth + 1)
            .map(each => each.className || each.tagName),
        );
      expect(over, `${width} px`).toEqual([]);
      for (const [role, name] of [
        ['button', 'Import Roster'],
        ['button', 'Add Student'],
      ]) {
        const way = page.getByRole(role, { name, exact: true });
        await way.scrollIntoViewIfNeeded();
        await expect(way, `${name} at ${width} px`).toBeInViewport({ ratio: 1 });
      }
    }
  });

  for (const colorScheme of ['light', 'dark'])
    test(`has no accessibility fault, ${colorScheme} (A13)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.reload();
      await column(page, 'English language learner').first().check();
      await page
        .getByRole('button', { name: /^Add a designation, / })
        .first()
        .click();
      await page.getByRole('menuitem', { name: 'K Mild Intellectual Disability' }).click();
      const found = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(found.violations.flatMap(({ id: rule, nodes }) => nodes.map(n => `${rule}: ${n.target}`))).toEqual([]);
    });
});
