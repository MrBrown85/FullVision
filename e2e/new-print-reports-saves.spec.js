// What Print Reports saves (features/print-reports/), read back from where it is kept: the class's setup, its words here and in
// the teacher's other classes, and a comment. And what the Print box returns, and doesn't. It names the lines of
// docs/plans/reporting-print-parity.md it holds.
import { expect, test } from '@playwright/test';
import {
  roster,
  pages,
  part,
  box,
  bar,
  copies,
  undo,
  button,
  open,
  visit,
  student,
  pick,
  isPrinting,
  printed,
  close,
  paper,
  savedSetup,
} from './new-print-reports.js';
import { NEW_APP } from './new-app.js';
import { ALICE, CID, id, server, workSeed } from './work-stand-in.js';

test.use({ viewport: { width: 1440, height: 900 } });

const kept = (page, key) => page.evaluate(at => JSON.parse(localStorage.getItem(at)), key);
const print = page =>
  box(page)
    .getByRole('button', { name: /^Print \d/ })
    .click();
const isOn = (locator, to) => expect(locator).toHaveAttribute('aria-pressed', String(to));
/** One student's rating in the term. */
async function rating(page, last) {
  const all = await kept(page, 'gb-term-ratings-sci8');
  const { id } = (await kept(page, 'gb-students-sci8')).find(({ lastName }) => lastName === last);
  return all[id]['term-2'];
}

test('a heading is renamed where it prints, and a text or a switch in the panel is saved, for the class (V4 V5 R31 Y1)', async ({
  page,
}) => {
  const fixed = ['legend', 'category-summary', 'course-grade', 'term-attendance', 'progress'];
  await open(page, ['header', 'proficiency', ...fixed, 'text-block'], {
    options: { 'text-block': { text: 'Hello.' } },
  });
  await pick(page, 'Priya Kaur');
  const heading = part(page, 'proficiency').getByRole('heading', { level: 2 });
  const rename = async (words, key) => {
    await heading.getByRole('button').first().press('Enter');
    await page.getByRole('textbox', { name: 'Heading' }).fill(words);
    if (key) await page.keyboard.press(key);
    else await pages(page).getByRole('heading', { level: 1 }).click();
    await expect(page.getByRole('textbox', { name: 'Heading' })).toHaveCount(0);
  };
  const titles = async () => (await savedSetup(page)).titles;
  await rename('How It Is Going', null);
  expect(await titles()).toEqual({ proficiency: 'How It Is Going' });
  await rename('Never', 'Escape');
  await expect(heading).toContainText('How It Is Going');
  await pick(page, 'Noor Al-Rashid');
  await expect(heading).toContainText('How It Is Going');
  const row = page.locator('[data-key="proficiency"]');
  await expect(row).toContainText('Proficiency');
  await expect(row).toContainText('How It Is Going');
  await rename('', 'Enter');
  await expect(heading).toContainText('Proficiency');
  expect(await titles()).toEqual({});
  await undo(page).click();
  expect(await titles()).toEqual({ proficiency: 'How It Is Going' });
  // These never are.
  for (const key of ['legend', 'category-summary', 'course-grade', 'term-attendance', 'progress'])
    await expect(part(page, key).locator('[data-title-of]')).toHaveCount(0);

  await page.getByRole('button', { name: /^Your Own Text/ }).click();
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Photo day is Friday.');
  expect((await savedSetup(page)).options['text-block'].text).toBe('Hello.');
  await page.keyboard.press('Tab');
  await expect.poll(async () => (await savedSetup(page)).options['text-block'].text).toBe('Photo day is Friday.');

  for (const [name, key] of [
    ['Rubrics', 'rubrics'],
    ['Assessment Comments', 'comments'],
    ['Observations', 'observations'],
  ]) {
    await page.getByRole('switch', { name, exact: true }).focus();
    await page.keyboard.press('Space');
    await expect.poll(async () => (await savedSetup(page)).feedback[key]).toBe(true);
  }
  await visit(page);
  await expect(page.getByRole('switch', { name: 'Rubrics', exact: true })).toBeChecked();
});

test('sections folded and choices opened stay so, and ⌘Z does nothing while a row is dragged (R32 V12)', async ({
  page,
}) => {
  await open(page, ['header', 'proficiency', 'student-reflection-learning']);
  await pick(page, 'Priya Kaur');
  const [feedback, choices] = [
    page.getByRole('button', { name: /^Feedback Pages/ }),
    page.getByRole('button', { name: /^Proficiency/, expanded: true }),
  ];
  await feedback.click();
  await page.getByRole('button', { name: 'Proficiency', exact: true, expanded: false }).click();
  const areAsLeft = async () => {
    await expect(feedback).toHaveAttribute('aria-expanded', 'false');
    await expect(choices).toBeVisible();
  };
  await button(page, 'Hide Panels').click();
  await expect(feedback).toHaveCount(0);
  await button(page, 'Show Panels').click();
  await areAsLeft();
  await page.getByRole('tab', { name: 'Write Comments' }).click();
  await page.getByRole('tab', { name: 'Print Reports' }).click();
  await areAsLeft();

  await part(page, 'proficiency').hover();
  await button(page, 'Hide Proficiency').click();
  const before = await savedSetup(page);
  const row = pages(page).locator('tr[data-row^="student-reflection-learning|statement"]').first();
  await row.hover();
  await row.locator('[data-grip]').hover();
  await page.mouse.down();
  await page.mouse.move(600, 500, { steps: 4 });
  await expect(pages(page).locator('[data-mark="held"]')).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await savedSetup(page)).toEqual(before);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(part(page, 'proficiency')).toHaveCount(1);
});

test('in the Print box the arrows change Name and Paper, Name changes the pages at once, and Cancel puts it back (Z5 Z30)', async ({
  page,
}) => {
  await open(page, ['header']);
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('gb-students-sci8'));
    Object.assign(
      all.find(({ lastName }) => lastName === 'Kaur'),
      { firstName: 'Priyanka', preferred: 'Priya' },
    );
    localStorage.setItem('gb-students-sci8', JSON.stringify(all));
  });
  await visit(page);
  await pick(page, 'Priya Kaur');
  await bar(page).click();
  const choice = (name, of) => box(page).getByRole('group', { name: of }).getByRole('button', { name });
  await choice('Preferred Name', 'Name').focus();
  await page.keyboard.press('ArrowRight');
  await isOn(choice('First Name', 'Name'), true);
  await expect(choice('First Name', 'Name')).toBeFocused();
  await expect(page.locator('[data-paper-reports] [data-prints] h1')).toHaveText('Priyanka Kaur');
  expect((await savedSetup(page)).options.header.name).toBe('first');
  await choice('Letter', 'Paper').focus();
  await page.keyboard.press('ArrowRight');
  await isOn(choice('Legal', 'Paper'), true);
  await page.keyboard.press('ArrowLeft');
  await isOn(choice('Letter', 'Paper'), true);
  await expect(choice('Letter', 'Paper')).toBeFocused();
  await box(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(pages(page).getByRole('heading', { level: 1 })).toHaveText('Priya Kaur');
  expect((await savedSetup(page)).options.header?.name ?? 'preferred').toBe('preferred');
});

test('a comment saved on the page loses its approval and changes no grade, Undo gives it back, and an empty one prints lines (X7 X13)', async ({
  page,
}) => {
  await open(page, ['header', 'teacher-narrative']);
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('gb-term-ratings-sci8'));
    const [{ id }] = JSON.parse(localStorage.getItem('gb-students-sci8')).filter(({ lastName }) => lastName === 'Kaur');
    all[id]['term-2'].approvedAt = '2026-12-01T18:00:00Z';
    localStorage.setItem('gb-term-ratings-sci8', JSON.stringify(all));
  });
  await visit(page);
  const [before, scores] = [await rating(page, 'Kaur'), await kept(page, 'gb-scores-sci8')];
  await pick(page, 'Priya Kaur');
  const change = async words => {
    await button(page, 'Edit Priya’s comment').click();
    await page.getByRole('textbox', { name: 'Comment' }).fill(words);
    await pages(page).getByRole('heading', { level: 1 }).click();
    const question = page.getByRole('group', { name: 'Save your changes to Priya’s comment?' });
    await question.getByRole('button', { name: 'Save' }).click();
    await expect(question).toHaveCount(0);
  };
  await change('She leads.');
  expect(await rating(page, 'Kaur')).toMatchObject({ narrative: 'She leads.' });
  expect((await rating(page, 'Kaur')).approvedAt ?? null).toBeNull();
  expect(await kept(page, 'gb-scores-sci8')).toEqual(scores);
  await undo(page).click();
  const { narrative, approvedAt } = before;
  expect(await rating(page, 'Kaur')).toMatchObject({ narrative, approvedAt });

  const lines = part(page, 'teacher-narrative').locator('div:empty');
  await expect(lines).toHaveCount(0);
  await change('');
  expect((await rating(page, 'Kaur')).narrative).toBe('');
  await expect(lines).toHaveCount(10);
});

test('Print without the drafts leaves them waiting, a Return that fails prints nothing, and words being typed print (Z15 Z16 W28 T21)', async ({
  page,
}) => {
  test.slow();
  await open(page, ['header', 'assessments', 'text-block'], { options: { 'text-block': { text: 'Hello.' } } });
  await pick(page, 'Liv Zhao');
  const waiting = () => page.evaluate(() => JSON.stringify(window.getGradeReturns('sci8')));
  const before = await waiting();
  expect(before).toContain('"is_draft":true');
  await part(page, 'assessments').getByText('Atomic Theory & Elements Quiz').hover();
  await button(page, 'Remove Atomic Theory & Elements Quiz from the report').click();
  await expect(part(page, 'assessments')).not.toContainText('Atomic Theory');
  await page.getByRole('button', { name: /^Your Own Text/ }).click();
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Photo day is Friday.');
  await bar(page).click();
  const question = page.getByRole('dialog', { name: /Isn’t Returned Yet/ });

  await page.evaluate(() => {
    const { returnGrades } = window.Grader;
    window.__whole = () => Object.assign(window.Grader, { returnGrades });
    window.Grader.returnGrades = () => {};
  });
  await print(page);
  await question.getByRole('button', { name: 'Return Them, Then Print' }).click();
  await expect(box(page).getByRole('alert')).toHaveText(
    'Those grades couldn’t be returned, so nothing printed. Try again.',
  );
  await expect(page.locator('html')).not.toHaveAttribute('data-printing');
  await expect(copies(page)).toHaveCount(0);
  await page.evaluate(() => window.__whole());

  await print(page);
  await question.getByRole('button', { name: 'Print Without Them' }).click();
  await isPrinting(page);
  const words = (await paper(page)).join(' ');
  expect(words).toContain(close('Photo day is Friday.'));
  // Nothing says a piece was left off.
  expect(words).toContain(close('Light Refraction Lab'));
  expect(words).not.toMatch(/AtomicTheory|notlisted|removed|leftoff/i);
  await printed(page);
  expect(await waiting()).toBe(before);
});

test('the report chosen is the one whose pages, grades and copies show, and it closes a copy (O3)', async ({
  page,
}) => {
  await open(page, ['header', 'course-grade', 'teacher-narrative']);
  await pick(page, 'Priya Kaur');
  await bar(page).click();
  await print(page);
  await isPrinting(page);
  await printed(page);
  await copies(page).selectOption({ index: 1 });
  await expect(page.locator('[data-copy]')).toBeVisible();
  const says = () => part(page, 'teacher-narrative').innerText();
  await page.getByLabel('Report', { exact: true }).and(page.locator('select')).selectOption({ label: 'Term 1' });
  await expect(page.locator('[data-copy]')).toHaveCount(0);
  await expect(copies(page)).toHaveCount(0);
  await expect(part(page, 'header')).toContainText('Term 1');
  const all = await kept(page, 'gb-term-ratings-sci8');
  const { id } = (await kept(page, 'gb-students-sci8')).find(({ lastName }) => lastName === 'Kaur');
  expect(close(await says())).toContain(close(all[id]['term-1'].narrative));
  const [{ ends_on: end }] = (await kept(page, 'gb-courseconfig-sci8')).reportingTerms;
  const day = new Date(`${end}T12:00`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  await expect(roster(page)).toContainText(`Grades to ${day.replace('.', '')}`);
});

test('with several picked, only whose report is on screen is the current one in the class list (P9)', async ({
  page,
}) => {
  await open(page, ['header']);
  const current = roster(page).locator('[aria-current]');
  await pick(page, 'Priya Kaur');
  await expect(current).toHaveText([/Priya Kaur/]);
  await student(page, 'Liv Zhao').click({ modifiers: ['Shift'] });
  await expect(current).toHaveText([/Priya Kaur/]);
  await button(page, 'Next Student').first().click();
  await expect(current).toHaveText([/Liv Zhao/]);
});

test('a form’s words are used in the classes ticked and no other, Undo puts all of them back, and a class with no students has a box for them (W12 W18 W29)', async ({
  page,
}) => {
  const own = { title: 'Our Own', intro: 'Their own words.' };
  await open(page, ['header', 'student-reflection-learning']);
  await page.evaluate(words => {
    const all = { sci8: { id: 'sci8', name: 'Science 8', block: 'A', gradingSystem: 'proficiency' } };
    for (const [cid, name, more] of [
      ['art9', 'Art 9', {}],
      ['art10', 'Art 10', {}],
      ['old', 'Old Class', { archived: true }],
    ]) {
      all[cid] = { ...all.sci8, id: cid, name, ...more };
      const one = { v: 1, setup: '', parts: ['header'], wording: { 'student-reflection-learning': words } };
      if (cid !== 'art9') localStorage.setItem(`gb-report-config-${cid}`, JSON.stringify({ one }));
    }
    localStorage.setItem('gb-courses', JSON.stringify(all));
    localStorage.setItem('gb-config', JSON.stringify({ activeCourse: 'sci8' }));
  }, own);
  await visit(page);
  await pick(page, 'Priya Kaur');
  const place = pages(page).locator('[data-words-at="student-reflection-learning|statement.0"]');
  await place.fill('I try new things');
  await page.keyboard.press('Tab');
  await expect.poll(async () => JSON.stringify((await savedSetup(page)).wording)).toContain('I try new things');
  const setups = () => Promise.all(['art9', 'art10', 'old'].map(cid => kept(page, `gb-report-config-${cid}`)));
  const before = await setups();

  await pages(page).getByRole('button', { name: 'More for I try new things' }).click();
  await page.getByRole('menuitem', { name: 'Use This Wording in My Other Classes…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Use This Wording in My Other Classes' });
  const ticks = dialog.getByRole('checkbox');
  await expect(ticks).toHaveCount(2);
  await expect(dialog.getByRole('button', { name: /^Use in/ })).toBeDisabled();
  await expect(dialog.locator('label', { hasText: 'Art 10' })).toContainText('Has its own wording. This replaces it.');
  await expect(dialog.locator('label', { hasText: 'Art 9' })).not.toContainText('own wording');
  for (const tick of await ticks.all()) await tick.check();
  await dialog.getByRole('button', { name: 'Use in 2 Classes' }).click();
  const [art9, art10, old] = await setups();
  for (const { one } of [art9, art10])
    expect(one.wording['student-reflection-learning'].items[0].label).toBe('I try new things');
  expect(art10.one.parts).toEqual(['header']);
  expect(old).toEqual(before[2]);
  await undo(page).click();
  const back = await setups();
  expect(back[1].one.wording['student-reflection-learning']).toMatchObject(own);
  expect(back[0]?.one?.wording ?? {}).toEqual({});

  // FullVision’s own words, put back here, are put back there too.
  await pages(page).getByRole('button', { name: 'More for I try new things' }).click();
  await page.getByRole('menuitem', { name: 'Reset to Original Wording' }).click();
  await expect(place).not.toHaveText('I try new things');
  await pages(page)
    .getByRole('button', { name: `More for ${await place.innerText()}` })
    .click();
  await page.getByRole('menuitem', { name: 'Use This Wording in My Other Classes…' }).click();
  await dialog.getByRole('checkbox', { name: /Art 10/ }).check();
  await dialog.getByRole('button', { name: 'Use in 1 Class' }).click();
  await expect.poll(async () => (await kept(page, 'gb-report-config-art10')).one.wording).toEqual({});

  // A class with nobody in it has no page to type them on.
  await page.goto(page.url().replace(/reports.*/, 'reports?course=art9&tab=progress'));
  await page.getByRole('button', { name: /^Add a Part/ }).click();
  await page.getByRole('switch', { name: 'Reflection: My Learning' }).focus();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: /^Reflection: My Learning/, expanded: false }).click();
  await page.getByRole('button', { name: 'Edit Questions' }).click();
  const words = page.getByRole('dialog', { name: 'Edit Questions' });
  await words.getByRole('textbox', { name: 'Instructions' }).fill('Tell us how it went.');
  await words.getByRole('button', { name: 'Add a Statement' }).first().click();
  await words.getByRole('button', { name: 'Done' }).click();
  const typed = (await kept(page, 'gb-report-config-art9')).one.wording['student-reflection-learning'];
  expect(typed.intro).toBe('Tell us how it went.');
  expect((typed.items ?? []).filter(({ label }) => !label)).toEqual([]);
  await expect(undo(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit Questions' }).click();
  await words.getByRole('button', { name: 'Reset to Original Wording' }).click();
  await expect.poll(async () => (await kept(page, 'gb-report-config-art9')).one.wording).toEqual({});
  await undo(page).click();
  const again = (await kept(page, 'gb-report-config-art9')).one.wording['student-reflection-learning'];
  expect(again).toEqual(typed);
});

test('a class that can’t be checked is printed only on a yes, and a No keeps no copy (Z18)', async ({ page }) => {
  await server(page, workSeed(1), 0);
  await page.addInitScript(
    ([cid, student, piece, tag]) => {
      const score = { id: 'e1', assessmentId: piece, tagId: tag, score: 3, date: '2026-11-03', type: 'summative' };
      localStorage.setItem(`gb-scores-${cid}`, JSON.stringify({ [student]: [score] }));
    },
    [CID, ALICE, id(1000), id(51)],
  );
  await page.goto(`${NEW_APP}/reports?course=${CID}&tab=progress`);
  await expect(page.getByText('for the class, double-sided')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => {
    window.print = () => (document.documentElement.dataset.printing = 'yes');
  });
  await page.context().setOffline(true);
  await bar(page).click();
  await print(page);
  const question = page.getByRole('alertdialog', { name: 'Print Reports' });
  await expect(question).toContainText('Couldn’t confirm this class is up to date. Print the saved copy anyway?');
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-printing');
  await print(page);
  await question.getByRole('button', { name: 'Print' }).click();
  await isPrinting(page);
  await expect(copies(page)).toHaveCount(0);
  await printed(page);
  await expect(copies(page).locator('option')).toHaveCount(2);
});
