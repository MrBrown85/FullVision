// Report cards in the new web app as teachers do them, start to finish: every habit for one student after another, then
// each comment built, added to and approved, one changed on a later day, and the class printed. The live app's own counts
// show it done this way (Dec 26 2026, with no names, marks or words read). Demo Mode. Pictures are kept with the run.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { bar, box, button, close, isPrinting, paper, roster, student, visit } from './new-print-reports.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const HABITS = [
  'Completes Work',
  'Comes Ready, Uses Class Time',
  'Works With Others',
  'Takes Part',
  'Uses Feedback',
  'Uses Devices Well',
];
const WORDS = ['', 'Rarely', 'Sometimes', 'Usually', 'Consistently'];
const RATING = new RegExp(WORDS.slice(1).join('|'));
/** Each with habits of their own, in the order above, and a sentence the teacher adds. */
const CLASS = [
  { name: 'Cece Adeyemi', rated: [4, 3, 4, 2, 4, 3], own: 'She built the best bridge.' },
  { name: 'Noor Al-Rashid', rated: [1, 2, 3, 4, 1, 2], own: 'She asks good questions.' },
  { name: 'Hannah Berg', rated: [2, 2, 1, 3, 3, 4], own: 'She draws careful diagrams.' },
];
const LATER = 'She led the clean-up crew.';

/** The comment, at rest or being typed in. */
const comment = page => page.getByRole('textbox', { name: /^Teacher comment/i });
const onScreen = page => page.getByRole('heading', { level: 1 });
const habit = (page, name) => page.getByRole('slider', { name, exact: true });
const ready = (page, name) =>
  roster(page).getByRole('listitem').filter({ hasText: name }).getByRole('img', { name: 'Ready' });
const add = async (page, words) => {
  await comment(page).press('Enter');
  await page.keyboard.type(' ' + words);
};
async function openWriting(page) {
  await page.goto(`${NEW_APP}/reports?course=sci8&tab=questionnaire&student=st1`);
  await page.getByLabel('Report', { exact: true }).and(page.locator('select')).selectOption('2');
  await expect(comment(page)).toBeVisible();
}

test('a teacher rates habits, writes and approves comments, changes one another day, and prints the class', async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  let at = 0;
  const picture = async name => {
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map(each => each.finished)));
    await page.screenshot({ path: info.outputPath(`${++at}-${name}.png`) });
  };
  await openDemo(page);
  await openWriting(page);

  await test.step('rates every habit, one student after another, without a pause', async () => {
    for (const { name, rated } of CLASS) {
      await student(page, name).click();
      await expect(onScreen(page)).toHaveText(name);
      for (const [n, each] of HABITS.entries()) await habit(page, each).press(String(rated[n]));
    }
  });

  const written = {};
  await test.step('builds each comment, adds a sentence and approves it', async () => {
    await student(page, CLASS[0].name).click();
    for (const { name, own } of CLASS) {
      await expect(onScreen(page)).toHaveText(name);
      const before = await comment(page).innerText();
      await button(page, 'Generate Again').click();
      await expect(comment(page)).not.toHaveText(before);
      await add(page, own);
      written[name] = await comment(page).inputValue();
      expect(written[name]).toContain(own);
      if (name === CLASS[0].name) await picture('comment');
      // Straight on, before typing has rested.
      await button(page, 'Approve and Next ›').click();
    }
    for (const { name } of CLASS) await expect(ready(page, name)).toBeVisible();
    await picture('approved');
  });

  const { name: changed } = CLASS[1];
  await test.step('changes one on another day, which takes its approval off until it is given again', async () => {
    await openWriting(page);
    await student(page, changed).click();
    await expect(comment(page)).toHaveText(written[changed]);
    await add(page, LATER);
    await expect(ready(page, changed)).toHaveCount(0);
    written[changed] += ' ' + LATER;
    await button(page, 'Approve and Next ›').click();
    await expect(ready(page, changed)).toBeVisible();
    for (const { name, rated } of CLASS) {
      await student(page, name).click();
      await expect(comment(page)).toHaveText(written[name]);
      for (const [n, each] of HABITS.entries())
        await expect(habit(page, each)).toHaveAttribute('aria-valuetext', WORDS[rated[n]]);
    }
  });

  await test.step('prints the class, with each student’s own comment and habits', async () => {
    await visit(page);
    await page.getByRole('button', { name: /^Add a Part/ }).click();
    for (const each of ['Teacher Comment', 'Work Habits'])
      await page.getByRole('switch', { name: each }).press('Space');
    await button(page, 'Everyone').click();
    await picture('reports');
    await bar(page).click();
    await box(page)
      .getByRole('button', { name: /^Print \d+ Pages$/ })
      .click();
    // Demo Mode has two grades not returned yet.
    await button(page, 'Print Without Them').click();
    await isPrinting(page);
    const sides = await paper(page);
    for (const { name, rated } of CLASS) {
      const own = sides.filter(side => side.includes(close(name))).join('');
      for (const each of CLASS)
        expect(own.includes(close(written[each.name])), `${each.name}’s comment on ${name}’s`).toBe(each.name === name);
      // On paper each habit is followed by what it means, then its rating.
      const table = own.slice(own.indexOf('WorkHabitTeacher'));
      const printed = HABITS.map(each => RATING.exec(table.slice(table.indexOf(close(each))))?.[0]);
      expect(printed, name).toEqual(rated.map(each => WORDS[each]));
    }
  });
});
