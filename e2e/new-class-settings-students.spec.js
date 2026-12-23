// Class Settings' Students tab in the new web app (features/class-settings/): the table, its sort and search, typing in a
// row, designations and Add Student. Each test names the lines of docs/plans/class-settings-parity.md it holds.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';
import { openDemo } from './new-app-demo.js';
import { NEW_APP } from './new-app.js';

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
const addButton = page => page.getByRole('button', { name: 'Add Student', exact: true });
const form = page => page.getByRole('form', { name: 'Add Student' });
const box = (page, what, who) => page.getByLabel(`${what}, ${who}`, { exact: true });
const column = (page, what) => page.getByLabel(new RegExp(`^${what}, `));
const values = (page, what) => column(page, what).evaluateAll(boxes => boxes.map(each => each.value));
const sortBy = (page, name) => page.getByRole('button', { name, exact: true });
const plus = (page, who) => page.getByRole('button', { name: `Add a designation, ${who}` });
const stored = (page, id) => page.evaluate(([cid, sid]) => window.getStudents(cid).find(s => s.id === sid), [CID, id]);
const calls = (page, name) =>
  page.evaluate(wanted => window.__e2eRpcLog.filter(each => each.name === wanted).map(each => each.params), name);

/** A signed-in teacher with one class of five, on its Students tab. The server names each new student, as the
    database does. */
async function signIn(page, pupils = [ROWAN, MAYA, AIDEN, INES, SOL]) {
  await mockAuth(page);
  await page.addInitScript(() => {
    const ask = window._supabase.rpc;
    let made = 0;
    window._supabase.rpc = async (name, params) => {
      const answer = await ask(name, params);
      if (name !== 'create_student_and_enroll') return answer;
      made += 1;
      const id = part => `e2e00000-0000-4000-8000-00000000${part}0${made}`;
      return { data: { student_id: id('03'), enrollment_id: id('04') }, error: null };
    };
  });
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
  await expect(addButton(page)).toBeVisible();
}

test('the bar has Find a Student, the note and two buttons, and the table its eight columns (C1, C4, D1, D14)', async ({
  page,
}) => {
  await signIn(page);
  await expect(find(page)).toHaveAttribute('placeholder', 'Find a Student');
  await expect(bar(page).getByText('2 with designations · 1 ELL')).toBeVisible();
  await expect(bar(page)).not.toContainText(/\d+ students?\b|parent email|Click|Enter/i);
  await expect(bar(page).getByRole('link', { name: 'Import Roster' })).toHaveAttribute(
    'href',
    `https://fullvision.ca/dashboard?manage=students&class=${CID}`,
  );
  // One strong button, at one width.
  const [add, primary] = await Promise.all([
    addButton(page).boundingBox(),
    addButton(page).evaluate(button => getComputedStyle(button).backgroundColor),
  ]);
  expect([add.width, add.height]).toEqual([112, 32]);
  expect(primary).toBe('rgb(0, 102, 204)');
  await expect(page.locator('[class*="head"] > span')).toHaveText([
    'Last Name ↑',
    'First Name',
    'Preferred',
    'Pronouns',
    'Student Number',
    'Date of Birth',
    'Designations',
    'ELL',
  ]);
  expect(await values(page, 'Last name')).toEqual(['Abara', 'Fairweather', 'Fairweather', 'Okonkwo', 'Zimmer']);
  expect(await values(page, 'First name')).toEqual(['Inès', 'Aiden', 'Rowan', 'Maya', 'Sol']);
  await expect(box(page, 'Preferred name', 'Rowan Fairweather')).toHaveValue('Ro');
  await expect(box(page, 'Preferred name', 'Maya Okonkwo')).toHaveAttribute('placeholder', '—');
  await expect(box(page, 'Pronouns', 'Rowan Fairweather')).toHaveValue('they/them');
  await expect(box(page, 'Student number', 'Maya Okonkwo')).toHaveValue('STU-204');
  await expect(box(page, 'Date of birth', 'Maya Okonkwo')).toHaveValue('2012-03-04');
  await expect(box(page, 'English language learner', 'Rowan Fairweather')).toBeChecked();
  await expect(box(page, 'English language learner', 'Maya Okonkwo')).not.toBeChecked();
});

test('Last Name and First Name sort the table, with ↑ on the one in use (D3)', async ({ page }) => {
  await signIn(page);
  await expect(sortBy(page, 'Last Name')).toHaveAttribute('aria-pressed', 'true');
  await expect(sortBy(page, 'First Name')).toHaveAttribute('aria-pressed', 'false');
  await sortBy(page, 'First Name').click();
  await expect(sortBy(page, 'First Name')).toHaveAttribute('aria-pressed', 'true');
  await expect(sortBy(page, 'First Name')).toHaveText('First Name ↑');
  await expect(sortBy(page, 'Last Name')).toHaveText('Last Name');
  expect(await values(page, 'First name')).toEqual(['Aiden', 'Inès', 'Maya', 'Rowan', 'Sol']);
  // It stays through another tab.
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.getByRole('tab', { name: 'Students' }).click();
  expect(await values(page, 'First name')).toEqual(['Aiden', 'Inès', 'Maya', 'Rowan', 'Sol']);
  await sortBy(page, 'Last Name').click();
  expect(await values(page, 'First name')).toEqual(['Inès', 'Aiden', 'Rowan', 'Maya', 'Sol']);
});

test('Find a Student matches all three names as it is typed, and stays through another tab and a redraw (C2, C3)', async ({
  page,
}) => {
  await signIn(page);
  await find(page).fill('FAIR');
  expect(await values(page, 'First name')).toEqual(['Aiden', 'Rowan']);
  await find(page).fill('ro');
  expect(await values(page, 'First name')).toEqual(['Rowan']);
  await find(page).fill('nobody');
  await expect(column(page, 'First name')).toHaveCount(0);
  await find(page).fill('a');
  expect(await values(page, 'First name')).toEqual(['Inès', 'Aiden', 'Rowan', 'Maya']);
  await page.getByRole('tab', { name: 'Details' }).click();
  await page.getByRole('tab', { name: 'Students' }).click();
  await expect(find(page)).toHaveValue('a');
  expect(await values(page, 'First name')).toEqual(['Inès', 'Aiden', 'Rowan', 'Maya']);
  // The class changes under it, as from another device: the cursor stays where it was.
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
  await expect(find(page)).toBeFocused();
  await page.keyboard.type('X');
  await expect(find(page)).toHaveValue('faXir');
});

test('says to scroll sideways, with a faded edge, only while there are columns past the edge (D2)', async ({
  page,
}) => {
  await signIn(page);
  const note = bar(page).getByText('Scroll sideways for more columns.');
  const table = page.locator('[class*="table"]');
  const scroller = page.locator('[class*="scroll"]');
  await expect(note).toBeVisible();
  await expect(table).toHaveAttribute('data-more', 'true');
  const fade = () => table.evaluate(el => getComputedStyle(el, '::after').opacity);
  await expect.poll(fade).toBe('1');
  await scroller.evaluate(el => (el.scrollLeft = el.scrollWidth));
  await expect(table).not.toHaveAttribute('data-more');
  await expect.poll(fade).toBe('0');
  await expect(note).toBeVisible();
  await page.setViewportSize({ width: 2000, height: 900 });
  await expect(note).toBeHidden();
  await expect(table).not.toHaveAttribute('data-more');
});

test('the two names stay put as the table scrolls sideways (D1)', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await signIn(page);
  const last = box(page, 'Last name', 'Maya Okonkwo');
  const first = box(page, 'First name', 'Maya Okonkwo');
  const number = box(page, 'Student number', 'Maya Okonkwo');
  const before = [await last.boundingBox(), await first.boundingBox(), await number.boundingBox()];
  await page.locator('[class*="scroll"]').evaluate(el => (el.scrollLeft = 200));
  expect((await last.boundingBox()).x).toBe(before[0].x);
  expect((await first.boundingBox()).x).toBeLessThan(before[1].x);
  expect((await first.boundingBox()).x).toBeGreaterThan(before[0].x + 100);
  expect((await number.boundingBox()).x).toBe(before[2].x - 200);
});

test('a box saves when it is left; Enter and the arrows go down and up its column (D4, D5)', async ({ page }) => {
  await signIn(page);
  await box(page, 'First name', 'Aiden Fairweather').fill(' Aidan ');
  expect(await calls(page, 'update_student')).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(box(page, 'First name', 'Rowan Fairweather')).toBeFocused();
  await expect(box(page, 'First name', 'Aidan Fairweather')).toHaveValue('Aidan');
  expect(await stored(page, AIDEN.id)).toMatchObject({ firstName: 'Aidan', sortName: 'Fairweather Aidan' });
  await expect.poll(() => calls(page, 'update_student')).toHaveLength(1);
  expect((await calls(page, 'update_student'))[0]).toMatchObject({
    p_id: AIDEN.personId,
    p_patch: { first_name: 'Aidan' },
  });
  await page.keyboard.press('ArrowDown');
  await expect(box(page, 'First name', 'Maya Okonkwo')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(box(page, 'First name', 'Aidan Fairweather')).toBeFocused();
  // Leaving a box as it was sends nothing more.
  await page.keyboard.press('Tab');
  expect(await calls(page, 'update_student')).toHaveLength(1);
  // Past the students the search hides.
  await find(page).fill('a');
  await box(page, 'Pronouns', 'Rowan Fairweather').focus();
  await page.keyboard.press('Enter');
  await expect(box(page, 'Pronouns', 'Maya Okonkwo')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(box(page, 'Pronouns', 'Maya Okonkwo')).toBeFocused();
  // A date keeps its arrows for the day, month and year. Enter still goes down.
  await find(page).fill('');
  await box(page, 'Date of birth', 'Maya Okonkwo').focus();
  await page.keyboard.press('ArrowDown');
  await expect(box(page, 'Date of birth', 'Maya Okonkwo')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(box(page, 'Date of birth', 'Sol Zimmer')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(box(page, 'Date of birth', 'Sol Zimmer')).toBeFocused();
});

test('pronouns take a listed set or any other words, and a date and a number save (D4, C7)', async ({ page }) => {
  await signIn(page);
  const pronouns = box(page, 'Pronouns', 'Sol Zimmer');
  const listed = await pronouns.evaluate(input => [...input.list.options].map(option => option.value));
  expect(listed).toEqual(['he/him', 'she/her', 'they/them', 'prefer not to say']);
  await pronouns.fill('xe/xem');
  await box(page, 'Student number', 'Sol Zimmer').fill('STU-900');
  await box(page, 'Date of birth', 'Sol Zimmer').fill('2012-06-07');
  await box(page, 'Preferred name', 'Sol Zimmer').fill('Solly');
  await find(page).focus();
  expect(await stored(page, SOL.id)).toMatchObject({
    pronouns: 'xe/xem',
    studentNumber: 'STU-900',
    dateOfBirth: '2012-06-07',
    preferred: 'Solly',
  });
});

test('Escape puts back what was saved and leaves the box (D6)', async ({ page }) => {
  await signIn(page);
  const last = box(page, 'Last name', 'Sol Zimmer');
  await last.fill('Zed');
  await page.keyboard.press('Escape');
  await expect(last).toHaveValue('Zimmer');
  await expect(last).not.toBeFocused();
  expect((await stored(page, SOL.id)).lastName).toBe('Zimmer');
  expect(await calls(page, 'update_student')).toEqual([]);
});

test('a blank first name is refused: the saved one returns, with a red edge for a moment (D7)', async ({ page }) => {
  await signIn(page);
  const first = box(page, 'First name', 'Sol Zimmer');
  await first.fill('   ');
  await page.keyboard.press('Tab');
  await expect(first).toHaveValue('Sol');
  await expect(first).toHaveAttribute('data-refused', 'true');
  const red = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--score-1'));
  expect(red.trim()).toBe('#d32f2f');
  await expect(first).toHaveCSS('border-color', 'rgb(211, 47, 47)');
  await expect(first).not.toHaveAttribute('data-refused', { timeout: 3000 });
  expect((await stored(page, SOL.id)).firstName).toBe('Sol');
  // A last name can be emptied.
  await box(page, 'Last name', 'Sol Zimmer').fill('');
  await page.keyboard.press('Tab');
  await expect(box(page, 'First name', 'Sol')).toHaveValue('Sol');
  expect(await stored(page, SOL.id)).toMatchObject({ lastName: '', sortName: 'Sol' });
});

test('a changed name keeps its row under the cursor, and takes its place when the table is sorted (D8)', async ({
  page,
}) => {
  await signIn(page);
  await box(page, 'Last name', 'Inès Abara').fill('Young');
  await page.keyboard.press('Tab');
  await expect(box(page, 'First name', 'Inès Young')).toBeFocused();
  expect(await values(page, 'Last name')).toEqual(['Young', 'Fairweather', 'Fairweather', 'Okonkwo', 'Zimmer']);
  // The student list beside the Dashboard is sorted by last name already.
  await page.getByRole('link', { name: 'Dashboard', exact: true }).first().click();
  await expect(page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem')).toContainText([
    'Fairweather',
    'Fairweather',
    'Okonkwo',
    'Young',
    'Zimmer',
  ]);
  await page.goBack();
  expect(await values(page, 'Last name')).toEqual(['Fairweather', 'Fairweather', 'Okonkwo', 'Young', 'Zimmer']);
});

test('ELL is a box to tick, by a press or Enter, and the note keeps count (D9, C4)', async ({ page }) => {
  await signIn(page);
  const ell = box(page, 'English language learner', 'Maya Okonkwo');
  await ell.check();
  await expect(bar(page).getByText('2 with designations · 2 ELL')).toBeVisible();
  expect((await stored(page, MAYA.id)).designations).toEqual(['ELL']);
  await ell.press('Enter');
  await expect(ell).not.toBeChecked();
  await ell.press('Enter');
  await expect(ell).toBeChecked();
  await box(page, 'English language learner', 'Rowan Fairweather').press('Enter');
  await expect(bar(page).getByText('2 with designations · 1 ELL')).toBeVisible();
  expect((await stored(page, ROWAN.id)).designations).toEqual(['Q']);
  await expect
    .poll(async () => (await calls(page, 'update_enrollment')).at(-1))
    .toMatchObject({ p_id: ROWAN.id, p_patch: { designations: ['Q'] } });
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
  await expect(tags('Maya Okonkwo')).toHaveText('+');
  await chip.focus();
  await page.keyboard.press('Enter');
  await expect(chip).toHaveCount(0);
  await expect(plus(page, 'Rowan Fairweather')).toBeFocused();
  await expect(tags('Rowan Fairweather')).toHaveText('+');
  await expect(bar(page).getByText('1 with designations · 1 ELL')).toBeVisible();
  expect((await stored(page, ROWAN.id)).designations).toEqual(['ELL']);
});

test('+ lists the codes a student doesn’t have; picking one adds it and the focus returns to + (D11)', async ({
  page,
}) => {
  await signIn(page);
  const add = plus(page, 'Aiden Fairweather');
  await add.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Add a designation, Aiden Fairweather' });
  await expect(menu.getByRole('menuitem')).toHaveText([
    'A Physically Dependent',
    'B Deafblind',
    'C Moderate–Profound Intellectual Disability',
    'D Physical Disability / Chronic Health',
    'E Visual Impairment',
    'F Deaf or Hard of Hearing',
    'G Autism Spectrum Disorder',
    'H Intensive Behaviour / Serious Mental Illness',
    'P Gifted',
    'Q Learning Disability',
    'R Moderate Behaviour Support / Mental Illness',
  ]);
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(add).toBeFocused();
  await add.click();
  await menu.getByRole('menuitem', { name: 'G Autism Spectrum Disorder' }).click();
  await expect(page.getByRole('button', { name: 'Remove G Autism Spectrum Disorder' })).toBeVisible();
  await expect(add).toBeFocused();
  expect((await stored(page, AIDEN.id)).designations).toEqual(['K', 'G']);
  await expect(bar(page).getByText('2 with designations · 1 ELL')).toBeVisible();
});

test('Add Student opens a form above the table, and needs only a first name (C5, C6, C7)', async ({ page }) => {
  await signIn(page);
  await addButton(page).click();
  const labels = ['First Name *', 'Last Name', 'Preferred Name', 'Pronouns', 'Student Number', 'Date of Birth'];
  await expect(form(page).locator('label[for]')).toHaveText(labels);
  await expect(form(page).getByRole('group', { name: 'Designations' }).getByRole('checkbox')).toHaveCount(12);
  await expect(form(page).getByRole('group', { name: 'Language Support' }).getByRole('checkbox')).toHaveCount(1);
  await expect(form(page).getByLabel(/email/i)).toHaveCount(0);
  const first = form(page).getByLabel('First Name *');
  await expect(first).toBeFocused();
  const [formBox, tableBox] = [await form(page).boundingBox(), await page.locator('[class*="table"]').boundingBox()];
  expect(formBox.y + formBox.height).toBeLessThanOrEqual(tableBox.y);
  // Left blank: a red edge, the words, and the cursor back in it.
  await form(page).getByLabel('Last Name').fill('Achterberg');
  await form(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(first).toBeFocused();
  await expect(first).toHaveAccessibleDescription('First name is required');
  await expect(first).toHaveAttribute('aria-invalid', 'true');
  // Every time, whichever way it is saved.
  for (const name of ['Save', 'Save', 'Save and Add Another', 'Save and Add Another']) {
    await form(page).getByRole('button', { name, exact: true }).click();
    await expect(first, name).toBeFocused();
    await expect(first, name).toHaveAccessibleDescription('First name is required');
  }
  expect(await calls(page, 'create_student_and_enroll')).toEqual([]);
  // Enter with it blank says so too, with nothing said before.
  await form(page).getByLabel('Last Name').fill('Achter');
  await expect(first).toHaveAttribute('aria-invalid', 'false');
  await page.keyboard.press('Enter');
  await expect(first).toBeFocused();
  await expect(first).toHaveAccessibleDescription('First name is required');
  await form(page).getByLabel('Last Name').fill('Achterberg');
  await first.fill('Tamsin');
  await expect(first).toHaveAttribute('aria-invalid', 'false');
  const listed = await form(page)
    .getByLabel('Pronouns')
    .evaluate(input => [...input.list.options].map(option => option.value));
  expect(listed).toEqual(['he/him', 'she/her', 'they/them', 'prefer not to say']);
  await form(page).getByLabel('Pronouns').fill('xe/xem');
  await form(page).getByLabel('Q Learning Disability').check();
  await form(page).getByLabel('ELL English Language Learner').check();
  await form(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form(page)).toHaveCount(0);
  await expect(addButton(page)).toBeFocused();
  expect(await values(page, 'First name')).toEqual(['Inès', 'Tamsin', 'Aiden', 'Rowan', 'Maya', 'Sol']);
  await expect(box(page, 'Pronouns', 'Tamsin Achterberg')).toHaveValue('xe/xem');
  await expect(bar(page).getByText('3 with designations · 2 ELL')).toBeVisible();
});

test('Save and Add Another, or Enter in a box, saves and starts the next; Cancel and Escape close (C8, C9)', async ({
  page,
}) => {
  await signIn(page);
  await addButton(page).click();
  const first = form(page).getByLabel('First Name *');
  const status = form(page).getByRole('status');
  await expect(status).toHaveText('');
  await first.fill('Tamsin');
  await form(page).getByLabel('Last Name').fill('Achterberg');
  await form(page).getByLabel('Preferred Name').fill('Tam');
  await page.keyboard.press('Enter');
  await expect(status).toHaveText('Added Tam Achterberg. Type the next student, or press Escape to close.');
  await expect(first).toBeFocused();
  await expect(first).toHaveValue('');
  await expect(form(page).getByLabel('Last Name')).toHaveValue('');
  await page.keyboard.type('Bram');
  await form(page).getByRole('button', { name: 'Save and Add Another' }).click();
  await expect(status).toHaveText('Added Bram. Type the next student, or press Escape to close.');
  await expect(first).toBeFocused();
  // Enter on a tick box saves nobody.
  await page.keyboard.type('Nobody');
  await form(page).getByLabel('A Physically Dependent').press('Enter');
  await expect(first).toHaveValue('Nobody');
  await page.keyboard.press('Escape');
  await expect(form(page)).toHaveCount(0);
  await expect(addButton(page)).toBeFocused();
  expect(await values(page, 'First name')).toEqual(['Bram', 'Inès', 'Tamsin', 'Aiden', 'Rowan', 'Maya', 'Sol']);
  await addButton(page).click();
  await form(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(form(page)).toHaveCount(0);
  await expect(addButton(page)).toBeFocused();
});

test('a new student is enrolled today, sent once with no id of this device’s, and can be changed at once (C10, C11)', async ({
  page,
}) => {
  await signIn(page);
  await page.evaluate(() => (window.__e2eWriteDelayMs = 600));
  await addButton(page).click();
  await form(page).getByLabel('First Name *').fill('Tamsin');
  await form(page).getByRole('button', { name: 'Save', exact: true }).click();
  const local = await page.evaluate(cid => window.getStudents(cid).find(s => s.firstName === 'Tamsin'), CID);
  expect(local.id).not.toMatch(/^[0-9a-f]{8}-/);
  expect(local.enrolledDate).toBe(await page.evaluate(cid => window.courseToday(cid), CID));
  // Changed while the server is still answering: the change waits for the server's name for them.
  await expect.poll(() => calls(page, 'create_student_and_enroll')).toHaveLength(1);
  await box(page, 'Pronouns', 'Tamsin').fill('she/her');
  await box(page, 'English language learner', 'Tamsin').check();
  expect(await calls(page, 'update_student')).toEqual([]);
  await expect.poll(() => calls(page, 'update_student')).toHaveLength(1);
  await expect.poll(() => calls(page, 'update_enrollment')).toHaveLength(1);
  expect((await calls(page, 'update_student'))[0]).toMatchObject({
    p_id: 'e2e00000-0000-4000-8000-000000000301',
    p_patch: { pronouns: 'she/her' },
  });
  expect((await calls(page, 'update_enrollment'))[0]).toMatchObject({
    p_id: 'e2e00000-0000-4000-8000-000000000401',
    p_patch: { designations: ['ELL'] },
  });
  expect(await page.evaluate(() => JSON.stringify(window.__e2eRpcLog))).not.toContain(local.id);
  expect(await calls(page, 'create_student_and_enroll')).toHaveLength(1);
  expect((await stored(page, 'e2e00000-0000-4000-8000-000000000401')).pronouns).toBe('she/her');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test.describe('in Demo Mode', () => {
  test.beforeEach(async ({ page }) => {
    await openDemo(page);
    await page.goto(PAGE);
    await expect(addButton(page)).toBeVisible();
  });

  test('typing in a row and Add Student stay on this device (A12)', async ({ page }) => {
    await expect(column(page, 'First name')).toHaveCount(27);
    const first = column(page, 'Preferred name').first();
    await first.fill('Cee');
    await addButton(page).click();
    await form(page).getByLabel('First Name *').fill('Tamsin');
    await form(page).getByLabel('Last Name').fill('Aaberg');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('complementary', { name: 'Classes' })).toContainText('28 Students');
    await page.reload();
    await expect(column(page, 'First name')).toHaveCount(28);
    await expect(box(page, 'First name', 'Tamsin Aaberg')).toHaveValue('Tamsin');
    await expect(column(page, 'Preferred name').nth(1)).toHaveValue('Cee');
  });

  test('from a phone to a wide screen the bar and the form wrap, and only the table scrolls sideways (A15, D2)', async ({
    page,
  }) => {
    await addButton(page).click();
    for (const width of [375, 768, 1024, 1440, 1680]) {
      await page.setViewportSize({ width, height: 800 });
      const over = await page
        .locator('main')
        .evaluate(main =>
          [
            main,
            ...main.querySelectorAll('section, header, aside, form, form fieldset, [role=tablist], [role=tabpanel]'),
          ]
            .filter(each => each.scrollWidth > each.clientWidth + 1)
            .map(each => each.className || each.tagName),
        );
      expect(over, `${width} px`).toEqual([]);
      for (const name of ['Add Student', 'Save and Add Another', 'Save', 'Cancel']) {
        const button = page.getByRole('button', { name, exact: true });
        await button.scrollIntoViewIfNeeded();
        await expect(button, `${name} at ${width} px`).toBeInViewport({ ratio: 1 });
      }
    }
  });

  for (const colorScheme of ['light', 'dark'])
    test(`has no accessibility fault with the form open, ${colorScheme} (A13)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.reload();
      await column(page, 'English language learner').first().check();
      await page
        .getByRole('button', { name: /^Add a designation, / })
        .first()
        .click();
      await page.getByRole('menuitem', { name: 'K Mild Intellectual Disability' }).click();
      await addButton(page).click();
      await expect(form(page)).toBeVisible();
      const found = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(found.violations.flatMap(({ id: rule, nodes }) => nodes.map(n => `${rule}: ${n.target}`))).toEqual([]);
    });
});
