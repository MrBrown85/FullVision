// Mark Up in the new Grader: what the teacher marks on a page, when it is kept, and when the student has it. Demo Mode.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { foot, grader, level, openGradebook, openGrader, step } from './new-grader.js';

const LAB = 'Cell Microscope Lab';
const [WHO, PAGE] = ['Noor Al-Rashid', 'Page 1 of 2'];
const side = page => grader(page).getByRole('region', { name: 'Student Work' });
const tray = page => grader(page).getByRole('toolbar', { name: 'Mark Up' });
const tool = (page, name) => tray(page).getByRole('button', { name, exact: true });
const sheet = page => side(page).getByRole('figure', { name: PAGE });
const drawn = (page, kind) => sheet(page).locator(`[data-mark="${kind}"]`);
const markUp = page => grader(page).getByRole('button', { name: 'Mark Up', exact: true });

/** What is kept on the page, and what the student was last given. */
const kept = page =>
  page.evaluate(() => {
    const { markup } = JSON.parse(localStorage.getItem('gb-student-feedback-sci8') ?? '{}');
    const { file } = document.querySelector('[role=dialog] [data-page]').dataset.page
      ? { file: document.querySelector('[role=dialog] [data-page]').dataset.page }
      : {};
    const types = marks => (marks?.marks ?? []).map(({ type }) => type);
    return [types(markup?.[file]?.marks), types(markup?.[file]?.given)];
  });

/** The colour of each mark kept on the page. */
const colours = page =>
  page.evaluate(() => {
    const { markup } = JSON.parse(localStorage.getItem('gb-student-feedback-sci8'));
    const { page: file } = document.querySelector('[role=dialog] [data-page]').dataset;
    return markup[file].marks.marks.map(({ color }) => color);
  });

/** Turns the students' page and Send Work on: the class holds its grades. */
function holds() {
  const read = key => JSON.parse(localStorage.getItem(key));
  const config = { ...read('gb-courseconfig-sci8'), student_page_enabled: true };
  localStorage.setItem('gb-courseconfig-sci8', JSON.stringify(config));
  const work = read('gb-student-work-sci8');
  const sends = { ...work, course: { ...work.course, send_work: true } };
  localStorage.setItem('gb-student-work-sci8', JSON.stringify(sends));
}

async function open(page) {
  await openDemo(page);
  await openGradebook(page, holds);
  await openGrader(page, WHO, LAB);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(sheet(page).getByRole('img')).toHaveAttribute('data-here');
  // The size settles once the window's has.
  await expect.poll(async () => (await sheet(page).boundingBox()).width).toBeLessThan(1000);
}

async function drag(page, ...places) {
  const box = await sheet(page).boundingBox();
  const at = ([x, y]) => [box.x + box.width * x, box.y + box.height * y];
  await page.mouse.move(...at(places[0]));
  await page.mouse.down();
  for (const place of places.slice(1)) await page.mouse.move(...at(place), { steps: 4 });
  await page.mouse.up();
}

test('marks land under the pointer and are kept as made; Undo, the Eraser and a turned page work on them (H1 H3–H10 H12 H18)', async ({
  page,
}) => {
  await open(page);
  const [had] = await kept(page);
  const place = await sheet(page).boundingBox();
  await markUp(page).click();
  expect(await sheet(page).boundingBox()).toEqual(place);
  await expect(tool(page, 'Pen')).toBeFocused();

  const lines = await drawn(page, 'pen').count();
  await drag(page, [0.2, 0.2], [0.4, 0.22], [0.5, 0.2]);
  await expect(drawn(page, 'pen')).toHaveCount(lines + 1);
  const box = await drawn(page, 'pen').last().boundingBox();
  expect(Math.abs(box.x + box.width - (place.x + place.width * 0.5))).toBeLessThan(4);
  await expect.poll(async () => (await kept(page))[0]).toEqual([...had, 'pen']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(drawn(page, 'pen')).toHaveCount(lines);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(drawn(page, 'pen')).toHaveCount(lines + 1);

  // The Highlight, in each colour; and with the Hand a drag draws nothing.
  await tool(page, 'Highlight').click();
  for (const [i, colour] of ['Red', 'Green', 'Blue'].entries()) {
    await tool(page, colour).click();
    await drag(page, [0.1, 0.45 + i / 20], [0.3, 0.45 + i / 20]);
  }
  await tool(page, 'Hand').click();
  await drag(page, [0.5, 0.4], [0.6, 0.4]);
  await expect.poll(async () => (await kept(page))[0]).toEqual([...had, 'pen', ...Array(3).fill('highlight')]);
  expect((await colours(page)).slice(-3)).toEqual(['red', 'green', 'blue']);

  // A note with no words, left by Escape, then one kept by Return.
  await tool(page, 'Note').click();
  await drag(page, [0.7, 0.3]);
  const box2 = sheet(page).getByRole('textbox', { name: 'Note' });
  await expect(box2).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(box2).toHaveCount(0);
  await expect(tray(page)).toBeVisible();
  await drag(page, [0.7, 0.3]);
  await page.keyboard.type('Label <b>both</b> axes');
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toContainText('Label <b>both</b> axes');
  await expect(side(page)).toBeFocused();

  // Turned, a tick goes where it is put, and the Eraser takes it.
  await grader(page).getByRole('button', { name: 'Rotate', exact: true }).click();
  await page.waitForTimeout(300);
  await tool(page, 'Tick').click();
  const ticks = await drawn(page, 'tick').count();
  await drag(page, [0.3, 0.6]);
  await expect(drawn(page, 'tick')).toHaveCount(ticks + 1);
  const [turned, put] = [await sheet(page).boundingBox(), await drawn(page, 'tick').last().boundingBox()];
  expect(Math.abs(put.x + put.width / 2 - (turned.x + turned.width * 0.3))).toBeLessThan(12);
  expect(Math.abs(put.y + put.height / 2 - (turned.y + turned.height * 0.6))).toBeLessThan(12);
  await tool(page, 'Eraser').click();
  await drag(page, [0.3, 0.6]);
  await expect(drawn(page, 'tick')).toHaveCount(ticks);

  // Escape puts the tools away, and the marks still show.
  await page.keyboard.press('Escape');
  await expect(tray(page)).toHaveCount(0);
  await expect(drawn(page, 'pen')).toHaveCount(lines + 1);
  await expect(grader(page)).toBeVisible();
});

test('the student has marks at the Return, and not one erased before it; marks on a returned grade can go alone (H15 H16 Q9)', async ({
  page,
}) => {
  await open(page);
  const [had, given] = await kept(page);
  await page.keyboard.press('m');
  await tool(page, 'Cross').click();
  await drag(page, [0.2, 0.4]);
  await tool(page, 'Tick').click();
  await drag(page, [0.4, 0.4]);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(foot(page)).toContainText('Marks saved. Not returned yet.');
  expect(await kept(page)).toEqual([[...had, 'cross'], given]);
  await foot(page).getByRole('button', { name: 'More Ways to Return' }).click();
  await page.getByRole('menuitem', { name: 'Return', exact: true }).click();
  await expect(foot(page)).not.toContainText('Marks saved');
  expect(await kept(page)).toEqual([
    [...had, 'cross'],
    [...had, 'cross'],
  ]);
  // The rubric is there to use with the tools down.
  await level(page, 'Scientific Inquiry', 'Emerging').click();
  await expect(tray(page)).toBeVisible();
  await expect(step(page, 'Next')).toBeEnabled();
});

/** The words of the notes kept on every page, and of those the student has. */
const notes = page =>
  page.evaluate(() => {
    const { markup } = JSON.parse(localStorage.getItem('gb-student-feedback-sci8') ?? '{}');
    const words = marks => (marks?.marks ?? []).filter(({ type }) => type === 'note').map(({ text }) => text);
    const pages = Object.values(markup ?? {});
    return { kept: pages.flatMap(each => words(each.marks)), given: pages.flatMap(each => words(each.given)) };
  });

/** Ways to leave a note half typed. `stays`: the Grader is still open, with no box left on the page. */
const LEAVING = [
  ['Done', page => grader(page).getByRole('button', { name: 'Done' }).click()],
  ['Back', page => page.goBack()],
  ['a press beside the Grader', page => page.mouse.click(4, 450)],
  ['a reload', page => page.reload()],
  ['the next student', page => step(page, 'Next').click(), 'stays'],
  ['Escape', page => page.keyboard.press('Escape'), 'stays'],
  ['another tool', page => tool(page, 'Tick').click(), 'stays'],
  ['the tools put away', page => markUp(page).click(), 'stays'],
  ['Return', page => returnOne(page), 'stays'],
];
async function returnOne(page) {
  await foot(page).getByRole('button', { name: 'More Ways to Return' }).click();
  await page.getByRole('menuitem', { name: 'Return', exact: true }).click();
}

for (const [way, leave, stays] of LEAVING)
  test(`a note half typed is kept, once, by ${way} (H8a)`, async ({ page }) => {
    await open(page);
    const { kept: had } = await notes(page);
    if (way === 'Return') await level(page, 'Scientific Inquiry', 'Emerging').click();
    await markUp(page).click();
    await tool(page, 'Note').click();
    await drag(page, [0.6, 0.3]);
    await page.keyboard.type('Label both axes');
    await leave(page);
    await expect.poll(async () => (await notes(page)).kept).toEqual([...had, 'Label both axes']);
    if (!stays) return;
    await expect(grader(page).getByRole('textbox', { name: 'Note', exact: true })).toHaveCount(0);
    if (way === 'Return') await expect.poll(async () => (await notes(page)).given).toContain('Label both axes');
  });

test('a second note begun keeps the first, and Cancel or no words keep nothing (H7 H8 H8a)', async ({ page }) => {
  await open(page);
  const { kept: had } = await notes(page);
  await markUp(page).click();
  await tool(page, 'Note').click();
  await drag(page, [0.6, 0.3]);
  await page.keyboard.type('First');
  await drag(page, [0.3, 0.6]);
  await expect.poll(async () => (await notes(page)).kept).toEqual([...had, 'First']);
  await page.keyboard.type('Not this');
  await sheet(page).getByRole('button', { name: 'Cancel' }).click();
  await drag(page, [0.3, 0.6]);
  await page.keyboard.type('   ');
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(grader(page)).toHaveCount(0);
  expect((await notes(page)).kept).toEqual([...had, 'First']);
});
