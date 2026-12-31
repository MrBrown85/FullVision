// Reporting Terms in New Class in the new web app, in Demo Mode: Create Class saves what the step shows, and Class Settings'
// Reporting Terms shows the same dates after it. Each test names the lines of class-settings-parity.md (git tag
// before-lean) it holds.
import { expect, test } from '@playwright/test';
import { button, create, openWizard, toNameYourClass } from './new-class-steps.js';
import { FONTS, useFont } from './wide-font.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const NONE = 'None yet. Pick your school or add your own dates.';
const from = page => page.getByRole('combobox', { name: 'Dates From' });
const ends = page => page.getByLabel('End date');
const runs = page => page.getByRole('group', { name: 'This Class Runs' });
/** What the line says the terms are. */
const says = (page, words) => page.getByRole('main').getByText(words, { exact: true });
const preset = (page, id) => page.evaluate(school => window.reportingTermPreset(school), id);
/** The terms saved for the class of that name, and the school they match. */
const savedTerms = (page, name) =>
  page.evaluate(wanted => {
    const id = Object.keys(window.COURSES).find(each => window.COURSES[each].name === wanted);
    const terms = window.getReportingTerms(id);
    return { terms, school: window.reportingTermsSchoolMatch(terms) };
  }, name);
const openTerms = page => button(page, 'Change: Reporting Terms').click();

test.beforeEach(async ({ page }) => {
  await openWizard(page);
  await toNameYourClass(page, 9, 'Science 9');
});

test('starts with no school; picks one, edits a date, and Class Settings shows those dates once the class is made (K21, K22)', async ({
  page,
}) => {
  // Earl Marriott's terms this school year, as the app has them; Term 2 ends a week early.
  const school = await preset(page, 'earlmarriott');
  test.skip(!school, 'The Surrey presets cover this school year only (refreshed each August).');
  const early = new Date(school[1].ends_on + 'T12:00:00Z');
  early.setUTCDate(early.getUTCDate() - 7);
  const earlyEnd = early.toISOString().slice(0, 10);

  await expect(says(page, NONE)).toBeVisible();
  await expect(create(page)).toBeEnabled();
  await openTerms(page);
  await expect(from(page)).toHaveValue('');
  await expect(from(page).locator('option:checked')).toHaveText('Choose a School or Class');
  await expect(ends(page)).toHaveCount(0);
  await expect(button(page, 'Create New')).toBeVisible();
  // Step two's This Class Runs is the only one.
  await expect(runs(page)).toHaveCount(1);

  // Nothing to replace, so the pick fills the dates with no second button.
  await from(page).selectOption({ label: 'Earl Marriott Secondary' });
  await expect(says(page, 'Earl Marriott Secondary, 4 terms')).toBeVisible();
  await expect(button(page, 'Save Terms')).toHaveCount(0);
  await expect(ends(page)).toHaveCount(4);
  await ends(page).nth(1).fill(earlyEnd);
  await expect(says(page, 'Your own dates, 4 terms')).toBeVisible();
  await expect(create(page)).toBeEnabled();

  // A term that ends before it starts marks its row and keeps Create Class off.
  const wrong = page.locator('[data-wrong]');
  await ends(page).nth(2).fill(school[0].starts_on);
  await expect(wrong).toHaveCount(1);
  await expect(wrong.getByLabel('End date')).toHaveValue(school[0].starts_on);
  await expect(create(page)).toBeDisabled();
  await ends(page).nth(2).fill(school[2].ends_on);
  await expect(wrong).toHaveCount(0);
  await expect(create(page)).toBeEnabled();

  await page.getByLabel('Class Name').fill('Science 9 Terms');
  await create(page).click();
  await page.getByRole('tab', { name: 'Reporting Terms' }).click();
  await expect(button(page, 'Edit Dates')).toBeVisible();
  const day = iso =>
    new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  await expect(page.getByText(`${day(school[1].starts_on)} – ${day(earlyEnd)}`)).toBeVisible();
  const { terms } = await savedTerms(page, 'Science 9 Terms');
  expect(terms.map(term => term.ends_on)).toEqual([school[0].ends_on, earlyEnd, school[2].ends_on, school[3].ends_on]);
});

test('This Class Runs cuts the school’s terms in place and keeps its focus (K16)', async ({ page }) => {
  test.skip(!(await preset(page, 'grandviewheights')), 'The Surrey presets cover this school year only.');
  await openTerms(page);
  await from(page).selectOption({ label: 'Grandview Heights Secondary' });
  await expect(ends(page)).toHaveCount(4);
  const second = runs(page).getByRole('button', { name: 'Semester 2' });
  await second.click();
  await expect(says(page, 'Grandview Heights Secondary, 2 terms')).toBeVisible();
  await expect(ends(page)).toHaveCount(2);
  await expect(page.getByRole('main')).toContainText('Report 3–4');
  await expect(second).toBeFocused();
  await expect(page.getByRole('complementary', { name: 'Your Class' })).toContainText('Semester 2');
});

for (const font of FONTS)
  test(`the terms fit the step’s column at 744 to 1440 px${font === 'wide' ? ' in a wide font' : ''} (K21)`, async ({
    page,
  }) => {
    await useFont(page, font);
    await openTerms(page);
    await from(page).selectOption({ label: 'Grandview Heights Secondary' });
    await expect(ends(page)).not.toHaveCount(0);
    for (const width of [744, 820, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const outside = await page.getByRole('main').evaluate(main => {
        const inside = [...main.querySelectorAll('input[aria-label="End date"]')].at(0).closest('fieldset, div[class]');
        const box = inside.parentElement.getBoundingClientRect();
        return [...main.querySelectorAll('input[type=date], input[aria-label="Term name"], [aria-label="Dates From"]')]
          .concat([...main.querySelectorAll('input[aria-label="End date"] + button')])
          .filter(part => {
            const { left, right } = part.getBoundingClientRect();
            return right > box.right + 0.5 || left < box.left - 0.5;
          })
          .map(part => part.getAttribute('aria-label'));
      });
      expect(outside, `${width} px`).toEqual([]);
    }
  });

test('a class made without picking a school has no terms, and no school’s name on its reports (K21)', async ({
  page,
}) => {
  await page.getByLabel('Class Name').fill('Science 9 No School');
  await create(page).click();
  await page.getByRole('tab', { name: 'Reporting Terms' }).click();
  await expect(from(page)).toHaveValue('');
  await expect(button(page, 'Edit Dates')).toHaveCount(0);
  expect(await savedTerms(page, 'Science 9 No School')).toEqual({ terms: [], school: null });

  // This Class Runs is chosen first here too: the school picked next is cut to that semester.
  await runs(page).getByRole('button', { name: 'Semester 2' }).click();
  await from(page).selectOption({ label: 'Earl Marriott Secondary' });
  await page.getByRole('button', { name: /^Use / }).click();
  await button(page, 'Save Terms').click();
  await expect(button(page, 'Edit Dates')).toBeVisible();
  expect((await savedTerms(page, 'Science 9 No School')).terms).toHaveLength(2);
});
