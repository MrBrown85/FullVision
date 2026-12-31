// The rebuilt Write Comments, written in: Generate, typing, habits, the bank, approving, and what a changed mark does.
// Demo Mode's class. Each test names the lines of reporting-parity.md (git tag before-lean) it holds; what each part
// says is held by
// features/reporting/tests.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

test.use({ viewport: { width: 1440, height: 1000 } });

const roster = page => page.getByRole('complementary', { name: 'Student roster' });
const rows = page => roster(page).getByRole('listitem');
const student = page => page.getByRole('heading', { level: 1 });
const card = page => page.locator('section', { has: page.getByRole('heading', { name: 'Teacher Comment' }) });
const comment = page => page.getByRole('textbox', { name: 'Teacher comment. Click to type.' });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const box = (page, name) => page.getByRole('region', { name });
const open = (page, name) => box(page, name).getByRole('heading', { level: 2 }).getByRole('button').click();
const message = page => page.getByRole('alert');
const habit = (page, name) => page.getByRole('slider', { name, exact: true });
const saved = (page, at) =>
  page.evaluate(id => {
    const terms = JSON.parse(localStorage.getItem('gb-term-ratings-sci8'))[id];
    return terms['term-2'] ?? {};
  }, at);

const toTerm2 = page => page.getByLabel('Report', { exact: true }).and(page.locator('select')).selectOption('2');

/** On a student of Demo Mode's class with no comment in Term 2, or this one. A letter class in Grade 10 may say IE. */
async function start(page, { rating = {}, isLetter = false } = {}) {
  await openDemo(page);
  await page.evaluate(
    ([own, letter]) => {
      const ratings = JSON.parse(localStorage.getItem('gb-term-ratings-sci8') ?? '{}');
      ratings.st1 = { 'term-2': { narrative: '', ...own } };
      localStorage.setItem('gb-term-ratings-sci8', JSON.stringify(ratings));
      if (!letter) return;
      const course = {
        id: 'sci8',
        name: 'Science 8',
        gradingSystem: 'letter',
        gradeLevel: '10',
        calcMethod: 'average',
      };
      localStorage.setItem('gb-courses', JSON.stringify({ sci8: course }));
    },
    [rating, isLetter],
  );
  await page.goto(`${NEW_APP}/reports?course=sci8&tab=questionnaire&student=st1`);
  await toTerm2(page);
  await expect(card(page)).toBeVisible();
}

test('Generate writes the comment with the grade the box shows, saves it, and Undo takes it back (A14 K1 K14 K19)', async ({
  page,
}) => {
  await start(page, { isLetter: true });
  await expect(page.getByText('No comment yet')).toBeVisible();
  await button(page, 'Generate Comment').click();
  const letter = /[ABCF][+-]?/.exec(
    await box(page, 'Grade')
      .getByRole('heading')
      .first()
      .innerText()
      .then(t => t.replace('Grade', '')),
  )[0];
  await expect(comment(page)).toContainText(new RegExp(`\\b${letter.replace('+', '\\+')}`));
  const words = await comment(page).innerText();
  await expect.poll(async () => (await saved(page, 'st1')).narrative).toBe(words);
  await button(page, 'Generate Again').click();
  await expect(comment(page)).not.toHaveText(words);
  await message(page).getByRole('button', { name: 'Undo' }).click();
  await expect(comment(page)).toHaveText(words);
  await page.reload();
  await toTerm2(page);
  await expect(comment(page)).toHaveText(words);
});

test('typing saves by itself, to the student it was typed for, and Escape puts the words back (A5 K19 K20 K22)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await comment(page).press('Enter');
  await page.keyboard.type(' She paints.');
  await expect.poll(async () => (await saved(page, 'st1')).narrative).toBe('She sings. She paints.');
  await page.keyboard.press('Escape');
  await expect(comment(page)).toHaveText('She sings.');
  await comment(page).press('Enter');
  await page.keyboard.type(' She draws.');
  // Gone to another student before typing has rested.
  await rows(page).nth(1).getByRole('link').click();
  await expect(student(page)).not.toHaveText('Cece Adeyemi');
  await expect(comment(page)).not.toContainText('She draws');
  expect((await saved(page, 'st1')).narrative).toBe('She sings. She draws.');
  await rows(page).nth(0).getByRole('link').click();
  await expect(comment(page)).toHaveText('She sings. She draws.');
  await expect(box(page, 'Your Sentences')).toContainText('2 in the Comment');
});

test('a sentence still being changed in its box is saved when Back, or a link, takes the page away (F12)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She sings. She paints.' } });
  await open(page, 'Your Sentences');
  await button(page, 'She paints.').click();
  await page.getByRole('textbox', { name: 'Edit this sentence' }).fill('She draws.');
  // As Back does: the page goes with the cursor still in the box.
  await page
    .getByRole('navigation')
    .getByRole('link', { name: 'Assignments', exact: true })
    .evaluate(link => link.click());
  await expect(page.getByRole('article').first()).toBeVisible();
  expect((await saved(page, 'st1')).narrative).toBe('She sings. She draws.');
});

test('a habit is rated by its keys or a press, and its switch says it in the comment (H2 H4 H8 H16)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await habit(page, 'Completes Work').press('4');
  await expect(habit(page, 'Completes Work')).toHaveAttribute('aria-valuetext', 'Consistently');
  const track = await habit(page, 'Takes Part').boundingBox();
  await page.mouse.click(track.x + track.width * 0.4, track.y + track.height / 2);
  await expect(habit(page, 'Takes Part')).toHaveAttribute('aria-valuetext', 'Sometimes');
  await page.getByRole('switch', { name: 'In the Comment: Completes Work' }).click();
  await expect(comment(page)).toHaveText(/. She sings\.$/);
  expect((await saved(page, 'st1')).habits).toMatchObject({ completes: 4, part: 2 });
  await habit(page, 'Takes Part').press('ArrowDown');
  await expect(student(page)).toHaveText('Cece Adeyemi');
  await habit(page, 'Takes Part').click({ position: { x: 4, y: 12 } }); // the stop it is on
  await expect(habit(page, 'Takes Part')).toHaveAttribute('aria-valuetext', 'Not rated');
});

test('Approve and Next saves the approval and goes on; a changed mark is shown, and nothing approved is rewritten (M1 M7 M9 M10 M11)', async ({
  page,
}) => {
  await start(page);
  await button(page, 'Generate Comment').click();
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(student(page)).not.toHaveText('Cece Adeyemi');
  await expect(rows(page).nth(0).getByRole('img', { name: 'Ready' })).toBeVisible();
  const before = await saved(page, 'st1');
  expect(before.approvedAt).toBeTruthy();
  // Every mark is now the lowest there is.
  await page.evaluate(() => {
    const scores = JSON.parse(localStorage.getItem('gb-scores-sci8'));
    scores.st1 = scores.st1.map(each => ({ ...each, score: 1 }));
    localStorage.setItem('gb-scores-sci8', JSON.stringify(scores));
  });
  await page.reload();
  await toTerm2(page);
  await expect(rows(page).nth(0).getByRole('img', { name: 'Approved, Something Changed' })).toBeVisible();
  await rows(page).nth(0).getByRole('link').click();
  await expect(card(page)).toContainText('Approved text is never changed for you.');
  await expect(card(page)).toContainText(/The grade is now 1\.0\./);
  expect(await saved(page, 'st1')).toMatchObject({ narrative: before.narrative, approvedAt: before.approvedAt });
  await button(page, 'Use the New Sentence').first().click();
  await expect(rows(page).nth(0)).toContainText(/Needs Approval|Out of Date|Next Step/);
  expect((await saved(page, 'st1')).approvedAt ?? null).toBeNull();
});

test('IE can’t be approved with no date, and the press goes to it (D3 M4 M5 N4 N8 N16 N36)', async ({ page }) => {
  await start(page, { rating: { reportingBasis: 'ie' }, isLetter: true });
  await button(page, 'Generate Comment').click();
  await expect(rows(page).nth(0)).toContainText('IE Needs a Date');
  await button(page, 'Approve and Next ›').click();
  await expect(button(page, 'Pick a Date')).toBeFocused();
  await expect(student(page)).toHaveText('Cece Adeyemi');
  await page.keyboard.press('Enter');
  const calendar = page.getByRole('group', { name: 'Pick a deadline' });
  await expect(calendar).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(student(page)).toHaveText('Cece Adeyemi');
  // Closed, it opens again at IE while a date is wanted.
  await page.keyboard.press('Escape');
  await expect(calendar).toHaveCount(0);
  await page.getByRole('radio', { name: 'IE', exact: true }).click();
  await expect(calendar).toBeVisible();
  const day = calendar.locator('button[aria-pressed]:enabled').first();
  const name = await day.getAttribute('aria-label');
  await day.click();
  await expect(calendar).toHaveCount(0);
  await expect(comment(page)).toContainText(name.replace(/^\w+, /, ''));
  await button(page, 'Approve and Next ›').click();
  await expect(student(page)).not.toHaveText('Cece Adeyemi');
});

test('a sentence moves by its handle and its keys, and ✕ has Undo (F1 F8 F9 F10 F11 F14 F25)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // so each is where it will stay when it is dragged
  await start(page, { rating: { narrative: 'Ay one. Bee two. Sea three.' } });
  await open(page, 'Your Sentences');
  const handles = page.getByRole('button', { name: 'Move this sentence. Drag it, or use the arrow keys.' });
  await handles.nth(0).press('ArrowDown');
  await expect(comment(page)).toHaveText('Bee two. Ay one. Sea three.');
  const [from, to] = [await handles.nth(2).boundingBox(), await handles.nth(0).boundingBox()];
  await page.mouse.move(from.x + 8, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(from.x + 8, to.y + 2, { steps: 6 });
  await page.mouse.up();
  await expect(comment(page)).toHaveText('Sea three. Bee two. Ay one.');
  await button(page, 'Bee two.').click();
  await page.keyboard.type(' Buzz');
  await page.keyboard.press('Escape');
  await expect(comment(page)).toHaveText('Sea three. Bee two. Ay one.');
  await button(page, 'Bee two.').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('Bee buzzes');
  await page.keyboard.press('Enter');
  await expect(comment(page)).toHaveText('Sea three. Bee buzzes. Ay one.');
  await button(page, 'Remove From Comment').first().click();
  await expect(comment(page)).toHaveText('Bee buzzes. Ay one.');
  await message(page).getByRole('button', { name: 'Undo' }).click();
  await expect(comment(page)).toHaveText('Sea three. Bee buzzes. Ay one.');
});

test('the Comment Bank puts a sentence in and takes it out, and My Bank keeps one of the teacher’s (L1 L2 L8 L18 L25)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She shares her ideas with care.' } });
  await button(page, 'Comment Bank').click();
  const sheet = page.getByRole('dialog', { name: 'Comment Bank for Cece' });
  await expect(sheet).toContainText('Goes at the end of the comment.');
  await sheet.getByRole('tab', { name: 'Next Step', exact: true }).click();
  await sheet.getByRole('button', { name: 'Use', exact: true }).first().click();
  await expect(sheet.getByRole('button', { name: 'Remove From Comment' })).toHaveCount(1);
  await sheet.getByRole('button', { name: 'Remove From Comment' }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(comment(page)).toHaveText('She shares her ideas with care.');
  await open(page, 'Your Sentences');
  await button(page, 'Keep This Sentence').click(); // it was written before this page
  await button(page, 'Add to My Bank').click();
  const own = page.getByRole('group', { name: 'A sentence of your own' });
  await expect(own).toContainText('[Name] shares [his/her/their] ideas with care.');
  await own.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(box(page, 'Your Sentences')).toContainText('In My Bank');
  // One selected while typing can be kept too.
  await comment(page).press('Enter');
  await page.keyboard.type(' She asks why.');
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Shift+ArrowLeft');
  await card(page).getByRole('button', { name: 'Add to My Bank' }).click();
  await expect(own).toContainText('asks why.');
  await expect(comment(page)).toContainText('She asks why.');
});

test('a private observation and a private answer are never offered, and its words wait for Show (I2 I9 I19)', async ({
  page,
}) => {
  await start(page);
  await open(page, 'Observations');
  const notes = box(page, 'Observations');
  await expect(notes.getByRole('article', { name: /^Note/ })).toContainText('Hidden on screen.');
  await notes.getByRole('button', { name: 'View All 5' }).click();
  const panel = page.getByRole('region', { name: 'Cece’s Observations' });
  await expect(panel.getByRole('article', { name: /^Note/ })).toContainText('Hidden on screen.');
  await expect(card(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(notes.getByRole('button', { name: 'View All 5' })).toBeFocused();
  await open(page, 'Cece’s Voice');
  const own = box(page, 'Cece’s Voice').locator('[data-fact]', { hasText: 'Private' });
  await expect(own).toHaveCount(1);
  await expect(own.getByRole('button')).toHaveCount(0);
});

test('is sound for a screen reader, and nothing goes past the side of a narrow window (N26 N27 N28)', async ({
  page,
}) => {
  test.slow();
  await start(page, { isLetter: true });
  await habit(page, 'Completes Work').press('4');
  await button(page, 'Generate Comment').click();
  for (const name of ['Grade', 'Best Piece', 'Strength', 'Attendance', 'Observations', 'Missing Work', 'Next Step']) {
    await open(page, name);
  }
  await open(page, 'For the Class');
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.waitForTimeout(300); // colours that fade have arrived
    const { violations } = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa']).analyze();
    const found = violations
      .flatMap(({ id, nodes }) => nodes.map(({ target }) => `${id}: ${target.join(' ')}`))
      // The tabs' colours are the owner's to change (new-app-accessibility.spec.js).
      .filter(each => !/^color-contrast: span\[data-name/.test(each));
    expect(found).toEqual([]);
  }
  for (const width of [1280, 768, 400]) {
    await page.setViewportSize({ width, height: 900 });
    const past = await page
      .getByRole('main')
      .evaluate(main =>
        [...main.querySelectorAll('button, p, span, a, input')]
          .filter(each => each.getBoundingClientRect().right > innerWidth + 1 && !each.closest('[role=tablist]'))
          .map(each => each.textContent),
      );
    expect(past, String(width)).toEqual([]);
  }
});

test('Edit Student opens the Student page’s own box, and what is saved shows here and in the list (C10)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await comment(page).press('Enter');
  await page.keyboard.type(' She paints.');
  await button(page, 'More').click();
  await page.getByRole('menuitem', { name: 'Edit Student', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Student' });
  await edit.getByLabel('Last Name').fill('Adebayo');
  await edit.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(edit).toHaveCount(0);
  await expect(student(page)).toHaveText('Cece Adebayo');
  await expect(roster(page)).toContainText('Cece Adebayo');
  await expect(comment(page)).toHaveText('She sings. She paints.');
});

test('the Student page and the Dashboard lead here, and back (D18 E3)', async ({ page }) => {
  await start(page);
  await page.getByRole('link', { name: 'Student Dashboard ›' }).click();
  await expect(page).toHaveURL(/\/student\?id=st1&course=sci8/);
  await page.getByRole('link', { name: /Comment/ }).click();
  await expect(page).toHaveURL(/\/reports\?course=sci8&tab=questionnaire&student=st1/);
  await expect(card(page)).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.getByRole('main').locator('a[href^="/reports"]').first().click();
  await expect(card(page)).toBeVisible();
});

test('the list’s grades go up to the report’s last day, and are the year so far on other pages (B8 D15)', async ({
  page,
}) => {
  await start(page);
  // One piece at the top, with no day, and all the rest at the bottom, today: after Term 1 has ended.
  await page.evaluate(() => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const [all, scores] = [read('gb-assessments-sci8'), read('gb-scores-sci8')];
    const top = all.find(({ id }) => scores.st1.some(({ assessmentId }) => assessmentId === id)).id;
    const today = new Date().toLocaleDateString('en-CA');
    for (const each of all) each.date = each.id === top ? '' : today;
    for (const each of scores.st1) each.score = each.assessmentId === top ? 4 : 1;
    localStorage.setItem('gb-assessments-sci8', JSON.stringify(all));
    localStorage.setItem('gb-scores-sci8', JSON.stringify(scores));
  });
  await page.reload();
  const reports = page.getByLabel('Report', { exact: true }).and(page.locator('select'));
  await reports.selectOption('1');
  await expect(roster(page).getByText(/^Grades to \w+ \d+$/)).toBeVisible();
  await page.getByRole('tab', { name: 'Print Reports', exact: true }).click();
  await expect(rows(page).nth(0)).toContainText('EXT');
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard', exact: true }).click();
  await expect(rows(page).nth(0)).toContainText('EMG');
  await expect(roster(page).getByText(/^Grades to/)).toHaveCount(0);
});

test('a drafted sentence edited with two spaces in it is there once, after going away, a reload and an approval (K20 K22 M1)', async ({
  page,
}) => {
  await start(page);
  await button(page, 'Generate Comment').click();
  await expect(comment(page)).toContainText('Her best piece');
  const drafted = await comment(page).innerText();
  await comment(page).press('Enter');
  const at = drafted.indexOf(' best piece');
  await page.getByRole('textbox', { name: 'Teacher Comment', exact: true }).evaluate((box, place) => {
    box.setSelectionRange(place, place);
  }, at);
  await page.keyboard.type('  It shows real care.');
  const edited = `${drafted.slice(0, at)} It shows real care.${drafted.slice(at)}`;
  await rows(page).nth(1).getByRole('link').click();
  await expect(student(page)).not.toHaveText('Cece Adeyemi');
  await rows(page).nth(0).getByRole('link').click();
  await expect(comment(page)).toHaveText(edited);
  await page.reload();
  await toTerm2(page);
  await expect(comment(page)).toHaveText(edited);
  await button(page, 'Approve and Next ›').click();
  await expect(student(page)).not.toHaveText('Cece Adeyemi');
  await rows(page).nth(0).getByRole('link').click();
  await expect(comment(page)).toHaveText(edited);
  const { narrative, approvedAt } = await saved(page, 'st1');
  expect(approvedAt).toBeTruthy();
  expect(narrative.replace(/\s+/g, ' ')).toBe(edited);
});

test('the Strength box names the skill his comment praises (G14)', async ({ page }) => {
  await start(page);
  await roster(page).getByRole('link', { name: 'Raj Venkatesh' }).click();
  await expect(student(page)).toHaveText('Raj Venkatesh');
  await button(page, 'Generate Again').click();
  await expect(box(page, 'Strength')).toContainText('1 in the Comment');
  await expect(box(page, 'Strength')).toContainText('Hypotheses · 2.0');
  await expect(comment(page)).toContainText('hypotheses');
});

test('a missing IE part is filled from the bank, and stays filled after a reload (N11 N40)', async ({ page }) => {
  await start(page, { rating: { reportingBasis: 'ie', narrative: 'She sings.' }, isLetter: true });
  const plan = page.getByRole('button', { name: '+ Plan Sentence' });
  if (!(await plan.isVisible())) await open(page, 'Next Step');
  await plan.click();
  await button(page, 'Browse Sentences…').click();
  const sheet = page.getByRole('dialog', { name: 'Comment Bank for Cece' });
  await sheet.getByRole('tab', { name: 'Next Step', exact: true }).click();
  await sheet.getByRole('button', { name: /^All · / }).click();
  await sheet.getByRole('button', { name: 'Use', exact: true }).first().click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(plan).toHaveCount(0);
  await page.reload();
  await toTerm2(page);
  await expect(page.getByRole('button', { name: '+ Meeting Sentence' })).toBeVisible();
  await expect(plan).toHaveCount(0);
});

test('Generate with no marked work says so, and leaves what is typed alone (K18 K38)', async ({ page }) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await page.evaluate(() => {
    const scores = JSON.parse(localStorage.getItem('gb-scores-sci8'));
    localStorage.setItem('gb-scores-sci8', JSON.stringify({ ...scores, st1: [] }));
  });
  await page.reload();
  await toTerm2(page);
  const none = page.getByText('No marked work for Cece yet, so there is nothing to draft from.');
  await expect(comment(page)).toHaveText('She sings.');
  await expect(none).toHaveCount(0);
  await button(page, 'Generate Again').click();
  await expect(none).toBeVisible();
  await expect(comment(page)).toHaveText('She sings.');
  expect((await saved(page, 'st1')).narrative).toBe('She sings.');
});

test('Use puts the class’s closing sentence back in the comment (L42)', async ({ page }) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await open(page, 'For the Class');
  await button(page, '+ Closing Sentence for the Class').click();
  await page.keyboard.type('Come by.');
  await page.keyboard.press('Enter');
  await button(page, 'Comment Bank').click();
  const sheet = page.getByRole('dialog', { name: 'Comment Bank for Cece' });
  await sheet.getByRole('tab', { name: 'Closing', exact: true }).click();
  await sheet.getByRole('button', { name: 'Use', exact: true }).click();
  await expect(sheet).toContainText('In the Comment');
  await expect.poll(async () => (await saved(page, 'st1')).narrative).toBe('She sings. Come by.');
});
