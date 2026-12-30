// Download All My Data in the rebuilt app's account menu (app/AccountMenu.tsx), in Demo Mode, against the file the old
// computer app made of the same class on Dec 29, 2026, before it was deleted. Each test names the lines of
// docs/plans/settings-parity.md it holds.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';

// A kept copy of ExcelJS would answer in place of the one held back below.
test.use({ serviceWorkers: 'block', timezoneId: 'America/Vancouver', locale: 'en-CA' });

/** The old app's file, its name and every sheet's rows, each cell with the colour behind it, and the Demo Mode class it was
    made from, as this device had it saved. The sample class's ids are new each time and its days count from today, so the
    file is only the same for that class with the clock at NOW. */
const OLD = JSON.parse(gunzipSync(readFileSync('e2e/fixtures/all-my-data-kept.json.gz')).toString());
const NOW = new Date('2026-12-02T10:00:00-08:00');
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

// Its title is the one e2e/waiting.js knows it by: "today's app" is the old one, whose file was kept.
test('saves the file today’s app saves, cell for cell (E1 E2 E3 E4 E5 E6 E7 E8 E9)', async ({ page }) => {
  test.slow();
  await page.clock.setFixedTime(NOW);
  await page.goto(NEW_APP + '/login.html');
  await page.evaluate(saved => {
    localStorage.clear();
    for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, value);
  }, OLD.saved);
  await page.evaluate(moreClasses);
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByRole('grid')).toBeVisible();
  // The page brings none of what makes the file.
  const brought = () => performance.getEntriesByType('resource').filter(({ name }) => /all-my-data|exceljs/.test(name));
  expect(await page.evaluate(brought)).toEqual([]);
  const [ours] = await Promise.all([page.waitForEvent('download'), choose(page)]);
  await expect(words(page)).toHaveCount(0);

  // Safari's engine on GitHub's Linux writes a space in a file's name as _.
  expect(ours.suggestedFilename()).toMatch(/^FullVision[ _]–[ _]Demo[ _]Teacher[ _]–[ _]\d{4}-\d\d-\d\d\.xlsx$/);
  expect(ours.suggestedFilename().replaceAll('_', ' ')).toBe(OLD.name);
  const mine = await readFile(page, await ours.path());
  expect(mine.map(({ name }) => name)).toEqual(OLD.sheets.map(({ name }) => name));
  for (const [at, sheet] of OLD.sheets.entries()) expect(mine[at].rows, sheet.name).toEqual(sheet.rows);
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
