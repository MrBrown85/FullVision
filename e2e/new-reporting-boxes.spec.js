// The rebuilt Write Comments: its boxes, its menus and the sheets over it, pressed in Demo Mode's class. Each test names the
// lines of docs/plans/reporting-parity.md it holds. Writing and approving are in new-reporting-write.spec.js.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { FONTS, useFont } from './wide-font.js';

// The wide font is a style the page's own rules would refuse.
test.use({ viewport: { width: 1440, height: 1000 }, bypassCSP: true });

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

const bank = page => page.getByRole('dialog', { name: 'Comment Bank for Cece' });
/** What is copied, in place of the computer's clipboard. */
const watchCopies = page =>
  page.addInitScript(() => {
    window.__copied = 0;
    navigator.clipboard.writeText = async () => void (window.__copied += 1);
  });
const copies = page => page.evaluate(() => window.__copied);
const CLASS_LINES = { supportChosen: ['sl-missing', 'sl-revise'], closing: 'Come by.' };
/** The class's own lines, before the page opens. */
const withLines = page =>
  page.evaluate(lines => {
    const setup = JSON.parse(localStorage.getItem('gb-report-config-sci8') ?? '{}') ?? {};
    localStorage.setItem('gb-report-config-sci8', JSON.stringify({ ...setup, commentSettings: lines }));
  }, CLASS_LINES);

test('a class line’s sentence opens the class’s line, and the next step the class shares stands above the closing (F16 J14 J18)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await withLines(page);
  await page.reload();
  await toTerm2(page);
  for (const at of [0, 1]) {
    await rows(page).nth(at).getByRole('link').click();
    await page.getByRole('button', { name: /^Generate / }).click();
    await expect(comment(page)).toContainText('Come by.');
  }
  await rows(page).nth(0).getByRole('link').click();
  const lines = box(page, 'For the Class');
  await open(page, 'For the Class');
  await lines.getByRole('button', { name: 'Come by.', exact: true }).click();
  const closing = lines.getByRole('textbox', { name: 'Closing Sentence for Science 8' });
  await expect(closing).toBeFocused();
  const shared = lines.getByText('Shared next step:');
  await expect(lines).toContainText(/Shared next step: .+ of 27 students/);
  expect((await shared.boundingBox()).y).toBeLessThan((await closing.boundingBox()).y);
  await closing.fill('Gone.');
  await lines.getByRole('button', { name: 'Cancel' }).click();
  await expect(comment(page)).toContainText('Come by.');
  await lines.getByRole('button', { name: 'Change' }).first().click();
  await lines.getByRole('textbox').fill('Write to me.');
  await page.keyboard.press('Enter');
  await expect(comment(page)).toContainText('Write to me.');
  await expect.poll(async () => (await saved(page, 'st1')).narrative).toContain('Write to me.');
  const menu = page.getByRole('dialog', { name: 'Support Line' });
  await lines.getByRole('button', { name: 'Support Line ▾' }).click();
  await menu.getByRole('button', { name: /^In class, I will ask about missing work/ }).click();
  await expect(menu).toHaveCount(0);
  await expect.poll(async () => (await saved(page, 'st1')).narrative).toContain('I will ask about missing work');
  await lines
    .getByTitle('Change this line for the class.')
    .filter({ hasText: 'I will ask about missing work' })
    .click();
  await expect(menu).toBeVisible();
});

test('⌘⇧C copies nothing from behind the Grader or a sheet, and the Grader opened here changes no mark (J3 N19 N20)', async ({
  page,
}) => {
  await watchCopies(page);
  await start(page, { rating: { narrative: 'She sings.' } });
  const marks = () => page.evaluate(() => localStorage.getItem('gb-scores-sci8'));
  const before = await marks();
  await open(page, 'Best Piece');
  await button(page, 'Open in Grader ›').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+Shift+C');
  await page.keyboard.press('ArrowDown');
  expect(await copies(page)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(student(page)).toHaveText('Cece Adeyemi');
  expect(await marks()).toBe(before);
  await page.keyboard.press('ControlOrMeta+Shift+C');
  expect(await copies(page)).toBe(1);
});

test('the Comment Bank searches at once, keeps the cases as they were left, and puts in one that doesn’t fit as the teacher’s own (L8 L11 L16 L31 L44)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await button(page, 'Comment Bank').click();
  const sheet = bank(page);
  const search = sheet.getByRole('textbox', { name: 'Search sentences' });
  await expect(search).toBeFocused();
  const cases = sheet.getByRole('heading', { level: 3 }).getByRole('button');
  await sheet.getByRole('tab', { name: 'Strength', exact: true }).click();
  const first = cases.first();
  await expect(first).toHaveAttribute('aria-expanded', 'true');
  await first.click();
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  // Another part, and back.
  await sheet.getByRole('tab', { name: 'Grade', exact: true }).click();
  await expect(sheet.getByRole('tab', { name: 'Grade', exact: true })).toHaveAttribute('aria-selected', 'true');
  await sheet.getByRole('tab', { name: 'Strength', exact: true }).click();
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  // A search opens every case it finds something in.
  await sheet.getByRole('button', { name: /^All · / }).click();
  await search.fill('evidence');
  await expect
    .poll(() => cases.evaluateAll(all => all.length > 0 && all.every(each => each.ariaExpanded === 'true')))
    .toBe(true);
  await search.fill('');
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  // One that doesn't fit goes in as written.
  await sheet.getByRole('tab', { name: 'Grade', exact: true }).click();
  await cases.last().click();
  const use = sheet.getByTitle(/It may not match Cece’s marks, so check it\.$/);
  await use.last().click();
  await expect.poll(async () => (await saved(page, 'st1')).draftMeta.teacher_text.length).toBe(1);
  // One of the teacher's own: Escape keeps nothing, the button waits for words, and the same words are kept once.
  await sheet.getByRole('tab', { name: 'Strength', exact: true }).click();
  const own = sheet.getByRole('group', { name: 'A sentence of your own' });
  const kept = () =>
    page.evaluate(() => Object.entries(localStorage).find(([key]) => key.includes('comment-templates'))?.[1] ?? '[]');
  await button(sheet, '+ Write Your Own').click();
  await expect(own.getByRole('button', { name: 'Add to Strength' })).toBeDisabled();
  await page.keyboard.type('She asks good questions in class.');
  await page.keyboard.press('Escape');
  await expect(own).toHaveCount(0);
  await expect(sheet).toBeVisible();
  expect(JSON.parse(await kept())).toHaveLength(0);
  for (let i = 0; i < 2; i += 1) {
    await button(sheet, '+ Write Your Own').click();
    await page.keyboard.type('She asks good questions in class.');
    await page.keyboard.press('Enter');
    await expect(own).toHaveCount(0);
  }
  expect(JSON.parse(await kept())).toHaveLength(1);
});

test('× takes an own sentence out of the bank, and Undo puts it back; the comment’s chip stays after a reload (F13 L23)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await button(page, 'Comment Bank').click();
  const sheet = bank(page);
  await sheet.getByRole('tab', { name: 'Strength', exact: true }).click();
  await button(sheet, '+ Write Your Own').click();
  await page.keyboard.type('She asks good questions in class.');
  await page.keyboard.press('Enter');
  const row = sheet.getByRole('listitem').filter({ hasText: 'asks good questions in class.' });
  await expect(row).toContainText('Yours');
  await row.getByRole('button', { name: 'Use', exact: true }).click();
  await expect(row).toContainText('In the Comment');
  await row.getByRole('button', { name: 'Delete this sentence from your bank' }).click();
  await expect(row).toHaveCount(0);
  await expect(page.getByText('Removed from your bank.')).toBeVisible();
  expect((await saved(page, 'st1')).narrative).toContain('asks good questions in class.');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row).toHaveCount(1);
  await sheet.getByRole('button', { name: 'Done' }).click();
  await page.reload();
  await toTerm2(page);
  await expect(comment(page)).toContainText('asks good questions in class.');
  await open(page, 'Strength');
  await expect(box(page, 'Strength')).toContainText('In My Bank');
  // With no Undo it is gone once the message has closed, and the comment keeps it.
  await button(page, 'Comment Bank').click();
  await sheet.getByRole('tab', { name: 'Strength', exact: true }).click();
  await row.getByRole('button', { name: 'Delete this sentence from your bank' }).click();
  await expect(page.getByText('Removed from your bank.')).toHaveCount(0, { timeout: 10_000 });
  await page.reload();
  await toTerm2(page);
  await expect(comment(page)).toContainText('asks good questions in class.');
  await button(page, 'Comment Bank').click();
  await sheet.getByRole('tab', { name: 'Strength', exact: true }).click();
  await expect(sheet.getByRole('listitem').first()).toBeVisible();
  await expect(row).toHaveCount(0);
});

test('+ Write Your Own adds a sentence to its box, and Other Ways puts another wording in its place (E16 F6)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await open(page, 'Next Step');
  const next = box(page, 'Next Step');
  await button(next, '+ Write Your Own').click();
  await page.keyboard.type('Not this');
  await page.keyboard.press('Escape');
  await button(next, '+ Write Your Own').click();
  await page.keyboard.type('She will draw a map');
  await page.keyboard.press('Enter');
  await expect(next).toContainText('She will draw a map.');
  await expect.poll(async () => (await saved(page, 'st1')).narrative).toBe('She will draw a map. She sings.');
  await next.getByRole('button', { name: 'Say This' }).first().click();
  await expect(next.getByRole('button', { name: 'Other Ways ▾' })).toHaveCount(1);
  const was = (await saved(page, 'st1')).narrative;
  await button(next, 'Other Ways ▾').click();
  const way = page.getByRole('list', { name: 'Other ways to say this' }).getByRole('listitem').first();
  const words = (await way.locator('span').first().innerText()).trim();
  await way.getByRole('button', { name: 'Use' }).click();
  await expect.poll(async () => (await saved(page, 'st1')).narrative).toContain(words);
  expect(was).not.toContain(words);
});

test('every key of a habit is the slider’s own, and each rating is saved (H5)', async ({ page }) => {
  await start(page);
  const slider = habit(page, 'Completes Work');
  const rating = async () => (await saved(page, 'st1')).habits?.completes ?? 0;
  for (const [key, value] of [
    ['End', 4],
    ['ArrowLeft', 3],
    ['Home', 1],
    ['ArrowRight', 2],
    ['ArrowUp', 3],
    ['Delete', 0],
    ['4', 4],
    ['Backspace', 0],
  ]) {
    await slider.press(key);
    await expect.poll(rating, key).toBe(value);
  }
  await expect(student(page)).toHaveText('Cece Adeyemi');
});

test('Suggested for Your Bank: the keyboard goes to Keep each time, then to Done, and Done ends it (L29 L56 N61)', async ({
  page,
}) => {
  await watchCopies(page);
  await start(page);
  const said = ['her sources', 'her graphs', 'her methods'].map(
    what => `She explains clearly why ${what} can be trusted.`,
  );
  await page.evaluate(texts => {
    const students = JSON.parse(localStorage.getItem('gb-students-sci8'));
    const comments = students.map(({ id }, i) => {
      const narrative = texts[i - 1] ?? 'Hi.';
      const draftMeta = {
        v: 1,
        sentences: texts[i - 1] ? [{ id: 'text:1', part: null, step: 'overall', text: narrative, edited: true }] : [],
        teacher_text: [narrative],
      };
      const approvedAt = i ? '2026-12-09T19:00:00Z' : null; // the first is the last to approve
      return [id, { 'term-2': { narrative, approvedAt, draftMeta } }];
    });
    localStorage.setItem('gb-term-ratings-sci8', JSON.stringify(Object.fromEntries(comments)));
  }, said);
  await page.reload();
  await toTerm2(page);
  const sheet = page.getByRole('dialog', { name: 'Suggested for Your Bank' });
  const cards = sheet.getByRole('article');
  await button(page, 'Approve and Next ›').click();
  await expect(cards).toHaveCount(3);
  await page.keyboard.press('ControlOrMeta+Shift+C');
  expect(await copies(page)).toBe(0);
  // Not the first, so the one the keyboard was sent to as the sheet opened is still there.
  await cards.nth(1).getByRole('button', { name: 'Skip' }).click();
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0).getByRole('button', { name: 'Keep' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(cards).toHaveCount(1);
  await expect(cards.nth(0).getByRole('button', { name: 'Keep' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(sheet.getByRole('button', { name: 'Done' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.reload();
  await toTerm2(page);
  await expect(card(page)).toBeVisible();
  await expect(sheet).toHaveCount(0);
});

test('nothing is sent in Demo Mode, and ⋯ (More) has its two, each with an icon (A16 C8)', async ({ page }) => {
  const sent = [];
  page.on('request', request => {
    if (new URL(request.url()).origin !== new URL(NEW_APP, page.url()).origin || request.method() !== 'GET')
      sent.push(request.url());
  });
  await start(page);
  await button(page, 'Generate Comment').click();
  await habit(page, 'Takes Part').press('3');
  await button(page, 'More').click();
  const items = page.getByRole('menuitem');
  await expect(items).toHaveText(['Edit Student', 'Where This Information Comes From']);
  await expect(items.locator('svg')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await button(page, 'Approve and Next ›').click();
  await expect(student(page)).not.toHaveText('Cece Adeyemi');
  expect(sent.filter(url => !url.startsWith('data:') && !url.startsWith('blob:'))).toEqual([]);
});

test('changing class saves what is being typed, puts the message away, and comes back to the student left open (A6)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await page.evaluate(() => {
    const own = { name: 'Science 8', gradingSystem: 'proficiency' };
    const courses = { sci8: { ...own, id: 'sci8', block: 'A' }, sci8b: { ...own, id: 'sci8b', block: 'B' } };
    localStorage.setItem('gb-courses', JSON.stringify(courses));
    for (const part of ['students', 'learningmap'])
      localStorage.setItem(`gb-${part}-sci8b`, localStorage.getItem(`gb-${part}-sci8`));
    localStorage.setItem('gb-assessments-sci8b', '[]');
  });
  await page.reload();
  await toTerm2(page);
  const classes = page.getByLabel('Select course');
  await rows(page).nth(2).getByRole('link').click();
  await expect(student(page)).not.toHaveText('Cece Adeyemi');
  const third = await student(page).innerText();
  await rows(page).nth(0).getByRole('link').click();
  await expect(student(page)).toHaveText('Cece Adeyemi');
  await open(page, 'Your Sentences');
  await box(page, 'Your Sentences').getByRole('button', { name: 'Remove From Comment' }).click();
  await expect(message(page)).toContainText('Removed from the comment.');
  await rows(page).nth(2).getByRole('link').click();
  await comment(page).or(page.getByText('No comment yet')).click();
  await page.keyboard.type('He draws.');
  await classes.selectOption('B · Science 8');
  await expect(classes).toHaveValue('sci8b');
  await expect(message(page)).toHaveCount(0);
  await expect(card(page)).toContainText('No comment yet');
  await classes.selectOption('A · Science 8');
  await expect(student(page)).toHaveText(third);
  await toTerm2(page);
  await expect(comment(page)).toHaveText('He draws.');
});

const BOXES = ['Grade', 'Best Piece', 'Strength', 'Attendance', 'Missing Work', 'Next Step', 'For the Class'];

test('adding, moving or taking out a sentence never moves the page under the teacher (E21)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 620 });
  await start(page, { rating: { narrative: 'Ay one. Bee two. Sea three.' } });
  for (const name of [...BOXES, 'Your Sentences']) await open(page, name);
  const next = box(page, 'Next Step');
  const say = next.getByRole('button', { name: 'Say This' }).first();
  await say.scrollIntoViewIfNeeded();
  const topOf = locator => locator.evaluate(each => Math.round(each.getBoundingClientRect().top));
  const heading = next.getByRole('heading', { level: 2 });
  const before = await topOf(heading);
  await say.click();
  await expect(next).toContainText('1 in the Comment');
  expect(Math.abs((await topOf(heading)) - before)).toBeLessThan(4);
  const yours = box(page, 'Your Sentences');
  const handle = yours.getByRole('button', { name: /^Move this sentence/ }).first();
  await handle.scrollIntoViewIfNeeded();
  const at = await topOf(yours.getByRole('heading', { level: 2 }));
  await handle.press('ArrowDown');
  await expect(comment(page)).toContainText('Bee two. Ay one.');
  await yours.getByRole('button', { name: 'Remove From Comment' }).first().click();
  await expect(comment(page)).not.toContainText('Bee two.');
  expect(Math.abs((await topOf(yours.getByRole('heading', { level: 2 }))) - at)).toBeLessThan(4);
});

test('no word is cut, in a wide font too, but the fact in a box’s heading (N29)', async ({ page }) => {
  await start(page, { isLetter: true });
  await button(page, 'Generate Comment').click();
  for (const name of BOXES) await open(page, name);
  for (const font of FONTS)
    for (const width of [1366, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await useFont(page, font);
      const cut = await page.getByRole('main').evaluate(main =>
        [...main.querySelectorAll('*')]
          .filter(
            each =>
              each.childNodes.length && [...each.childNodes].some(node => node.nodeType === 3 && node.data.trim()),
          )
          .filter(each => getComputedStyle(each).overflowX !== 'visible' && each.scrollWidth > each.clientWidth + 1)
          .filter(each => !each.closest('h2 button'))
          .map(each => each.textContent.trim().slice(0, 60)),
      );
      expect(cut, `${font} at ${width}`).toEqual([]);
    }
});
