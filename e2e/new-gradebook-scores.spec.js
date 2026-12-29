// What a score looks like and how one is typed in the rebuilt Gradebook's Scores view (features/gradebook/), in Demo Mode.
// Each test names the lines of docs/plans/gradebook-parity.md it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { NEW_APP } from './new-app.js';
import { chooseCell } from './new-grader.js';

const EXAM = 'Mid-Year Comprehensive Exam';
const POINTS = 'Data Reading Quiz';
const LEVEL = 'Mid-Year Lab Skills Check';
const CECE = 'Cece Adeyemi';
const NOOR = 'Noor Al-Rashid';

const grid = page => page.getByRole('grid', { name: 'Scores' });
const title = (page, work) => page.getByRole('button', { name: new RegExp(`^${work}`) });
const column = async (page, work) =>
  page.locator(`[data-row][data-column="${await title(page, work).getAttribute('data-title')}"]`);
const cell = async (page, who, work) =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: who, exact: true }) })
    .locator(await column(page, work));
const box = page => page.getByRole('gridcell').getByRole('spinbutton');
const pick = async (page, score, name) => {
  await score.click({ button: 'right' });
  await page.getByRole('menuitem', { name, exact: true }).click();
};
/** What an element's ::before or ::after is drawn with. */
const drawn = (part, pseudo, property) =>
  part.evaluate((el, [which, name]) => getComputedStyle(el, which).getPropertyValue(name), [pseudo, property]);

async function openScores(page) {
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
}
/** The class's saved copy, changed before the page is opened on it. */
async function withSaved(page, change) {
  await page.evaluate(change);
  await openScores(page);
}
/** The marks and the status saved for one student on one piece. */
const saved = (page, who, work) =>
  page.evaluate(
    ([name, title]) => {
      const read = key => JSON.parse(localStorage.getItem(key));
      const { id } = read('gb-students-sci8').find(each => `${each.firstName} ${each.lastName}` === name);
      const piece = read('gb-assessments-sci8').find(each => each.title === title).id;
      const marks = read('gb-scores-sci8')[id].filter(each => each.assessmentId === piece);
      return {
        scores: marks.map(each => each.score),
        signs: marks.map(each => each.mod || 0),
        status: read('gb-statuses-sci8')[`${id}:${piece}`] ?? null,
      };
    },
    [who, work],
  );
const savedScores = async (page, who, work) => (await saved(page, who, work)).scores;

test.beforeEach(async ({ page }) => {
  // Big enough to draw every row and column.
  await page.setViewportSize({ width: 3200, height: 1500 });
  await openDemo(page);
  await openScores(page);
});

test('a title slants, and says its date, its total, Pair or Group, and Needs a Category (E1)', async ({ page }) => {
  await withSaved(page, () => {
    const work = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
    Object.assign(
      work.find(each => each.title === 'Data Reading Quiz'),
      { categoryId: null, category_id: null, date: '2026-12-11' },
    );
    // The Dashboard gives the sample class's pair work groups, so it is made pair work again here.
    Object.assign(
      work.find(each => each.title === 'Light Refraction Lab'),
      { collaboration: 'pair', pairs: [['st16', 'st17']], groups: [] },
    );
    localStorage.setItem('gb-assessments-sci8', JSON.stringify(work));
  });
  await expect(title(page, POINTS)).toContainText(/Dec 11(, 2026)? · Out of 10 · Needs a Category$/);
  await expect(title(page, POINTS).getByText('Needs a Category')).toHaveAttribute(
    'title',
    /^This class has categories/,
  );
  await expect(title(page, 'Light Refraction Lab')).toContainText(/[A-Z][a-z]{2} \d+(, \d{4})? · Pair$/);
  await expect(title(page, 'The Conscription Crisis')).toContainText(/ · Group$/);
  // Complete work has no total to say, and work in a category doesn't ask for one.
  await expect(title(page, 'Lab Safety Contract')).toContainText(/[A-Z][a-z]{2} \d+(, \d{4})?$/);
  const { width, height } = await title(page, EXAM).getByText(EXAM).boundingBox();
  expect(Math.min(width, height)).toBeGreaterThan(80);
});

/** What today's page hands over for every student and piece: the export's rows, then the printed sheet's. */
async function todaysSheets(page) {
  await page.goto('/gradebook?course=sci8');
  const more = async name => {
    await page.locator('.gb-toolbar [data-atb="more"]').click();
    await page.getByRole('menuitem', { name }).click();
  };
  const downloaded = page.waitForEvent('download');
  await more('Export');
  const file = await (await downloaded).createReadStream();
  const [heads, ...lines] = Buffer.concat(await file.toArray())
    .toString()
    .split('\n')
    .map(line => line.slice(1, -1).split('","'));
  const exported = lines.map(line =>
    Object.fromEntries(line.map((text, at) => [heads[at].replace(/ \(\d{4}-\d\d-\d\d\)$/, ''), text])),
  );

  await page.evaluate(() => {
    window.print = () => {
      window.printed = [...document.querySelectorAll('#grades-print-root .gp-page')].map(sheet => ({
        heads: [...sheet.querySelectorAll('th.gp-ch[data-col]')].map(head => head.title),
        rows: [...sheet.querySelectorAll('.gp-row')].map(row =>
          [...row.querySelectorAll('td.gp-cell')].map(each => each.textContent),
        ),
      }));
    };
  });
  await more('Print Grades');
  await page.getByRole('button', { name: /^Scores / }).click();
  await page.getByRole('menuitemradio', { name: 'Points' }).click();
  await page.locator('[data-pb="print"]').click();
  await expect.poll(() => page.evaluate(() => window.printed?.length ?? 0)).toBeGreaterThan(0);
  return { exported, printed: await page.evaluate(() => window.printed) };
}

test('every cell shows what today’s export and printed sheet show, a new score too (E2)', async ({ page }) => {
  test.slow();
  await chooseCell(await cell(page, CECE, POINTS));
  await page.keyboard.type('4.5');
  await page.keyboard.press('Tab');
  await expect.poll(() => savedScores(page, CECE, POINTS)).toEqual([4.5]);
  const titles = await page
    .getByRole('columnheader')
    .getByRole('button')
    .evaluateAll(all => all.map(each => each.title));
  const shown = await page
    .getByRole('row')
    .filter({ has: page.locator('[data-row]') })
    .evaluateAll(rows =>
      rows
        .sort((a, b) => a.ariaRowIndex - b.ariaRowIndex)
        .map(row => [...row.querySelectorAll('[role=gridcell]')].map(each => each.innerText.replace(/\s/g, ''))),
    );
  expect(shown).toHaveLength(27);
  const copy = await page.evaluate(() => ({ ...localStorage }));

  await page.goto('/login.html');
  await page.evaluate(all => {
    localStorage.clear();
    for (const [key, value] of Object.entries(all)) localStorage.setItem(key, value);
  }, copy);
  const { exported, printed } = await todaysSheets(page);
  const spelled = { '—': '', '✓': 'Complete', '✗': 'Incomplete', M: 'NS' };
  const asFile = text => spelled[text] ?? text.replace(/L$/, '');
  shown.forEach((row, at) => {
    const line = exported[at];
    expect(row.map(asFile), line.Student).toEqual(titles.map(name => line[name]));
  });
  const onPaper = shown.map((_, at) =>
    Object.assign(
      {},
      ...printed.map(({ heads, rows }) => Object.fromEntries(heads.map((name, i) => [name, rows[at][i]]))),
    ),
  );
  // Work waiting to be graded has the tray on screen, where paper has the dash.
  shown.forEach((row, at) => expect(row.map(text => text || '—')).toEqual(titles.map(name => onPaper[at][name])));
});

test('a class that shows both grades stacks the level over its % (E3)', async ({ page }) => {
  const score = await cell(page, CECE, LEVEL);
  await expect(score).toHaveText('3.0');
  await withSaved(page, () => {
    const course = { id: 'sci8', name: 'Science 8', gradeLevel: '8', gradingSystem: 'both', levelOrder: 'asc' };
    localStorage.setItem('gb-courses', JSON.stringify({ sci8: course }));
  });
  await expect(score).toHaveText('3.075%');
  const [level, percent, around] = await Promise.all(
    [score.getByText('3.0', { exact: true }), score.getByText('75%', { exact: true }), score].map(each =>
      each.boundingBox(),
    ),
  );
  expect(level.y + level.height).toBeLessThanOrEqual(percent.y + 1);
  expect(percent.y + percent.height).toBeLessThanOrEqual(around.y + around.height);
  expect(around.width).toBe(48);
  // Points stay as they were marked.
  await expect(await cell(page, CECE, POINTS)).toHaveText('8');
});

test('M and EXC replace the score, and L and S follow it (E4)', async ({ page }) => {
  await withSaved(page, () => {
    const work = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
    const ids = JSON.parse(localStorage.getItem('gb-students-sci8')).map(({ id }) => id);
    const pairs = { collaboration: 'pair', pairs: [ids.slice(0, 2)], gradedSeparately: [ids[0]] };
    Object.assign(
      work.find(each => each.title === 'Mid-Year Lab Skills Check'),
      pairs,
    );
    localStorage.setItem('gb-assessments-sci8', JSON.stringify(work));
  });
  const [separate, together] = [await cell(page, CECE, LEVEL), await cell(page, NOOR, LEVEL)];
  await expect(separate).toHaveText('3.0S');
  await expect(separate.getByTitle('Graded Separately')).toBeVisible();
  await expect(together).toHaveText('4.0');
  const { scores } = await saved(page, CECE, LEVEL);
  await pick(page, separate, 'Mark Late');
  await expect(separate).toHaveText('3.0SL');
  await expect(separate.getByTitle('Late')).toBeVisible();
  for (const [name, mark, status] of [
    ['Mark Missing', 'M', 'NS'],
    ['Excuse', 'EXC', 'EXC'],
  ]) {
    await pick(page, separate, name);
    await expect(separate).toHaveText(mark);
    // The score is kept under it.
    await expect.poll(() => saved(page, CECE, LEVEL)).toMatchObject({ scores, status });
  }
  await page.reload();
  await expect(separate).toHaveText('EXC');
  await expect(together).toHaveText('4.0');
});

/** A reading benchmark in the class, with these words a minute for its first students. */
const withReadings = async (page, readings) => {
  await page.evaluate(words => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const work = read('gb-assessments-sci8').filter(({ id }) => id !== 'orf');
    const check = {
      ...work[0],
      id: 'orf',
      title: 'Reading Check',
      scoreMode: 'dibels',
      maxPoints: null,
      rubricId: null,
    };
    localStorage.setItem('gb-assessments-sci8', JSON.stringify([...work, check]));
    const ids = read('gb-students-sci8').map(({ id }) => id);
    const taken = words.map((orfWrc, at) => [`${ids[at]}:orf`, { boy: { orfWrc } }]);
    localStorage.setItem('gb-dibels-sci8', JSON.stringify(Object.fromEntries(taken)));
  }, readings);
  await openScores(page);
};

test('Complete, Incomplete and a benchmark’s reading level show in the cell (E5)', async ({ page }) => {
  await withReadings(page, [30, 200, 115]);
  const [complete, incomplete] = [
    await cell(page, CECE, 'Lab Safety Contract'),
    await cell(page, 'Raj Venkatesh', 'Lab Safety Contract'),
  ];
  await expect(complete).toHaveText('✓');
  await expect(complete).toHaveAccessibleName(/: Complete$/);
  await expect(incomplete).toHaveText('✗');
  await expect(incomplete).toHaveAccessibleName(/: Incomplete$/);
  const lowest = await cell(page, CECE, 'Reading Check');
  const next = lowest.locator('xpath=following-sibling::*[@data-row][1]');
  const strategic = (await column(page, 'Reading Check')).filter({ hasText: 'Strategic' });
  await expect(lowest).toHaveText('Intensive');
  for (const word of [lowest, strategic])
    expect(await word.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  const { x, width } = await lowest.boundingBox();
  expect((await next.boundingBox()).x).toBeGreaterThanOrEqual(x + width);
  await expect(await cell(page, NOOR, 'Reading Check')).toHaveText('Above');
  await expect(await cell(page, 'Hannah Berg', 'Reading Check')).toHaveAccessibleName(/: no score$/);
});

/** How wide the benchmark's column is drawn, in whole pixels. */
const drawnWidth = async cells => {
  await expect(cells).toHaveCount(27);
  return cells.first().evaluate(each => Math.round(each.getBoundingClientRect().width));
};

test('a benchmark’s column is as wide as today’s, whichever levels are in it (E5)', async ({ page }) => {
  test.slow();
  const [mine, today] = [{}, {}];
  for (const [longest, readings] of Object.entries({
    Intensive: [30, 200],
    Strategic: [115],
    Above: [200],
    None: [],
  })) {
    await withReadings(page, readings);
    mine[longest] = await drawnWidth(await column(page, 'Reading Check'));
    const copy = await page.evaluate(() => ({ ...localStorage }));
    await page.goto('/login.html');
    await page.evaluate(all => Object.assign(localStorage, all), copy);
    await page.goto('/gradebook?course=sci8');
    today[longest] = await drawnWidth(page.locator('td.gb-scores-cell[aria-label*="Reading Check"]'));
    await openScores(page);
  }
  // One wide width, the longer word's: the column does not move by a pixel when its lowest level changes.
  const wide = Math.max(today.Intensive, today.Strategic);
  expect(mine).toEqual({ ...today, Intensive: wide, Strategic: wide });
});

test.describe('with the page’s own fonts late', () => {
  // The kept copy would answer for the fonts before they could be held back.
  test.use({ serviceWorkers: 'block' });
  test('the columns and names are as wide as with them on time (E5, C6)', async ({ page }) => {
    const widths = async () => [
      await drawnWidth(await column(page, 'Reading Check')),
      await page.getByRole('separator', { name: 'Names Column Width' }).getAttribute('aria-valuenow'),
    ];
    await withReadings(page, [30]);
    await widths();
    await page.evaluate(() => document.fonts.ready);
    const onTime = await widths();
    let arrive;
    const late = new Promise(resolve => (arrive = resolve));
    await page.route(/\.woff2/, route => late.then(() => route.continue()));
    // WebKit's page has not loaded until its fonts have.
    await page.reload({ waitUntil: 'commit' });
    await widths();
    arrive();
    await expect.poll(widths).toEqual(onTime);
  });
});

test('a benchmark’s column is only wide while a student with a long level is shown (E5)', async ({ page }) => {
  await withReadings(page, [30, 200]);
  const cells = await column(page, 'Reading Check');
  expect(await drawnWidth(cells)).toBeGreaterThan(48);
  await page.getByLabel('Search students').fill('Noor');
  await expect(cells).toHaveCount(1);
  await expect.poll(async () => (await cells.boundingBox()).width).toBe(48);
});

test('a score out of range is outlined with a warning mark, and extra credit is not (E6)', async ({ page }) => {
  await withSaved(page, () => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const [first, second] = read('gb-students-sci8').map(({ id }) => id);
    const { id } = read('gb-assessments-sci8').find(each => each.title === 'Data Reading Quiz');
    const scores = read('gb-scores-sci8');
    scores[first].find(each => each.assessmentId === id).score = 25;
    scores[second].find(each => each.assessmentId === id).score = 20;
    localStorage.setItem('gb-scores-sci8', JSON.stringify(scores));
  });
  const [over, extra] = [await cell(page, CECE, POINTS), await cell(page, NOOR, POINTS)];
  await expect(over).toHaveText('25');
  await expect(over).toHaveCSS('outline-style', 'solid');
  expect(await drawn(over, '::after', 'content')).toContain('⚠');
  await expect(extra).toHaveText('20');
  await expect(extra).toHaveCSS('outline-style', 'none');
  expect(await drawn(extra, '::after', 'content')).toBe('none');
});

test('a draft grade is dashed with no fill until it is returned (E7)', async ({ page }) => {
  const NO_FILL = 'rgba(0, 0, 0, 0)';
  const score = await cell(page, CECE, LEVEL);
  await expect(score).not.toHaveCSS('background-color', NO_FILL);
  expect(await drawn(score, '::before', 'content')).toBe('none');
  await chooseCell(score);
  await page.keyboard.press('4');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  // Across the page, as a hand does: WebKit tells no one of a jump straight out of a cell just drawn again.
  await page.mouse.move(5, 5, { steps: 10 });
  await expect(score).toHaveText('4.0');
  await expect(score).toHaveCSS('background-color', NO_FILL);
  expect(await drawn(score, '::before', 'border-top-style')).toBe('dashed');
  // The level's colour is still there, in the line.
  expect(await drawn(score, '::before', 'border-top-color')).toBe(await drawn(score, null, 'color'));
  await expect(score).toHaveAccessibleName(/4\.0, Extending, Draft, not returned yet$/);

  await title(page, LEVEL).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Return 1 Graded' }).click();
  await page.mouse.move(5, 5);
  await expect(score).not.toHaveCSS('background-color', NO_FILL);
  expect(await drawn(score, '::before', 'content')).toBe('none');
});

test('marks say what waits in a cell, and a hover line says more (E8)', async ({ page }) => {
  const waits = async (who, work, { shows, icons, name, line }) => {
    const score = await cell(page, who, work);
    await expect(score).toHaveText(shows);
    await expect(score.locator('svg')).toHaveCount(icons);
    await expect(score).toHaveAccessibleName(name);
    await expect(score).toHaveAttribute('title', line);
    return score;
  };
  const LAB = 'Cell Microscope Lab';
  // The tray stands in for the dash, and the camera is beside it.
  const sent = await waits('Sofia Petrov', 'Light Refraction Lab', {
    shows: '',
    icons: 2,
    name: /no score, sent, not graded, has photos$/,
    line: /^Sent \w+ \d+.* · 2 photos\. Click to open in the grader\.$/,
  });
  const key = name => page.getByText(name, { exact: true }).last().locator('svg');
  const picture = async icon => (await icon.innerHTML()).replace(/\s/g, '');
  expect(await picture(sent.locator('svg').first())).toBe(await picture(key('To Grade')));
  expect(await picture(sent.locator('svg').last())).toBe(await picture(key('Has photos')));
  await waits(CECE, LAB, {
    shows: '3.0',
    icons: 1,
    name: /, has photos$/,
    line: /^Sent .* 1 photo\. Click to open in the grader\.$/,
  });
  await waits('Jas Gill', LAB, {
    shows: '3.0',
    icons: 2,
    name: /, has photos, returned for revision$/,
    line: /^Sent .* 1 photo\. Click to open in the grader\.$/,
  });
  const asked = await waits('Jordan Kim', LAB, {
    shows: '3.3',
    icons: 1,
    name: /, has photos, question waiting$/,
    line: /^Asked you a question \w+ \d+.*\. Sent .* 1 photo\. Click to open in the grader\.$/,
  });
  await expect(asked.locator('span:empty')).toBeVisible();
  await waits('Ethan Dubois', LAB, {
    shows: '2.0',
    icons: 0,
    name: /Developing$/,
    line: 'Handed in on paper. Click to open in the grader.',
  });
});

test('Class Average is under every column, on two lines when it is long (E9)', async ({ page }) => {
  const averages = page.getByRole('row').filter({ hasText: 'Class Average' }).getByRole('gridcell');
  await expect(averages).toHaveCount(await page.getByRole('columnheader').count());
  const averageOf = async work => averages.nth(Number(await title(page, work).getAttribute('data-title')));
  /** Worked out from the cells: Missing counts as 0, and Excused and blank cells are left out. */
  const mean = async work => {
    const texts = (await (await column(page, work)).allInnerTexts()).map(text => text.replace(/\s|L/g, ''));
    const points = texts.filter(text => text !== 'EXC' && text !== '—').map(text => (text === 'M' ? 0 : Number(text)));
    return Math.round((points.reduce((sum, each) => sum + each, 0) / points.length) * 10) / 10;
  };
  await expect(await averageOf('Cell Structure Quiz')).toHaveText(`${await mean('Cell Structure Quiz')}/10`);
  const exam = await averageOf(EXAM);
  const before = await mean(EXAM);
  await expect(exam).toHaveText(`${before}/80`);
  const [top, total, around] = await Promise.all(
    [exam.getByText(String(before), { exact: true }), exam.getByText('/80', { exact: true }), exam].map(each =>
      each.boundingBox(),
    ),
  );
  expect(top.y + top.height).toBeLessThanOrEqual(total.y + 1);
  for (const line of [top, total]) {
    expect(line.x).toBeGreaterThanOrEqual(around.x);
    expect(line.x + line.width).toBeLessThanOrEqual(around.x + around.width);
  }

  await chooseCell(await cell(page, CECE, EXAM));
  await page.keyboard.type('10');
  await page.keyboard.press('Tab');
  await expect(await cell(page, CECE, EXAM)).toHaveText('10');
  const after = await mean(EXAM);
  expect(after).toBeLessThan(before);
  await expect(exam).toHaveText(`${after}/80`);
});

test('Return, Tab, Shift+Tab and a click away save, and Escape does not (E13)', async ({ page }) => {
  const at = Number(await title(page, POINTS).getAttribute('data-title'));
  const chosen = page.getByRole('gridcell', { selected: true });
  const isOn = async (row, across) => {
    await expect(chosen).toHaveAttribute('data-row', String(row));
    await expect(chosen).toHaveAttribute('data-column', String(at + across));
  };
  const WHO = [CECE, NOOR, 'Hannah Berg', 'Sam Blackwood', 'Liam Chen'];
  const scores = () => Promise.all(WHO.map(async who => (await savedScores(page, who, POINTS))[0]));
  expect(await scores()).toEqual([8, 10, 8, 7, 8]);

  await chooseCell(await cell(page, CECE, POINTS));
  await page.keyboard.press('5');
  await page.keyboard.press('Enter');
  await isOn(1, 0);
  await expect(box(page)).toHaveValue('10');
  await box(page).fill('6');
  await page.keyboard.press('Tab');
  await isOn(1, 1);
  await chooseCell(await cell(page, WHO[2], POINTS));
  await page.keyboard.press('3');
  await page.keyboard.press('Shift+Tab');
  await isOn(2, -1);
  await expect.poll(scores).toEqual([5, 6, 3, 7, 8]);

  await chooseCell(await cell(page, WHO[3], POINTS));
  await page.keyboard.press('1');
  await page.keyboard.press('Escape');
  await isOn(3, 0);
  await expect(box(page)).toHaveCount(0);
  await expect(chosen).toHaveText('7');
  await page.keyboard.press('2');
  await chooseCell(await cell(page, WHO[4], POINTS));
  await isOn(4, 0);
  await page.keyboard.press('4');
  await page.getByLabel('Search students').click();
  await expect(box(page)).toHaveCount(0);
  await expect.poll(scores).toEqual([5, 6, 3, 2, 4]);
  await page.reload();
  for (const [row, score] of ['5', '6', '3', '2', '4'].entries())
    await expect(await cell(page, WHO[row], POINTS)).toHaveText(score);
});

test('a double-click on a title types down its column, past Missing, to the last student (E15)', async ({ page }) => {
  const chosen = page.getByRole('gridcell', { selected: true });
  const onRow = row => expect(chosen).toHaveAttribute('data-row', String(row));
  const scoreOf = async who => (await savedScores(page, who, POINTS))[0];
  const typeDown = async work => {
    const { x, y, height } = await title(page, work).boundingBox();
    await page.mouse.dblclick(x + 12, y + height - 12);
  };
  await pick(page, await cell(page, NOOR, POINTS), 'Mark Missing');
  await typeDown(POINTS);
  await onRow(0);
  await expect(box(page)).toHaveValue('8');
  await page.keyboard.type('5');
  await page.keyboard.press('Enter');
  // A number typed for a Missing student is refused there, never given to the next one.
  await onRow(1);
  const missing = grid(page).getByText('Marked Missing. Take it off in the cell menu to score this work.');
  await expect(missing).toBeVisible();
  await page.keyboard.type('6');
  await expect(box(page)).toHaveCount(0);
  await page.keyboard.press('Enter');
  await onRow(2);
  await expect(box(page)).toHaveValue('8');
  await page.keyboard.type('6');
  await page.keyboard.press('Tab');
  await onRow(3);
  await expect(box(page)).toHaveValue('7');
  // Shift+Tab goes back up, past Missing too, and Tab down again.
  for (const row of [2, 1, 0]) {
    await page.keyboard.press('Shift+Tab');
    await onRow(row);
  }
  await expect(box(page)).toHaveValue('5');
  for (const row of [1, 2, 3]) {
    await page.keyboard.press('Tab');
    await onRow(row);
  }
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect.poll(async () => [await scoreOf(CECE), await scoreOf('Hannah Berg')]).toEqual([5, 6]);

  // Escape ends it: Tab goes across again.
  await page.keyboard.press('Escape');
  await page.keyboard.press('2');
  await page.keyboard.press('Tab');
  await onRow(3);
  await page.keyboard.press('Escape');

  await typeDown(POINTS);
  for (let row = 0; row < 27; row++) {
    await onRow(row);
    await page.keyboard.press('Enter');
  }
  await onRow(26);
  await expect(box(page)).toHaveCount(0);

  await typeDown('Light Refraction Lab');
  await onRow(0);
  await expect(page.getByRole('grid').getByText('Scored on the rubric. Press Return to open it.')).toBeVisible();
});

test('a typed level goes to every competency, even the one the box held, and Return alone writes nothing (E14)', async ({
  page,
}) => {
  const WORK = 'Immune System Quick Check';
  await withSaved(page, () => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const { id } = read('gb-assessments-sci8').find(each => each.title === 'Immune System Quick Check');
    const scores = read('gb-scores-sci8');
    const marks = scores[read('gb-students-sci8')[0].id].filter(each => each.assessmentId === id);
    marks.forEach((mark, at) => Object.assign(mark, at ? { score: 2, mod: 0 } : { score: 3, mod: 1 }));
    localStorage.setItem('gb-scores-sci8', JSON.stringify(scores));
  });
  const score = await cell(page, CECE, WORK);
  const [before, next] = [await saved(page, CECE, WORK), await saved(page, NOOR, WORK)];
  expect(before.scores.length).toBeGreaterThan(1);
  expect(before.scores.slice(0, 2)).toEqual([3, 2]);
  const text = await score.innerText();

  await pick(page, score, 'Edit Score');
  await expect(box(page)).toHaveValue('3');
  await page.keyboard.press('Enter');
  await expect(box(page)).toHaveValue('4');
  await page.getByLabel('Search students').click();
  await expect(score).toHaveText(text);
  // A later save on the same class would carry any stray write with it.
  await chooseCell(await cell(page, CECE, POINTS));
  await page.keyboard.press('5');
  await page.keyboard.press('Tab');
  await expect.poll(() => savedScores(page, CECE, POINTS)).toEqual([5]);
  expect(await saved(page, CECE, WORK)).toEqual(before);

  // A 3 typed over the 3 that is selected, then, once Undo has put the two levels back, a 3 that opens the box.
  const every = value => before.scores.map(() => value);
  const undo = async () => {
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => saved(page, CECE, WORK)).toEqual(before);
  };
  await pick(page, score, 'Edit Score');
  await expect(box(page)).toHaveValue('3');
  await page.keyboard.press('3');
  await page.keyboard.press('Enter');
  await expect(score).toHaveText('3.0');
  await expect.poll(() => saved(page, CECE, WORK)).toEqual({ scores: every(3), signs: every(0), status: null });
  await undo();
  await chooseCell(score);
  await page.keyboard.press('3');
  await page.keyboard.press('Enter');
  await expect.poll(() => saved(page, CECE, WORK)).toEqual({ scores: every(3), signs: every(0), status: null });
  await undo();

  await chooseCell(score);
  await page.keyboard.press('1');
  await page.keyboard.press('Enter');
  await expect(score).toHaveText('1.0');
  await expect.poll(() => saved(page, CECE, WORK)).toEqual({ scores: every(1), signs: every(0), status: null });
  expect(await saved(page, NOOR, WORK)).toEqual(next);
});
