// The rebuilt Write Comments: its boxes, its menus and the sheets over it, pressed in Demo Mode's class. Each test names the
// lines of docs/plans/reporting-parity.md it holds. Writing and approving are in new-reporting-write.spec.js.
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

const bank = page => page.getByRole('dialog', { name: 'Comment Bank for Cece' });
/** The teacher's own bank, as this device has it stored. */
const keptOwn = page =>
  page.evaluate(() =>
    JSON.parse(Object.entries(localStorage).find(([key]) => key.includes('comment-templates'))?.[1] ?? '[]'),
  );
const CLASS_LINES = { supportChosen: ['sl-missing', 'sl-revise'], closing: 'Come by.' };
/** The class's own lines, before the page opens. */
const withLines = page =>
  page.evaluate(lines => {
    const setup = JSON.parse(localStorage.getItem('gb-report-config-sci8') ?? '{}') ?? {};
    localStorage.setItem('gb-report-config-sci8', JSON.stringify({ ...setup, commentSettings: lines }));
  }, CLASS_LINES);

test('a class line’s sentence opens the class’s line: Cancel saves nothing, and Return saves it for the class (F16 J14)', async ({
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

test('the Grader opened here changes no mark (J3)', async ({ page }) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  const marks = () => page.evaluate(() => localStorage.getItem('gb-scores-sci8'));
  const before = await marks();
  await open(page, 'Best Piece');
  await button(page, 'Open in Grader ›').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await marks()).toBe(before);
});

test('a bank sentence that doesn’t fit is saved as the teacher’s own, and their own words are kept in the bank once, and only when asked (L11 L16 L31)', async ({
  page,
}) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  await button(page, 'Comment Bank').click();
  const sheet = bank(page);
  const cases = sheet.getByRole('heading', { level: 3 }).getByRole('button');
  await sheet.getByRole('button', { name: /^All · / }).click();
  // One that doesn't fit goes in as written.
  await sheet.getByRole('tab', { name: 'Grade', exact: true }).click();
  await cases.last().click();
  const use = sheet.getByTitle(/It may not match Cece’s marks, so check it\.$/);
  await use.last().click();
  await expect.poll(async () => (await saved(page, 'st1')).draftMeta.teacher_text.length).toBe(1);
  // One of the teacher's own: Escape keeps nothing, the button waits for words, and the same words are kept once.
  await sheet.getByRole('tab', { name: 'Strength', exact: true }).click();
  const own = sheet.getByRole('group', { name: 'A sentence of your own' });
  await button(sheet, '+ Write Your Own').click();
  await expect(own.getByRole('button', { name: 'Add to Strength' })).toBeDisabled();
  await page.keyboard.type('She asks good questions in class.');
  await page.keyboard.press('Escape');
  await expect(own).toHaveCount(0);
  await expect(sheet).toBeVisible();
  expect(await keptOwn(page)).toHaveLength(0);
  for (let i = 0; i < 2; i += 1) {
    await button(sheet, '+ Write Your Own').click();
    await page.keyboard.type('She asks good questions in class.');
    await page.keyboard.press('Enter');
    await expect(own).toHaveCount(0);
  }
  expect(await keptOwn(page)).toHaveLength(1);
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
  expect(await keptOwn(page)).toEqual([]);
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
  await open(page, 'Grade');
  const grade = box(page, 'Grade');
  await grade.getByRole('button', { name: 'Say This' }).first().click();
  await expect(grade.getByRole('button', { name: 'Other Ways ▾' })).toHaveCount(1);
  const was = (await saved(page, 'st1')).narrative;
  await button(grade, 'Other Ways ▾').click();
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

test('Suggested for Your Bank keeps only what Keep is pressed on, and Done ends it after a reload too (L27 L28)', async ({
  page,
}) => {
  await start(page);
  const said = [
    'She explains clearly why each source can be trusted.',
    'She writes her lab notes where she can find them.',
    'She reads each question twice before answering it.',
  ];
  await page.evaluate(texts => {
    const students = JSON.parse(localStorage.getItem('gb-students-sci8'));
    const hers = students.filter(({ id, pronouns }) => id !== 'st1' && pronouns === 'she/her').map(({ id }) => id);
    const comments = students.map(({ id }) => {
      const own = texts[hers.indexOf(id)];
      const narrative = own ?? 'Hi.';
      const draftMeta = {
        v: 1,
        sentences: own ? [{ id: 'text:1', part: null, step: 'overall', text: narrative, edited: true }] : [],
        teacher_text: [narrative],
      };
      const approvedAt = id === 'st1' ? null : '2026-12-09T19:00:00Z';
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
  await cards.nth(1).getByRole('button', { name: 'Skip' }).click();
  await expect(cards).toHaveCount(2);
  await cards.nth(0).getByRole('button', { name: 'Keep' }).click();
  await expect(cards).toHaveCount(1);
  await sheet.getByRole('button', { name: 'Done' }).click();
  await page.reload();
  await toTerm2(page);
  await expect(card(page)).toBeVisible();
  await expect(sheet).toHaveCount(0);
  // As written above, with the student's own words made blanks.
  expect((await keptOwn(page)).map(({ text }) => text)).toEqual([
    '{He} [explains|explain] clearly why each source can be trusted.',
  ]);
});

test('nothing is sent in Demo Mode (A16)', async ({ page }) => {
  const sent = [];
  page.on('request', request => {
    if (new URL(request.url()).origin !== new URL(NEW_APP, page.url()).origin || request.method() !== 'GET')
      sent.push(request.url());
  });
  await start(page);
  await button(page, 'Generate Comment').click();
  await habit(page, 'Takes Part').press('3');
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
  await expect(comment(page)).toContainText('He draws.');
});

test('a newer comment typed in another tab waits while this one is open to type in, and is not saved over (A18)', async ({
  page,
  context,
}) => {
  await start(page, { rating: { narrative: 'She sings.' } });
  const other = await context.newPage();
  await other.goto(`${NEW_APP}/reports?course=sci8&tab=questionnaire&student=st1`);
  await toTerm2(other);
  await expect(comment(other)).toHaveText('She sings.');
  await comment(page).press('Enter');
  const typing = page.getByRole('textbox', { name: 'Teacher Comment' });
  await expect(typing).toBeFocused();
  await page.evaluate(() => {
    const read = () => JSON.parse(localStorage.getItem('gb-term-ratings-sci8')).st1['term-2'].narrative;
    window.__heard = [];
    new BroadcastChannel('td-data-sync').onmessage = event => {
      const note = [event.data.field, performance.now() | 0, read()];
      window.__heard.push(note);
      for (const ms of [0, 50, 500, 2000]) setTimeout(() => note.push(ms + ': ' + read()), ms);
    };
    addEventListener('storage', event => window.__heard.push(['storage', event.key, performance.now() | 0]));
  });
  await comment(other).press('Enter');
  await other.keyboard.type(' She paints.');
  await expect.poll(async () => (await saved(page, 'st1')).narrative).toBe('She sings. She paints.');
  await expect(typing).toHaveValue('She sings.');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(4000);
  console.log(
    'LOOK heard',
    JSON.stringify(await page.evaluate(() => window.__heard)),
    'shown',
    await comment(page).textContent(),
    'held',
    JSON.stringify(await page.evaluate(() => window.getTermRatings?.('sci8')?.st1)),
  );
  await expect(comment(page)).toHaveText('She sings. She paints.');
  expect((await saved(page, 'st1')).narrative).toBe('She sings. She paints.');
});
