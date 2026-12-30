// The rules every score in the rebuilt Gradebook keeps (features/gradebook/), its undo, and what is beside a name, in
// Demo Mode. Each test names the lines of docs/plans/gradebook-parity.md it holds.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { chooseCell, grader } from './new-grader.js';

const grid = page => page.getByRole('grid');
const nameOf = (page, who) => page.getByRole('rowheader').getByRole('link', { name: who });
const rowOf = (page, who) => page.getByRole('row').filter({ has: nameOf(page, who) });
const title = (page, work) => page.getByRole('button', { name: new RegExp(`^${work}`) });
const item = (page, words) => page.getByRole('menuitem', { name: words });
const message = page => page.getByRole('alert');
const undo = page => page.keyboard.press('ControlOrMeta+z');
/** A student's score on a piece of work, in Scores. */
const scoreOf = async (page, who, work) =>
  rowOf(page, who).locator(`[data-column="${await title(page, work).getAttribute('data-title')}"]`);
/** Types a score, saves it, and puts the keyboard back on the grid. */
async function type(page, cell, text) {
  await chooseCell(cell);
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
}
async function pick(page, cell, line) {
  await cell.click({ button: 'right' });
  await item(page, line).click();
}
async function pickOnTitle(page, work, line) {
  await title(page, work).focus();
  await page.keyboard.press('Enter');
  await item(page, line).click();
}
/** A student's score on the first column of a piece of work, in Competencies, brought on screen. */
async function competencyScoreOf(page, who, work) {
  const heading = page.getByRole('columnheader').filter({ has: page.getByRole('link', { name: work }) });
  const column = heading.locator('button[data-column]').first();
  await column.focus();
  return rowOf(page, who).locator(`[data-column="${await column.getAttribute('data-column')}"]`);
}
/** What Demo Mode keeps on the device under a name. */
const kept = async (page, name) => JSON.parse(await page.evaluate(key => localStorage.getItem(key), `gb-${name}`));
const keep = (page, name, value) =>
  page.evaluate(([key, text]) => localStorage.setItem(key, text), [`gb-${name}`, JSON.stringify(value)]);
const SCIENCE = { id: 'sci8', name: 'Science 8', gradingSystem: 'proficiency', calcMethod: 'average' };
const entryOf = async (page, sid, aid) => (await kept(page, 'scores-sci8'))[sid]?.find(e => e.assessmentId === aid);

async function open(page) {
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
}
test.beforeEach(async ({ page }) => {
  // Wide enough to draw every column.
  await page.setViewportSize({ width: 3200, height: 1500 });
  await page.goto(NEW_APP + '/login.html?demo=1');
  await expect(page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem')).toHaveCount(27);
});

test('the grade beside a name follows the grading style (D1)', async ({ page }) => {
  const shown = {};
  for (const gradingSystem of ['proficiency', 'letter', 'both']) {
    await keep(page, 'courses', { sci8: { ...SCIENCE, gradingSystem } });
    await open(page);
    const [, ...lines] = (await rowOf(page, 'Cece Adeyemi').getByRole('rowheader').innerText()).split(/\n+/);
    shown[gradingSystem] = lines;
  }
  const [level, word] = shown.proficiency;
  expect(level).toMatch(/^[1-4]\.\d$/);
  expect(word).toMatch(/^(Emerging|Developing|Proficient|Extending)$/);
  expect(shown.letter).toEqual([expect.stringMatching(/^[A-F][+-]? \d+(\.\d)?%$/)]);
  expect(shown.both).toEqual([level, ...shown.letter]);
});

test('a name is never cut for the grade, which shortens first (D2)', async ({ page }) => {
  await open(page);
  const edge = page.getByRole('separator', { name: 'Names Column Width' });
  const isCut = part => part.evaluate(el => el.scrollWidth > el.clientWidth);
  for (const view of ['Scores', 'Competencies']) {
    await page.getByRole('tab', { name: view }).click();
    const head = rowOf(page, 'Cece Adeyemi').getByRole('rowheader');
    const word = head.getByText(/^(Emerging|Developing|Proficient|Extending)$/);
    expect(await isCut(word)).toBe(false);
    const { x, y } = await edge.boundingBox();
    await page.mouse.move(x + 3, y + 300);
    await page.mouse.down();
    await page.mouse.move(100, y + 300, { steps: 3 });
    await page.mouse.up();
    await expect(edge).toHaveAttribute('aria-valuenow', '140');
    expect(await isCut(head.getByRole('link'))).toBe(false);
    expect(await isCut(word)).toBe(true);
    await expect(word).toHaveAttribute('title', await word.innerText());
    await edge.dblclick({ position: { x: 3, y: 300 } });
  }
});

test('designations are small tags that say in full what they are (D3)', async ({ page }) => {
  const students = await kept(page, 'students-sci8');
  students.find(({ id }) => id === 'st1').designations = ['G', 'ELL'];
  students.find(({ id }) => id === 'st2').designations = ['C'];
  await keep(page, 'students-sci8', students);
  await open(page);
  const tag = (who, code) => rowOf(page, who).getByRole('rowheader').getByText(code, { exact: true });
  await expect(tag('Cece Adeyemi', 'G')).toHaveAttribute('title', 'G — Autism Spectrum Disorder · IEP');
  await expect(tag('Cece Adeyemi', 'ELL')).toHaveAttribute('title', 'ELL — English Language Learner');
  await expect(tag('Noor Al-Rashid', 'C')).toHaveAttribute('title', /^C — .+ · IEP · Modified$/);
  await expect(page.getByRole('rowheader').getByTitle(/ — /)).toHaveCount(3);
});

test('a student writing a quiz on a later day is not marked Missing by a fill (D13)', async ({ page }) => {
  // Demo Mode has Ethan writing this one tomorrow.
  const [who, work] = ['Ethan Dubois', 'Plant Growth Quick Check'];
  await open(page);
  const later = await scoreOf(page, who, work);
  const missing = page.getByRole('gridcell').getByText('M', { exact: true });
  await expect(later).toHaveText('—');
  await nameOf(page, who).click();
  await item(page, 'Mark Missing').hover();
  await item(page, /^All Blank Cells/).click();
  await expect(message(page)).toContainText(`marked Missing for ${who}`);
  await expect(later).toHaveText('—');
  await undo(page);

  const before = await missing.count();
  await page.getByLabel('Search students').fill('ethan');
  await pickOnTitle(page, work, 'Mark Blank Cells Missing');
  await expect(later).toHaveText('—');
  await page.getByLabel('Search students').fill('');
  await expect(missing).toHaveCount(before);
  // The day taken off, the same fill marks him.
  const pieces = await kept(page, 'assessments-sci8');
  delete pieces.find(piece => piece.title === work).quizLater;
  await keep(page, 'assessments-sci8', pieces);
  await open(page);
  await pickOnTitle(page, work, 'Mark Blank Cells Missing');
  await expect(await scoreOf(page, who, work)).toHaveText('M');
});

test('a typo leaves the saved score, and only an empty box clears it (I1)', async ({ page }) => {
  await open(page);
  const who = 'Cece Adeyemi';
  for (const [work, score, typo] of [
    ['Cell Structure Quiz', '7', '8-5'],
    ['Forces & Motion Quick Check', '3', '3.5'],
    ['Forces & Motion Quick Check', '2', '2-'],
  ]) {
    const cell = await scoreOf(page, who, work);
    await type(page, cell, score);
    const shown = await cell.innerText();
    await pick(page, cell, 'Edit Score');
    await page.keyboard.type(typo);
    await page.keyboard.press('Enter');
    await expect(cell).toHaveText(shown);
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(cell).toHaveText(shown);
    await pick(page, cell, 'Edit Score');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Enter');
    await expect(cell).toHaveText('—');
    await page.keyboard.press('Escape');
  }
});

test('Missing or Excused work takes no score, in either view (I4)', async ({ page }) => {
  await open(page);
  const who = 'Cece Adeyemi';
  const works = [
    ['Cell Structure Quiz', 'Mark Missing', 'M', ['0', '5']],
    ['Lab Safety Contract', 'Excuse', 'EXC', ['c', 'x', '1', '0']],
    ['Forces & Motion Quick Check', 'Mark Missing', 'M', ['1', '4', '+', '-', '0', 'Delete']],
  ];
  const before = {};
  for (const [work, line, mark] of works) {
    const cell = await scoreOf(page, who, work);
    before[work] = await cell.innerText();
    await pick(page, cell, line);
    await chooseCell(cell);
    await page.keyboard.press('4');
    await expect(page.getByRole('grid').getByText(/^(Marked Missing|Excused)\. Take it off/)).toBeVisible();
    await pick(page, cell, 'Edit Score');
    // Complete or Incomplete work has no box in Scores, so Edit Score is the Grader's, whatever is on it.
    if (work === 'Lab Safety Contract') {
      await expect(grader(page)).toBeVisible();
      await page.keyboard.press('Escape');
    }
    await expect(grader(page)).toHaveCount(0);
    await expect(cell.getByRole('spinbutton')).toHaveCount(0);
    await expect(cell).toHaveText(mark);
  }
  await page.getByRole('tab', { name: 'Competencies' }).click();
  for (const [work, , mark, keys] of works) {
    const cell = await competencyScoreOf(page, who, work);
    for (const key of keys) {
      await chooseCell(cell);
      await page.keyboard.press(key);
      await expect(cell).toHaveText(mark);
      await expect(cell).toHaveAttribute('aria-selected', 'true');
      await expect(cell.getByRole('spinbutton')).toHaveCount(0);
    }
  }
  // Under the status the score is as it was.
  await page.getByRole('tab', { name: 'Scores' }).click();
  for (const [work, line] of works) {
    const cell = await scoreOf(page, who, work);
    await pick(page, cell, line === 'Excuse' ? 'Undo Excuse' : 'Undo Missing');
    await expect(cell).toHaveText(before[work], { useInnerText: true });
  }
});

test('a student’s own total is used where a question was dropped for them (I5)', async ({ page }) => {
  const [who, work] = ['Cece Adeyemi', 'Mid-Year Comprehensive Exam'];
  // A letter class: its percent shows one piece's change.
  await keep(page, 'courses', { sci8: { ...SCIENCE, gradingSystem: 'letter' } });
  await open(page);
  await type(page, await scoreOf(page, who, work), '40');
  const grade = () => rowOf(page, who).getByRole('rowheader').innerText();
  const usual = await grade();
  const scores = await kept(page, 'scores-sci8');
  scores.st1.filter(entry => entry.assessmentId === 'sci8t5').forEach(entry => (entry.outOf = 50));
  await keep(page, 'scores-sci8', scores);
  await open(page);
  expect(await grade()).not.toBe(usual);
  const cell = await scoreOf(page, who, work);
  await type(page, cell, '101');
  await expect(
    page.getByRole('grid').getByText(/101 was not saved\. This is out of 50, and extra credit stops at 100\./),
  ).toBeVisible();
  await expect(cell).toHaveText('40');
  await page.getByRole('tab', { name: 'Competencies' }).click();
  await expect(await competencyScoreOf(page, who, work)).toHaveText('40/5080.0%');
});

test('work with no date is scored on the class’s own today (I7)', async ({ page }) => {
  // The 22nd for the teacher, and the 23rd already where the class is.
  await page.clock.setFixedTime(new Date('2026-12-22T20:00:00-07:00'));
  await keep(page, 'courses', { sci8: { ...SCIENCE, timezone: 'Pacific/Auckland' } });
  const pieces = await kept(page, 'assessments-sci8');
  for (const id of ['sci8q1', 'sci8a17'])
    Object.assign(
      pieces.find(piece => piece.id === id),
      { date: '' },
    );
  await keep(page, 'assessments-sci8', pieces);
  const scored = await kept(page, 'scores-sci8');
  scored.st1 = scored.st1.filter(entry => entry.assessmentId !== 'sci8q1');
  await keep(page, 'scores-sci8', scored);
  await open(page);
  for (const [work, id, scores] of [
    ['Cell Structure Quiz', 'sci8q1', ['6', '7']],
    ['Forces & Motion Quick Check', 'sci8a17', ['1', '2']],
  ]) {
    const cell = await scoreOf(page, 'Cece Adeyemi', work);
    for (const score of scores) await type(page, cell, score);
    await expect(cell).toHaveText(new RegExp('^' + scores[1]));
    expect((await entryOf(page, 'st1', id)).date).toBe('2026-12-23');
  }
});

test('a save that fails shows only on the sync dot (I8)', async ({ page }) => {
  await open(page);
  const cell = await scoreOf(page, 'Cece Adeyemi', 'Cell Structure Quiz');
  await type(page, cell, '7');
  const dot = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: /saved|storage/ });
  await expect(dot).toHaveAccessibleName('All changes saved');
  await page.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('gb-scores-')) throw new DOMException('full', 'QuotaExceededError');
      save.call(this, key, value);
    };
  });
  await type(page, cell, '5');
  await expect(dot).toHaveAccessibleName(/storage is full/);
  await expect(cell).toHaveText('5');
  await expect(message(page)).toHaveCount(0);
  await expect(page.getByText(/not saved/i)).toHaveCount(0);
});

test('a returned grade changed since is a draft again (I9)', async ({ page }) => {
  await open(page);
  const toReturn = page.getByRole('button', { name: /^To Return/ });
  const cell = await scoreOf(page, 'Cece Adeyemi', 'Cell Structure Quiz');
  const score = await cell.innerText();
  await expect(toReturn).toContainText('2');
  await expect(cell).not.toHaveAccessibleName(/Draft/);
  await type(page, cell, score === '6' ? '7' : '6');
  await expect(cell).toHaveAccessibleName(/Draft, not returned yet/);
  await expect(toReturn).toContainText('3');
  await type(page, cell, score);
  await expect(cell).not.toHaveAccessibleName(/Draft/);
  await expect(toReturn).toContainText('2');
});

for (const [who, partner, work, count] of [
  ['Aiden', 'Olivia', 'Light Refraction Lab', 2],
  ['Noor', 'Mateo', 'The Conscription Crisis', 8],
])
  test(`${count} graded together are returned together, with one of them on screen (I9)`, async ({ page }) => {
    await open(page);
    await page.getByRole('tab', { name: 'Competencies' }).click();
    const cell = await competencyScoreOf(page, who, work);
    const isThree = (await cell.innerText()).startsWith('3');
    await chooseCell(cell);
    await page.keyboard.press(isThree ? '2' : '3');
    await page.getByRole('tab', { name: 'Scores' }).click();
    const other = await scoreOf(page, partner, work);
    await expect(other).toHaveAccessibleName(/Draft/);
    await page.getByLabel('Search students').fill(who);
    await expect(other).toHaveCount(0);
    await pickOnTitle(page, work, `Return ${count} Graded`);
    await page.getByLabel('Search students').fill('');
    await expect(other).toHaveAccessibleName(new RegExp(work));
    await expect(other).not.toHaveAccessibleName(/Draft/);
  });

test('⌘Z goes back 50 edits and no further: scores, clears and bulk marks (part of J1)', async ({ page }) => {
  test.slow();
  await open(page);
  const [first, second] = [
    await scoreOf(page, 'Cece Adeyemi', 'Cell Structure Quiz'),
    await scoreOf(page, 'Noor Al-Rashid', 'Cell Structure Quiz'),
  ];
  const was = await second.innerText();
  await type(page, first, '1');
  for (let i = 0; i < 48; i++) await type(page, second, String((i % 2) + 1));
  await pick(page, second, 'Clear Score');
  await expect(second).toHaveText('—');
  await pickOnTitle(page, 'Growth Journal', 'Mark Blank Cells Missing');
  const missing = page.getByRole('gridcell').getByText('M', { exact: true });
  const marked = await missing.count();
  await grid(page).focus();
  await undo(page);
  await expect.poll(() => missing.count()).toBeLessThan(marked);
  await undo(page);
  await expect(second).toHaveText('2');
  for (let i = 0; i < 48; i++) await undo(page);
  await expect(second).toHaveText(was, { useInnerText: true });
  await undo(page);
  await expect(first).toHaveText('1');
});

test('⌘Z never takes back another class’s edit (J4)', async ({ page }) => {
  // The same students and work in a second class.
  await keep(page, 'courses', { sci8: SCIENCE, two: { ...SCIENCE, id: 'two', name: 'Science 8 Too' } });
  for (const name of [
    'students',
    'learningmap',
    'categories',
    'rubrics',
    'courseconfig',
    'modules',
    'assessments',
    'scores',
  ])
    await keep(page, `${name}-two`, await kept(page, `${name}-sci8`));
  await open(page);
  const [who, work] = ['Cece Adeyemi', 'Cell Structure Quiz'];
  const goTo = async name => {
    await page.getByLabel('Select course').selectOption(name);
    await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
    await expect(grid(page)).toBeVisible();
    return scoreOf(page, who, work);
  };
  const was = await (await scoreOf(page, who, work)).innerText();
  await type(page, await scoreOf(page, who, work), '1');
  const other = await goTo('Science 8 Too');
  await expect(other).toHaveText(was, { useInnerText: true });
  await undo(page);
  await expect(other).toHaveText(was, { useInnerText: true });
  expect((await entryOf(page, 'st1', 'sci8q1')).score).toBe(1);
  const back = await goTo('Science 8');
  await expect(back).toHaveText('1');
  await undo(page);
  await expect(back).toHaveText(was, { useInnerText: true });
});

test('⌘Z puts back the comments and rubric ticks, and waits while the work is Missing (J5)', async ({ page }) => {
  const [who, quick] = ['Cece Adeyemi', 'Forces & Motion Quick Check'];
  const scores = await kept(page, 'scores-sci8');
  scores.st1.find(entry => entry.assessmentId === 'sci8a17').note = 'Label your diagram';
  await keep(page, 'scores-sci8', scores);
  await open(page);
  const saved = async aid => {
    const ofWork = (await kept(page, 'scores-sci8')).st1.filter(entry => entry.assessmentId === aid);
    const ticks = (await kept(page, 'rubric-checks-sci8'))[`st1:${aid}`] ?? [];
    return { scores: ofWork.map(({ tagId, score, note }) => [tagId, score, note]).sort(), ticks: ticks.sort() };
  };

  const lab = await scoreOf(page, who, 'Cell Microscope Lab');
  const before = await saved('sci8a1');
  expect(before.ticks.length).toBeGreaterThan(0);
  await pick(page, lab, 'Clear Score');
  await expect(lab).toHaveText('—');
  expect((await saved('sci8a1')).ticks).toEqual([]);
  await undo(page);
  await expect(lab).not.toHaveText('—');
  expect(await saved('sci8a1')).toEqual(before);

  const cell = await scoreOf(page, who, quick);
  const commented = await saved('sci8a17');
  await type(page, cell, commented.scores[0][1] === 1 ? '2' : '1');
  expect(await saved('sci8a17')).not.toEqual(commented);
  await undo(page);
  await expect.poll(() => saved('sci8a17')).toEqual(commented);

  await type(page, cell, commented.scores[0][1] === 1 ? '2' : '1');
  const typed = await saved('sci8a17');
  await pick(page, cell, 'Mark Missing');
  await undo(page);
  await expect(cell).toHaveText('M');
  expect(await saved('sci8a17')).toEqual(typed);
  await pick(page, cell, 'Undo Missing');
  await undo(page);
  await expect.poll(() => saved('sci8a17')).toEqual(commented);
});

const QUICK = 'Forces & Motion Quick Check';
/** A student's cells on the Quick Check's two competencies, in Competencies. */
async function quickCheckCells(page) {
  await page.getByRole('tab', { name: 'Competencies' }).click();
  const first = await competencyScoreOf(page, 'Cece Adeyemi', QUICK);
  const at = Number(await first.getAttribute('data-column'));
  return [first, rowOf(page, 'Cece Adeyemi').locator(`[data-column="${at + 1}"]`)];
}
async function press(page, cell, key) {
  await chooseCell(cell);
  await page.keyboard.press(key);
}

test('Undo puts back one competency though another on the work has changed since (J3)', async ({ page }) => {
  await open(page);
  const [one, two] = await quickCheckCells(page);
  await press(page, one, '3');
  await press(page, two, '2');
  await press(page, one, 'Backspace');
  await expect(one).toHaveText('—');
  await press(page, two, '4');
  await message(page).getByRole('button', { name: 'Undo' }).click();
  await expect(one).toHaveText('3');
  await expect(two).toHaveText('4');
});

test('⌘⇧Z and Ctrl+Y put back what Undo took away, until something new is typed (J8)', async ({ page }) => {
  await open(page);
  const cell = await scoreOf(page, 'Cece Adeyemi', 'Cell Structure Quiz');
  const other = await scoreOf(page, 'Noor Al-Rashid', 'Cell Structure Quiz');
  const redo = () => page.keyboard.press('ControlOrMeta+Shift+z');
  await type(page, cell, '1');
  await type(page, cell, '2');
  await pick(page, cell, 'Clear Score');
  await expect(cell).toHaveText('—');
  for (const text of ['2', '1']) {
    await undo(page);
    await expect(cell).toHaveText(text);
  }
  await chooseCell(other);
  await redo();
  await expect(cell).toHaveText('2');
  await expect(cell).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Control+y');
  await expect(cell).toHaveText('—');
  await redo();
  await expect(cell).toHaveText('—');

  await undo(page);
  await expect(cell).toHaveText('2');
  await type(page, other, '7');
  await redo();
  await expect(other).toHaveText('7');
  await expect(cell).toHaveText('2');
});

test('no key changes a score the teacher isn’t looking at, or by one (E13 J1)', async ({ page }) => {
  await open(page);
  const cell = await scoreOf(page, 'Cece Adeyemi', 'Cell Structure Quiz');
  await type(page, cell, '3');
  await chooseCell(cell);
  await page.keyboard.type('4');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(cell).toHaveText('4');

  await page.getByRole('button', { name: 'More', exact: true }).click();
  await item(page, 'Print Grades').click();
  const dialog = page.getByRole('dialog', { name: 'Print Grades' });
  await expect(dialog).toBeVisible();
  await undo(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(cell).toHaveText('4');
  await chooseCell(cell);
  await undo(page);
  await expect(cell).toHaveText('3');
});
