// Download All My Data in the rebuilt app's account menu (app/AccountMenu.tsx), in Demo Mode, against today's. Each test
// names the lines of docs/plans/settings-parity.md it holds.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { appBooted } from './app-booted.js';
import { NEW_APP } from './new-app.js';

// A kept copy of ExcelJS would answer in place of the one held back below.
test.use({ serviceWorkers: 'block' });

const LIBRARY = '**/vendor/exceljs.min.js*';
const SHEETS = [
  ...[
    'Contents',
    'Summary',
    'A · Science 8',
    'B · Science 9',
    'Science 7 (Archived)',
    'Rubric Levels',
    'Feedback',
    'Observations',
    'Reports',
  ],
  ...['Reflections', 'Goals & Reflections', 'Grade Overrides', 'Handouts and Links', 'Bulletins', 'Bulletins Seen'],
  ...['Quizzes', 'Quiz Answers'],
];
const words = page => page.getByRole('status').filter({ hasText: /Loading class|Building the file|could not be made/ });

async function choose(page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Download All My Data' }).click();
}

/** Demo Mode's class showing both grades, with one of each thing it lacks, and copies of it: one on letters and one
    archived. */
function moreClasses() {
  const put = (kind, value) => localStorage.setItem(`gb-${kind}-sci8`, JSON.stringify(value));
  const area = JSON.parse(localStorage.getItem('gb-learningmap-sci8')).sections[0].id;
  const [piece] = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
  put('goals', { st1: { [area]: 'Ask one question a day.' } });
  put('reflections', { st1: { [area]: { text: 'I planned my test first.', confidence: 3, date: '2026-12-01' } } });
  put('overrides', { st1: { [area]: { level: 4, calculated: 3, reason: 'Oral evidence.', date: '2026-12-02' } } });
  put('assessment-resources', {
    rows: [{ id: 'r1', assessment_id: piece.id, kind: 'link', title: 'Lab Safety', url: 'https://example.com/lab' }],
  });
  const course = { gradeLevel: '8', levelOrder: 'asc' };
  const courses = {
    sci8: { ...course, id: 'sci8', name: 'Science 8', block: 'A', gradingSystem: 'both' },
    sci9: { ...course, id: 'sci9', name: 'Science 9', block: 'B', gradingSystem: 'letter' },
    sci7: { ...course, id: 'sci7', name: 'Science 7', gradingSystem: 'proficiency', archived: true },
  };
  for (const key of Object.keys(localStorage).filter(name => name.endsWith('-sci8')))
    for (const id of ['sci9', 'sci7']) localStorage.setItem(key.replace(/sci8$/, id), localStorage.getItem(key));
  // Demo Mode reads a class that isn't open from the device again for every cell, so the copies have one student's marks.
  const { st1 } = JSON.parse(localStorage.getItem('gb-scores-sci8'));
  for (const id of ['sci9', 'sci7']) localStorage.setItem('gb-scores-' + id, JSON.stringify({ st1 }));
  localStorage.setItem('gb-courses', JSON.stringify(courses));
  return { ...localStorage };
}

/** Every sheet in order: each cell's value and the colour behind it. */
const readFile = (page, path) =>
  page.evaluate(
    async bytes => {
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(new Uint8Array(bytes).buffer);
      return book.worksheets.map(sheet => {
        const { name, rowCount, columnCount } = sheet; // counted afresh each time they are read
        const rows = Array.from({ length: rowCount }, (_, row) =>
          Array.from({ length: columnCount }, (_, column) => {
            const { value, fill } = sheet.getCell(row + 1, column + 1);
            return [value, fill?.fgColor?.argb ?? null];
          }),
        );
        return { name, rows: rows.map(row => JSON.stringify(row)) };
      });
    },
    [...readFileSync(path)],
  );

test('saves the file today’s app saves, cell for cell (E1 E2 E3 E4 E5 E6 E7 E8 E9)', async ({ page }) => {
  test.slow();
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/);
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  const copy = await page.evaluate(moreClasses);
  await page.reload();
  await appBooted(page);
  await page.locator('[data-action="toggleUserMenu"]').click();
  const [theirs] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-action="exportAllData"]').click(),
  ]);
  const today = await readFile(page, await theirs.path());

  await page.goto(NEW_APP + '/login.html');
  await page.evaluate(all => {
    localStorage.clear();
    for (const [key, value] of Object.entries(all)) localStorage.setItem(key, value);
  }, copy);
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByRole('grid')).toBeVisible();
  // The page brings none of what makes the file.
  const brought = () => performance.getEntriesByType('resource').filter(({ name }) => /all-my-data|exceljs/.test(name));
  expect(await page.evaluate(brought)).toEqual([]);
  const [ours] = await Promise.all([page.waitForEvent('download'), choose(page)]);
  await expect(words(page)).toHaveCount(0);

  // Safari's engine on GitHub's Linux writes a space in a file's name as _.
  expect(ours.suggestedFilename()).toMatch(/^FullVision[ _]–[ _]Demo[ _]Teacher[ _]–[ _]\d{4}-\d\d-\d\d\.xlsx$/);
  expect(ours.suggestedFilename()).toBe(theirs.suggestedFilename());
  const mine = await readFile(page, await ours.path());
  expect(mine.map(({ name }) => name)).toEqual(today.map(({ name }) => name));
  for (const [at, sheet] of today.entries()) expect(mine[at].rows, sheet.name).toEqual(sheet.rows);
  // Every kind of sheet there is, so none is the same only by being missing from both.
  expect(mine.map(({ name }) => name)).toEqual(expect.arrayContaining(SHEETS));
});

test('says what it is doing, and to try again when the file can’t be made (E10)', async ({ page }) => {
  await page.goto(NEW_APP + '/login.html?demo=1');
  await expect(page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem')).toHaveCount(27);
  let go;
  const held = new Promise(resolve => (go = resolve));
  await page.route(LIBRARY, async route => {
    await held;
    await route.abort();
  });
  await choose(page);
  await expect(words(page)).toHaveText('Loading classes…');
  go();
  await expect(words(page)).toHaveText('The file could not be made. Please try again.');
  await expect(words(page)).toHaveCount(0);

  await page.unroute(LIBRARY);
  await Promise.all([page.waitForEvent('download'), choose(page)]);
  await expect(words(page)).toHaveCount(0);
});
