// The toolbar of the rebuilt Gradebook (features/gradebook/), in Demo Mode. Each test names the lines of
// docs/plans/gradebook-parity.md it holds.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

// The wide font is a style the page's own rules would refuse.
test.use({ bypassCSP: true, viewport: { width: 1440, height: 900 } });

const grid = page => page.getByRole('grid');
const view = (page, name) => page.getByRole('tab', { name });
const classes = page => page.getByLabel('Select course');
const search = page => page.getByLabel('Search students');
const filter = page => page.getByRole('button', { name: 'Filter', exact: true });
const panel = page => page.getByRole('group', { name: 'Filter', exact: true });
const list = (page, name) => panel(page).getByRole('group', { name });
const boxes = (page, name) => list(page, name).getByRole('checkbox');
const folder = (page, name) => boxes(page, 'Competencies').and(page.getByRole('checkbox', { name, exact: true }));
const opener = (page, name) => page.getByRole('button', { name: `Competencies in ${name}` });
const show = (page, name) => page.getByRole('group', { name: 'Show' }).getByRole('button', { name });
const chips = page => page.getByRole('button', { name: /^Remove Filter: / });
const columns = async page => Number(await grid(page).getAttribute('aria-colcount'));
const more = page => page.getByRole('button', { name: 'More', exact: true });
const newAssessment = page => page.getByRole('link', { name: '+ New Assessment' });

/** Changes the class kept on this device, and opens the page on it. */
async function withKept(page, kept) {
  await page.evaluate(all => {
    for (const [key, value] of Object.entries(all)) localStorage.setItem(key, JSON.stringify(value));
  }, kept);
  await page.reload();
  await expect(classes(page)).toBeVisible();
}

async function openEveryFolder(page) {
  await filter(page).click();
  const closed = panel(page).getByRole('button', { expanded: false });
  while (await closed.count()) await closed.first().click();
}

test.beforeEach(async ({ page }) => {
  await page.goto(NEW_APP + '/login.html?demo=1');
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
});

test('the class picker opens a class, and lists an archived one only while it is open (B1)', async ({ page }) => {
  const names = () => classes(page).getByRole('option').allTextContents();
  const science = { id: 'sci8', name: 'Science 8', block: 'A' };
  const art = { id: 'art9', name: 'Art 9', block: 'B' };
  const old = { id: 'old8', name: 'Science 8 Last Year', archived: true };
  await withKept(page, { 'gb-courses': { sci8: science, art9: art, old8: old } });
  expect(await names()).toEqual(['A · Science 8', 'B · Art 9']);
  await classes(page).selectOption('B · Art 9');
  await expect(page.getByText('This class has no students or assessments yet.')).toBeVisible();
  await expect(classes(page)).toHaveValue('art9');
  await classes(page).selectOption('A · Science 8');
  await expect(grid(page)).toBeVisible();
  // With every class archived, one of them is open.
  await withKept(page, { 'gb-courses': { sci8: { ...science, archived: true }, old8: old } });
  await expect(grid(page)).toBeVisible();
  expect(await names()).toEqual(['A · Science 8']);
});

for (const name of ['Scores', 'Competencies'])
  test(`Class Average stays the whole class’s during a search in ${name} (B5)`, async ({ page }) => {
    await view(page, name).click();
    const average = page.getByRole('row', { name: /^Class Average/ });
    const rows = page.getByRole('rowheader').filter({ has: page.getByRole('link') });
    const whole = await average.innerText();
    const everyone = await rows.count();
    expect(whole).toMatch(/\d/);
    await search(page).fill('cruz');
    await expect(rows).toHaveCount(1);
    expect(everyone).toBeGreaterThan(1);
    // His own grade is not the class's, so an average of the rows left would show.
    const own = (await rows.innerText()).match(/\d\.\d/)[0];
    expect(whole.match(/\d\.\d/)[0]).not.toBe(own);
    await expect(average).toHaveText(whole, { useInnerText: true });
  });

test('Filter opens over the grid, with a list only for what the class has (B6)', async ({ page }) => {
  const lists = async () => {
    await filter(page).click();
    await expect(panel(page)).toBeVisible();
    return panel(page)
      .getByRole('group')
      .evaluateAll(all => all.map(one => one.getAttribute('aria-label')));
  };
  const before = await grid(page).boundingBox();
  expect(await lists()).toEqual(['Category', 'Competencies', 'Modules']);
  expect(await grid(page).boundingBox()).toEqual(before);
  const box = await panel(page).boundingBox();
  expect(box.y + box.height).toBeGreaterThan(before.y);
  // Each list narrows the columns.
  const all = await columns(page);
  for (const name of ['Category', 'Competencies', 'Modules']) {
    await boxes(page, name).first().click();
    await expect.poll(() => columns(page)).toBeLessThan(all);
    await panel(page).getByRole('button', { name: 'Clear Filters' }).click();
    await expect.poll(() => columns(page)).toBe(all);
  }
  await withKept(page, { 'gb-modules-sci8': [] });
  expect(await lists()).toEqual(['Category', 'Competencies']);
  await withKept(page, { 'gb-categories-sci8': [] });
  expect(await lists()).toEqual(['Competencies']);
  const none = { subjects: [], sections: [], competencyGroups: [], _customized: true, _version: 1, _flatVersion: 2 };
  await withKept(page, { 'gb-learningmap-sci8': none });
  expect(await lists()).toEqual([]);
});

test('a folder ticks all its competencies, shows a dash for some, and opens by its chevron (B7)', async ({ page }) => {
  const name = 'Questioning and Predicting';
  await filter(page).click();
  const closed = await boxes(page, 'Competencies').count();
  await folder(page, name).click();
  await expect(folder(page, name)).toBeChecked();
  await opener(page, name).click();
  const count = (await boxes(page, 'Competencies').count()) - closed;
  expect(count).toBeGreaterThan(1);
  const inside = at => boxes(page, 'Competencies').nth(at + 1);
  const areAll = async state => {
    for (let at = 0; at < count; at++) await expect(inside(at)).toHaveAttribute('aria-checked', state);
  };
  await areAll('true');
  await inside(0).click();
  await expect(folder(page, name)).toHaveAttribute('aria-checked', 'mixed');
  await folder(page, name).click();
  await areAll('true');
  await folder(page, name).click();
  await expect(folder(page, name)).toHaveAttribute('aria-checked', 'false');
  await areAll('false');
  await opener(page, name).click();
  await expect(boxes(page, 'Competencies')).toHaveCount(closed);
});

test('ticking keeps the panel open, on the same row and as far down (B8)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openEveryFolder(page);
  const last = boxes(page, 'Competencies').last();
  await last.focus();
  await expect(last).toBeInViewport();
  await expect(boxes(page, 'Competencies').first()).not.toBeInViewport();
  const at = await last.boundingBox();
  for (const state of ['true', 'false']) {
    await page.keyboard.press('Space');
    await expect(last).toHaveAttribute('aria-checked', state);
    await expect(last).toBeFocused();
    expect(await last.boundingBox()).toEqual(at);
  }
});

test('the panel’s keys move, open and close a folder, and give Filter back the keyboard (B9)', async ({ page }) => {
  await filter(page).click();
  const categories = boxes(page, 'Category');
  await categories.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(categories.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(categories.last()).toBeFocused();
  const first = folder(page, 'Questioning and Predicting');
  const inside = boxes(page, 'Competencies').nth(1);
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(opener(page, 'Questioning and Predicting')).toHaveAttribute('aria-expanded', 'true');
  await expect(first).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(inside).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(first).toBeFocused();
  await expect(opener(page, 'Questioning and Predicting')).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('ArrowDown');
  await expect(folder(page, 'Planning and Conducting')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(filter(page)).toBeFocused();
});

test('the panel stays inside the window with every folder open, in a wide font too (B10)', async ({ page }) => {
  for (const font of FONTS) {
    await useFont(page, font);
    await openEveryFolder(page);
    for (const [width, height] of [
      [1280, 720],
      [1024, 600],
      [800, 600],
    ]) {
      await page.setViewportSize({ width, height });
      const inWindow = async () => {
        const box = await panel(page).boundingBox();
        return box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height;
      };
      await expect.poll(inWindow, `${width} × ${height}, ${font} font`).toBe(true);
      await expect(panel(page).getByRole('button', { name: 'Clear Filters' })).toBeInViewport({ ratio: 1 });
    }
    await page.keyboard.press('Escape');
    await expect(panel(page)).toBeHidden();
  }
});

test('a chip for each filter, one for a whole folder, and × takes off its own (B11)', async ({ page }) => {
  await page.getByRole('rowheader').getByRole('link', { name: 'Mateo Cruz' }).click();
  await page.getByRole('menuitem', { name: 'Show Only This Student' }).click();
  await filter(page).click();
  await boxes(page, 'Category').first().click();
  await folder(page, 'Evaluating').click();
  await opener(page, 'Communicating').click();
  const inside = boxes(page, 'Competencies').last();
  const one = (await inside.innerText()).trim();
  await inside.click();
  await page.keyboard.press('Escape');
  await expect(chips(page)).toHaveText(['Labs & Investigations', 'Evaluating', one]);
  const students = page.getByRole('button', { name: 'Show All Students' });
  await expect(students).toHaveText('Showing 1 Student');
  await chips(page).filter({ hasText: 'Evaluating' }).click();
  await expect(chips(page)).toHaveText(['Labs & Investigations', one]);
  await expect(filter(page)).toBeFocused();
  await students.click();
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '29');
  await expect(chips(page)).toHaveCount(2);
  await filter(page).click();
  await expect(folder(page, 'Evaluating')).not.toBeChecked();
  await expect(boxes(page, 'Category').first()).toBeChecked();
});

test('a chip that doesn’t fit is left off whole (B12)', async ({ page }) => {
  /** How many chips show, once each is seen to be either all there or not at all. */
  const shown = async () => {
    const seen = await chips(page).evaluateAll(all =>
      all.map(chip => {
        const [box, room] = [chip.getBoundingClientRect(), chip.parentElement.getBoundingClientRect()];
        if (box.top >= room.bottom) return 'off';
        const isWhole = box.left >= room.left && box.right <= room.right && box.bottom <= room.bottom;
        return isWhole && chip.scrollWidth <= chip.clientWidth ? 'whole' : 'cut';
      }),
    );
    expect(seen).not.toContain('cut');
    return seen.filter(one => one === 'whole').length;
  };
  await filter(page).click();
  for (const name of ['Category', 'Competencies', 'Modules'])
    for (const box of await boxes(page, name).all()) await box.click();
  await page.keyboard.press('Escape');
  await expect(chips(page)).toHaveCount(14);
  for (const font of FONTS)
    for (const width of [1440, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await useFont(page, font);
      expect(await shown()).toBeLessThan(14);
    }
  await page.setViewportSize({ width: 1920, height: 900 });
  await useFont(page, 'page');
  expect(await shown()).toBeGreaterThan(0);
  // One wider than all the room there is.
  const long = { id: 'sci8-cat-labs', name: 'A Category With a Very, Very, Very, Very Long Name to Fit', weight: 100 };
  await withKept(page, { 'gb-categories-sci8': [long] });
  await page.setViewportSize({ width: 1280, height: 900 });
  await filter(page).click();
  await boxes(page, 'Category').click();
  await page.keyboard.press('Escape');
  await expect(chips(page)).toHaveCount(1);
  expect(await shown()).toBe(0);
});

test('Show’s counts follow a score, and stay as its options are pressed (B14)', async ({ page }) => {
  // Wide enough to draw every column.
  await page.setViewportSize({ width: 3200, height: 900 });
  const count = async name => Number((await show(page, name).innerText()).match(/\d+/)[0]);
  const counts = async () => [await count(/^To Grade/), await count(/^To Return/), await count(/^Questions/)];
  const before = await counts();
  for (const name of [/^To Grade/, /^To Return/, /^Questions/, /^All/]) {
    await show(page, name).click();
    await expect(show(page, name)).toHaveAttribute('aria-pressed', 'true');
    expect(await counts()).toEqual(before);
  }
  // A first score is a draft to return. One on work sent in is no longer to grade.
  await page.getByRole('gridcell', { name: 'Mateo Cruz, Reading a Plant Trial: no score' }).click();
  await page.keyboard.press('3');
  await page.keyboard.press('Enter');
  await expect.poll(counts).toEqual([before[0], before[1] + 1, before[2]]);
  await page.keyboard.press('Escape');
  await view(page, 'Competencies').click();
  await page.getByRole('gridcell', { name: /^Amara Osei, Plate Boundaries Explainer, Research Quality/ }).click();
  await page.keyboard.press('3');
  await expect.poll(counts).toEqual([before[0] - 1, before[1] + 2, before[2]]);
});

test('resting on a Show option dims what it would hide, in Scores only (B15)', async ({ page, browserName }) => {
  const cell = name => page.getByRole('gridcell', { name });
  const waiting = cell(/^Amara Osei, Plate Boundaries Explainer: no score, sent/);
  const name = who => page.getByRole('rowheader').filter({ hasText: who });
  const graded = cell(/^Amara Osei, Growth Journal/);
  const dimmed = '0.3';
  await waiting.scrollIntoViewIfNeeded();
  const rows = await page
    .getByRole('rowheader')
    .filter({ has: page.getByRole('link') })
    .count();
  await show(page, /^To Grade/).hover();
  await expect(graded).toHaveCSS('opacity', dimmed);
  await expect(waiting).toHaveCSS('opacity', '1');
  await expect(name('Amara Osei')).toHaveCSS('opacity', '1');
  // It only shows: nobody has gone.
  await expect(page.getByRole('rowheader').filter({ has: page.getByRole('link') })).toHaveCount(rows);
  await page.mouse.move(700, 880);
  await expect(graded).toHaveCSS('opacity', '1');
  await show(page, /^To Return/).hover();
  await expect(waiting).toHaveCSS('opacity', dimmed);
  await expect(name('Amara Osei')).toHaveCSS('opacity', dimmed);
  await page.mouse.move(700, 880);
  // The keyboard rests on one too, and a pressed one is the list itself.
  await show(page, /^All/).focus();
  // Safari's Tab stops at buttons only with Option held, unless the teacher has set it otherwise.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(graded).toHaveCSS('opacity', dimmed);
  await page.keyboard.press('Enter');
  await expect(graded).toHaveCSS('opacity', '1');
  await page.keyboard.press('Enter');
  await view(page, 'Competencies').click();
  await show(page, /^To Return/).hover();
  // Longer than the wait and the fade.
  await page.waitForTimeout(400);
  await expect(page.getByRole('gridcell').first()).toHaveCSS('opacity', '1');
});

test('⋯ holds Print Grades and Export, which saves the whole class whatever is searched and filtered (B16 M13 M14)', async ({
  page,
}) => {
  await search(page).fill('cruz');
  await expect(page.getByRole('rowheader').filter({ has: page.getByRole('link') })).toHaveCount(1);
  await filter(page).click();
  await boxes(page, 'Category').first().click();
  await page.keyboard.press('Escape');
  await more(page).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Print Grades', 'Export']);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export' }).click(),
  ]);
  await expect(more(page)).toBeFocused();
  expect(file.suggestedFilename()).toBe('Science 8_scores.csv');
  const [head, ...rows] = readFileSync(await file.path(), 'utf8')
    .split('\n')
    .map(line => line.slice(1, -1).split('","'));
  expect(rows).toHaveLength(28); // 27 students and the Class Average
  const lastNames = rows.slice(0, -1).map(([name]) => name.split(' ').at(-1));
  expect(lastNames).toEqual([...lastNames].sort((a, b) => a.localeCompare(b)));
  expect(rows.at(-1)[0]).toBe('Class Average');
  expect(head.filter(title => title.endsWith('(Group Avg)'))).not.toHaveLength(0);
  expect(head).toEqual(expect.arrayContaining(['Overall', 'Final %']));
  const days = head.map(title => title.match(/\((\d{4}-\d\d-\d\d)\)$/)?.[1]).filter(Boolean);
  expect(days).toEqual([...days].sort().reverse());
  // Every piece of the class's work, not only the filtered ones.
  await chips(page).click();
  await expect.poll(() => columns(page)).toBe(days.length + 1);
});

test('+ New Assessment opens today’s assessment form on this class (B17)', async ({ page, baseURL, browserName }) => {
  const follow = async () => {
    const asked = page.waitForRequest(/fullvision\.ca/);
    await page.route('https://fullvision.ca/**', route => route.fulfill({ body: '' }));
    await newAssessment(page).click();
    return (await asked).url();
  };
  // Never pressed in WebKit: on a Mac with FullVision added to the Dock, the link opens that app, on the live site.
  const address = browserName === 'webkit' ? await newAssessment(page).getAttribute('href') : await follow();
  const { pathname, search: asks } = new URL(address);
  // The same address in this build of today's app.
  await page.goto(baseURL + '/login.html?demo=1');
  await page.waitForURL(/\/dashboard/);
  await appBooted(page);
  await page.goto(baseURL + pathname + asks);
  await expect(page.getByLabel('Assignment Title')).toHaveValue('');
  expect(asks).toContain('course=sci8');
});

test('is one row, and nothing in it moves between the views or as Show is pressed (B18)', async ({ page }) => {
  const parts = [classes(page), page.getByRole('tablist'), search(page), filter(page)];
  parts.push(page.getByRole('group', { name: 'Show' }), more(page), newAssessment(page));
  const places = () => Promise.all(parts.map(part => part.boundingBox()));
  const lines = all => new Set(all.map(({ y, height }) => Math.round(y + height / 2))).size;
  for (const font of FONTS)
    for (const width of [1440, 1280, 1024]) {
      await page.setViewportSize({ width, height: 720 });
      await useFont(page, font);
      const before = await places();
      const at = `${width} px, ${font} font`;
      // All of Show doesn't fit beside the rest at 1024, so it wraps, as today's does.
      expect(lines(before), at).toBe(width === 1024 ? 2 : 1);
      for (const { x, width: wide } of before) expect(x >= 0 && x + wide <= width, at).toBe(true);
      for (const press of [
        view(page, 'Competencies'),
        view(page, 'Scores'),
        show(page, /^To Return/),
        show(page, /^All/),
      ]) {
        await press.click();
        expect(await places(), at).toEqual(before);
      }
    }
});
