// The rebuilt Gradebook's grid (features/gradebook/) in both views, in Demo Mode: how it is laid out, what it keeps, and
// its keys. Each test names the lines of gradebook-parity.md (git tag before-lean) it holds.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { NEW_APP } from './new-app.js';
import { chooseCell } from './new-grader.js';

const grid = page => page.getByRole('grid');
const titles = page => page.getByRole('columnheader');
const names = page => page.getByRole('rowheader');
const averages = page => page.getByRole('row', { name: /^Class Average/ });
const chosen = page => page.getByRole('gridcell', { selected: true });
const cellAt = (page, row, at) => page.locator(`[data-row="${row}"][data-column="${at}"]`);
const menu = page => page.getByRole('menu');
/** The words beside a score, drawn in the grid. A screen reader is told them outside it. */
const tip = page => grid(page).locator('[data-tip]');
const item = (page, name) => page.getByRole('menuitem', { name, exact: true });
const show = (page, view) => page.getByRole('tab', { name: view }).click();
const size = async (page, edge) =>
  Number(await page.getByRole('separator', { name: edge }).getAttribute('aria-valuenow'));
const background = part => part.evaluate(element => getComputedStyle(element).backgroundColor);
const isCut = part => part.evaluate(element => element.scrollWidth > element.clientWidth);
const open = async page => {
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
};
/** Changes the sample class before the Gradebook opens on it: a kept list, or settings, by its name on this device. */
const change = (page, name, changes) =>
  page.evaluate(
    ([key, by]) => {
      const kept = JSON.parse(localStorage.getItem(key));
      for (const [at, fields] of Object.entries(by)) {
        if (at === '') Object.assign(kept, fields);
        else kept[at] = { ...kept[at], ...fields };
      }
      localStorage.setItem(key, JSON.stringify(kept));
    },
    [name, changes],
  );

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemo(page);
  await open(page);
});

for (const view of ['Scores', 'Competencies'])
  test(`${view}: a change far down the class leaves the scroll, the cell and the keyboard there (C2)`, async ({
    page,
  }) => {
    await show(page, view);
    await chooseCell(cellAt(page, 0, 0));
    for (let i = 0; i < 23; i++) await page.keyboard.press('ArrowDown');
    // Clear of the foot of the grid, so the next row is in view too.
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
    for (let i = 0; i < 27; i++) await page.keyboard.press('ArrowRight');
    const cell = cellAt(page, 20, 27);
    /** Where it stands under the headings, which can grow a line when a grade is new. */
    const place = async () => {
      const [head, { x, y }] = [await titles(page).first().boundingBox(), await cell.boundingBox()];
      return { x, y: Math.round(y - head.y - head.height) };
    };
    const before = await place();
    await expect(cellAt(page, 0, 0)).toHaveCount(0);
    const isKept = async () => {
      await expect(cell).toHaveAttribute('aria-selected', 'true');
      await expect(grid(page)).toBeFocused();
      expect(await place()).toEqual(before);
    };
    await isKept();
    if (view === 'Scores') {
      const mark = async name => {
        await page.keyboard.press('Shift+F10');
        await item(page, name).click();
      };
      await mark('Mark Missing');
      await expect(cell).toHaveText('M');
      await isKept();
      await mark('Undo Missing');
      await mark('Clear Score');
      await expect(cell).toHaveText('—');
      await isKept();
      await mark('Edit Score');
      await page.keyboard.press('Escape');
      await isKept();
    } else {
      await page.keyboard.press('1');
      await expect(cell).toHaveText('1');
      await page.keyboard.press('ArrowUp');
      await isKept();
    }
    // Sorted another way, the same student's cell is the chosen one.
    const says = await chosen(page).getAttribute('aria-label');
    await page.getByTitle(/Last Name/).click();
    await expect(chosen(page)).toHaveAccessibleName(says);
    await expect(cell).not.toHaveAccessibleName(says);
  });

for (const view of ['Scores', 'Competencies'])
  test(`${view}: the names and titles stay put as the scores scroll, in line with them (C1)`, async ({ page }) => {
    await show(page, view);
    /** Where the names and titles stand, the scores drawn now, and those out of line with their name or title. */
    const look = () =>
      grid(page).evaluate(all => {
        const box = part => part.getBoundingClientRect();
        const title = at =>
          all.querySelector(`button[data-column="${at}"], [role=columnheader][aria-colindex="${at + 2}"]`);
        const cells = [...all.querySelectorAll('[data-row][data-column]')];
        const isOut = cell => {
          const [own, over] = [box(cell), box(title(Number(cell.dataset.column)))];
          const name = box(all.querySelector(`[role=row]:has([data-row="${cell.dataset.row}"]) [role=rowheader]`));
          return Math.abs(own.x - over.x) > 1 || Math.abs(own.y - name.y) > 1 || Math.abs(own.height - name.height) > 1;
        };
        return {
          stands: [box(all.querySelector('[role=rowheader]')).x, box(all.querySelector('[role=columnheader]')).y],
          first: [cells[0].dataset.row, cells[0].dataset.column].map(Number),
          count: cells.length,
          out: cells.filter(isOut).map(cell => cell.getAttribute('aria-label')),
        };
      });
    const before = await look();
    expect(before).toMatchObject({ first: [0, 0], out: [] });
    await grid(page).hover();
    await page.mouse.wheel(1500, 500);
    await expect.poll(async () => Math.min(...(await look()).first)).toBeGreaterThan(0);
    const after = await look();
    expect(after.count).toBeGreaterThan(50);
    expect(after).toMatchObject({ stands: before.stands, out: [] });
  });

test('Newest First is on at first, orders both views, and is remembered (C3)', async ({ page }) => {
  const newestFirst = page.getByRole('button', { name: 'Newest First' });
  /** Each title's day, in the order they stand. A day with no year is this year's, or last year's if that is to come. */
  const days = async () =>
    (await titles(page).allInnerTexts()).map(words => {
      const [day, , year] = words.match(/[A-Z][a-z]{2} \d{1,2}(, (\d{4}))?/);
      const at = new Date(year ? day : `${day}, ${new Date().getFullYear()}`);
      if (!year && at > new Date()) at.setFullYear(at.getFullYear() - 1);
      return at.getTime();
    });
  const inOrder = async (view, isNewest) => {
    await show(page, view);
    await expect(newestFirst).toHaveAttribute('aria-pressed', String(isNewest));
    const shown = await days();
    expect(new Set(shown).size).toBeGreaterThan(10);
    expect(shown).toEqual(shown.toSorted((a, b) => (isNewest ? b - a : a - b)));
  };
  await inOrder('Scores', true);
  await inOrder('Competencies', true);
  await newestFirst.click();
  await inOrder('Competencies', false);
  await page.reload();
  await inOrder('Scores', false);
  await inOrder('Competencies', false);
});

test('the names are as wide as the longest, up to 320 px or a third of the grid (C6)', async ({ page }) => {
  const width = () => size(page, 'Names Column Width');
  const areWhole = async () => {
    for (const name of await names(page).getByRole('link').all()) expect(await isCut(name)).toBe(false);
  };
  const usual = await width();
  await areWhole();
  await change(page, 'gb-students-sci8', { 0: { firstName: 'Maximiliana', preferred: '', lastName: 'Fairweather' } });
  await open(page);
  expect(await width()).toBeGreaterThan(usual);
  expect(await width()).toBeLessThan(320);
  await areWhole();
  await change(page, 'gb-students-sci8', { 0: { lastName: 'Featherstonehaugh-Cholmondeley-Warner' } });
  await open(page);
  expect(await width()).toBe(320);
  await page.setViewportSize({ width: 840, height: 900 });
  const { width: whole } = await grid(page).boundingBox();
  await expect.poll(width).toBe(Math.round(whole / 3));
  // The name stops at the 2 px line that ends its column, as today's does.
  expect((await names(page).first().boundingBox()).width).toBe((await width()) - 2);
});

test('the titles are as tall as the longest, up to 170 px, or 120 px in a short window (C8)', async ({ page }) => {
  const height = () => size(page, 'Titles Row Height');
  expect(await height()).toBe(170);
  await page.setViewportSize({ width: 1440, height: 700 });
  await expect.poll(height).toBe(120);
  await page.setViewportSize({ width: 1440, height: 701 });
  await expect.poll(height).toBe(170);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('gb-assessments-sci8')).length);
  const all = title => Object.fromEntries(Array.from({ length: kept }, (_, i) => [i, { title }]));
  await change(page, 'gb-assessments-sci8', all('Ecosystems and Flow Lab'));
  await open(page);
  const fitted = await height();
  expect(fitted).toBeGreaterThan(100);
  expect(fitted).toBeLessThan(170);
  expect(await isCut(titles(page).first().getByText('Ecosystems and Flow Lab', { exact: true }))).toBe(false);
  await change(page, 'gb-assessments-sci8', all('Quiz'));
  await open(page);
  expect(await height()).toBeLessThan(fitted);
});

test('the titles’ edge drags from 80 to 400 px, and is remembered (C9)', async ({ page }) => {
  const edge = page.getByRole('separator', { name: 'Titles Row Height' });
  const drag = async by => {
    const { x, y } = await edge.boundingBox();
    await page.mouse.move(x + 200, y + 3);
    await page.mouse.down();
    await page.mouse.move(x + 200, y + 3 + by, { steps: 4 });
    await page.mouse.up();
  };
  const [height, top] = [await size(page, 'Titles Row Height'), (await cellAt(page, 0, 0).boundingBox()).y];
  await drag(60);
  await expect(edge).toHaveAttribute('aria-valuenow', String(height + 60));
  expect((await cellAt(page, 0, 0).boundingBox()).y).toBe(top + 60);
  await page.reload();
  await expect(edge).toHaveAttribute('aria-valuenow', String(height + 60));
  await drag(500);
  await expect(edge).toHaveAttribute('aria-valuenow', '400');
  await drag(-500);
  await expect(edge).toHaveAttribute('aria-valuenow', '80');
});

for (const view of ['Scores', 'Competencies'])
  test(`${view}: the pointer lights a cell’s row, name and column, and moves nothing (C11)`, async ({ page }) => {
    await show(page, view);
    // The code under a title in Competencies; the slanted band behind one in Scores.
    const heading = at =>
      view === 'Scores' ? titles(page).nth(at) : titles(page).locator(`button[data-column="${at}"]`);
    const parts = [names(page).nth(2), cellAt(page, 2, 6), cellAt(page, 5, 4)];
    const [name, mate, below] = parts;
    const plain = await Promise.all(parts.map(background));
    const before = await below.boundingBox();
    await cellAt(page, 2, 4).hover();
    await expect.poll(() => background(name)).not.toBe(plain[0]);
    const lit = await background(name);
    await expect.poll(() => background(mate)).toBe(lit);
    await expect.poll(() => background(below)).toBe(lit);
    await expect(heading(4)).toHaveAttribute('data-lit', 'true');
    expect(await below.boundingBox()).toEqual(before);
    await cellAt(page, 3, 5).hover();
    await expect(heading(5)).toHaveAttribute('data-lit', 'true');
    await expect(heading(4)).not.toHaveAttribute('data-lit');
    await page.mouse.move(5, 5);
    await expect.poll(() => Promise.all(parts.map(background))).toEqual(plain);
    await expect(heading(5)).not.toHaveAttribute('data-lit');
  });

/** How far the widest thing drawn in each of these goes past its sides, in pixels. */
const spills = parts =>
  parts.evaluateAll(all =>
    all.map(part => {
      const { left, right } = part.getBoundingClientRect();
      const inside = [...part.querySelectorAll('*')].map(each => each.getBoundingClientRect());
      return Math.max(0, ...inside.map(each => Math.max(left - each.left, each.right - right)));
    }),
  );

test('a Scores column is as wide as its title, whatever its marks and grading style (C12)', async ({ page }) => {
  await page.setViewportSize({ width: 3200, height: 1500 });
  // The longest a points cell gets, and late.
  const at = (await titles(page).allInnerTexts()).findIndex(words => /Out of 80/.test(words));
  await chooseCell(cellAt(page, 0, at));
  await page.keyboard.type('80.5');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await cellAt(page, 0, at).click({ button: 'right' });
  await item(page, 'Mark Late').click();
  await cellAt(page, 1, at).click({ button: 'right' });
  await item(page, 'Mark Missing').click();
  const grades = { proficiency: /\d\.\d[A-Z][a-z]+$/, letter: /[a-z][ABCF][+-]? [\d.]+%$/, both: /\d\.\d.*%/ };
  for (const [gradingSystem, grade] of Object.entries(grades)) {
    await change(page, 'gb-courses', {
      sci8: {
        id: 'sci8',
        name: 'Science 8',
        block: 'A',
        gradingSystem,
        calcMethod: 'average',
        curriculumTags: ['SCI8'],
      },
    });
    await open(page);
    await expect(names(page).first()).toHaveText(grade);
    for (const mark of [/Late/, /Missing$/, /Excused$/, /Draft/, /sent, not graded/, /has photos/, /question waiting/])
      await expect(page.getByRole('gridcell', { name: mark }).first()).toBeVisible();
    for (const column of [0, at, 20]) {
      const title = await titles(page).nth(column).boundingBox();
      const parts = [cellAt(page, 0, column), averages(page).locator(`[data-column="${column}"]`)];
      for (const part of parts) expect(await part.boundingBox()).toMatchObject({ x: title.x, width: title.width });
    }
    expect(Math.max(...(await spills(page.getByRole('gridcell'))))).toBeLessThanOrEqual(1);
  }
});

test('in Competencies each title ends where its columns end (C12)', async ({ page }) => {
  await page.setViewportSize({ width: 3200, height: 900 });
  await show(page, 'Competencies');
  for (const columns of ['Rubrics by Criterion', 'Rubrics by Competency']) {
    await page.getByLabel('Rubric columns').selectOption(columns);
    for (const title of (await titles(page).all()).slice(0, 14)) {
      const box = await title.boundingBox();
      const under = await title
        .locator('button[data-column]')
        .evaluateAll(codes => codes.map(code => Number(code.dataset.column)));
      const [first, last] = [cellAt(page, 0, under[0]), cellAt(page, 0, under.at(-1))];
      const [from, to] = [await first.boundingBox(), await last.boundingBox()];
      expect(from.x).toBeCloseTo(box.x, 0);
      expect(to.x + to.width).toBeCloseTo(box.x + box.width, 0);
    }
  }
});

test('the key says the levels and the marks, and the rest only where the class uses them (C13)', async ({ page }) => {
  const key = page.getByRole('group', { name: 'Key' });
  const always = ['Emerging', 'Developing', 'Proficient', 'Extending', 'Missing', 'Excused', 'Late', 'No Score'];
  const rest = ['Draft: graded, not returned', 'To Grade', 'Has photos', 'Returned for revision', 'Question waiting'];
  for (const view of ['Scores', 'Competencies']) {
    await show(page, view);
    for (const words of [...always, ...rest]) await expect(key.getByText(words)).toBeVisible();
    await expect(key).toContainText(rest.join(''));
    const [above, box] = [await grid(page).boundingBox(), await key.boundingBox()];
    expect(box.y).toBeGreaterThanOrEqual(above.y + above.height);
  }
  await change(page, 'gb-courseconfig-sci8', { '': { student_page_enabled: false } });
  await open(page);
  for (const words of always) await expect(key.getByText(words)).toBeVisible();
  for (const words of rest) await expect(key.getByText(words)).toHaveCount(0);
});

for (const colorScheme of ['light', 'dark'])
  test(`in High Contrast the Question waiting dot shows, and the key leaves the levels out (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, forcedColors: 'active' });
    await page.getByRole('button', { name: /^Questions/ }).click(); // so one is in view
    const inKey = page.getByRole('group', { name: 'Key' }).getByText('Question waiting').locator('span:empty');
    const inCell = grid(page)
      .getByRole('gridcell', { name: /question waiting$/ })
      .first()
      .locator('span:empty');
    for (const dot of [inKey, inCell]) {
      await dot.scrollIntoViewIfNeeded();
      const [fill, words, behind] = await dot.evaluate(element => {
        const probe = document.body.appendChild(document.createElement('i'));
        probe.style.cssText = 'forced-color-adjust: none; color: CanvasText; background: Canvas';
        const { color, backgroundColor } = getComputedStyle(probe);
        const found = [getComputedStyle(element).backgroundColor, color, backgroundColor];
        probe.remove();
        return found;
      });
      expect(words).not.toBe(behind);
      expect(fill).toBe(words);
    }
    // The scores have lost their level colours, so the key says nothing of them.
    const levels = page.getByRole('group', { name: 'Key' }).locator('[data-mark^="level"]');
    await expect(levels).toHaveCount(4);
    for (const level of await levels.all()) await expect(level).toBeHidden();
    await page.emulateMedia({ forcedColors: 'none' });
    for (const level of await levels.all()) await expect(level).toBeVisible();
  });

test('a score writes only to what it changes, and a scroll leaves what is drawn alone (C15)', async ({ page }) => {
  /** From here on, notes each cell, name and average on the page that is written to. */
  const watch = () =>
    page.evaluate(() => {
      window.__drawn = new Set();
      window.__watch?.disconnect();
      window.__watch = new MutationObserver(changes => {
        for (const { target } of changes) {
          const on = target instanceof Element ? target : target.parentElement;
          const part = on?.closest('[role=gridcell], [role=rowheader], [role=columnheader], [role=row]');
          if (part) window.__drawn.add(part.id || `average ${part.dataset.column}`);
        }
      });
      const all = { subtree: true, childList: true, characterData: true, attributes: true };
      window.__watch.observe(document.querySelector('[role=grid]'), all);
    });
  const drawn = () => page.evaluate(() => [...window.__drawn]);
  const at = (await titles(page).allInnerTexts()).findIndex(words => /Out of 80/.test(words));
  const cell = cellAt(page, 3, at);
  await chooseCell(cell);
  await watch();
  await page.keyboard.type('12');
  await page.keyboard.press('Enter');
  await expect(cell).toHaveText('12');
  const id = await cell.getAttribute('id');
  const [name, next] = [
    await names(page).nth(3).getAttribute('id'),
    // The box has opened on the next student.
    await cellAt(page, 4, at).getAttribute('id'),
  ];
  const own = [id, name, `average ${at}`];
  await expect.poll(drawn).toEqual(expect.arrayContaining(own));
  // Nothing of any other student, nor of any other assessment.
  expect([...own, next]).toEqual(expect.arrayContaining(await drawn()));

  await page.keyboard.press('Escape');
  const { x, y } = await cell.boundingBox();
  await page.mouse.move(x + 20, y + 20);
  await expect(cell).toHaveAttribute('data-lit', 'true');
  await watch();
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 20);
  await expect.poll(async () => (await cell.boundingBox()).y).toBe(y - 200);
  expect(await drawn()).toEqual([]);
});

test('a score renders its own row, the next one, and no other row or cell (C15)', async ({ page }) => {
  // React tells its developer tools of each commit, in the built app too. A part rendered in it has its fibre's
  // first flag up; one whose parts were all left alone still has the same child.
  await page.addInitScript(() => {
    window.__rendered = new Set();
    const PERFORMED_WORK = 1;
    const elementOf = fibre =>
      !fibre || fibre.stateNode instanceof Element ? fibre?.stateNode : elementOf(fibre.child);
    const walk = (fibre, was) => {
      if (typeof fibre.type !== 'string' && fibre.flags & PERFORMED_WORK) {
        const element = elementOf(fibre);
        if (element?.matches('[role=row][aria-rowindex]')) window.__rendered.add(`row ${element.ariaRowIndex}`);
        if (element?.matches('[role=gridcell], [role=rowheader]'))
          window.__rendered.add(element.id || `average ${element.dataset.column ?? 'overall'}`);
      }
      if (fibre.child === was?.child) return;
      for (let child = fibre.child; child; child = child.sibling) walk(child, child.alternate);
    };
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      inject: () => 1,
      onCommitFiberRoot: (_, { current }) => walk(current, current.alternate),
    };
  });
  await page.reload();
  const rendered = () => page.evaluate(() => [...window.__rendered].sort());
  await expect.poll(async () => (await rendered()).length).toBeGreaterThan(100);
  const at = (await titles(page).allInnerTexts()).findIndex(words => /Out of 80/.test(words));
  await chooseCell(cellAt(page, 3, at));
  await page.keyboard.type('12');
  await page.evaluate(() => window.__rendered.clear());
  await page.keyboard.press('Enter');
  await expect(cellAt(page, 4, at).getByRole('spinbutton')).toBeFocused();
  const parts = [cellAt(page, 3, at), names(page).nth(3), cellAt(page, 4, at), names(page).nth(4)];
  const ids = await Promise.all(parts.map(part => part.getAttribute('id')));
  // The rows are counted from the titles', which is 1.
  const own = ['row 5', 'row 6', ...ids];
  await expect.poll(rendered).toEqual(expect.arrayContaining(own));
  // An average renders where the score moves it.
  expect([...own, `average ${at}`, 'average overall']).toEqual(expect.arrayContaining(await rendered()));
});

test('a scroll that draws new rows and columns asks for no part’s size (C15)', async ({ page }) => {
  await page.evaluate(() => {
    window.__sizes = [];
    const note = (of, name) => {
      const is = Object.getOwnPropertyDescriptor(of, name);
      const ask = is.get ?? is.value;
      const asked = function (...args) {
        // Not the top bar's, nor the Show buttons' over the grid: a pill measures itself whenever its row is drawn again
        // (ui/useSlide.ts). The page's one count draws both, on a slow machine late, and no scroll of the grid does.
        const on = this instanceof Element ? this : args[0];
        const isPill = on instanceof Element && on.closest('nav[aria-label="Main navigation"], [aria-label="Show"]');
        if (!isPill) window.__sizes.push(name);
        return ask.apply(this, args);
      };
      Object.defineProperty(of, name, is.get ? { ...is, get: asked } : { ...is, value: asked });
    };
    const ofAny = ['clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight', 'getBoundingClientRect'];
    for (const name of ofAny) note(Element.prototype, name);
    for (const name of ['offsetWidth', 'offsetHeight', 'offsetLeft', 'offsetTop']) note(HTMLElement.prototype, name);
    note(window, 'getComputedStyle');
  });
  await expect(cellAt(page, 20, 27)).toHaveCount(0);
  await cellAt(page, 2, 4).hover();
  // A moment after a class arrives the page counts once over all of it (useRest). That is not the scroll's.
  await expect(async () => {
    await page.evaluate(() => (window.__sizes.length = 0));
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.__sizes)).toEqual([]);
  }).toPass();
  for (let i = 0; i < 10; i++) await page.mouse.wheel(150, 40);
  await expect(cellAt(page, 20, 27)).toBeVisible();
  expect(await page.evaluate(() => window.__sizes)).toEqual([]);
});

test('Escape puts away the words beside a cell, then lets the cell go (K7, K2 in part)', async ({ page }) => {
  await chooseCell(cellAt(page, 0, 0));
  await page.keyboard.press('7');
  const words = tip(page);
  await expect(words).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(words).toHaveCount(0);
  await expect(chosen(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(chosen(page)).toHaveCount(0);
  await expect(grid(page)).toBeFocused();
  await expect(grid(page)).not.toHaveAttribute('aria-activedescendant');
});

test('the click that closes a menu does nothing else (K6)', async ({ page }) => {
  const other = cellAt(page, 12, 15);
  const filter = page.getByRole('button', { name: 'Filter', exact: true });
  const opens = [
    () => cellAt(page, 1, 1).click({ button: 'right' }),
    () => names(page).nth(1).getByRole('link').click(),
    () => titles(page).nth(1).getByRole('button').press('Enter'),
  ];
  // Each of these acts on a click of its own.
  const [score, button] = [await other.boundingBox(), await filter.boundingBox()];
  for (const openMenu of opens)
    for (const { x, y } of [score, button]) {
      await openMenu();
      await expect(menu(page)).toBeVisible();
      await page.mouse.click(x + 5, y + 5);
      await expect(menu(page)).toHaveCount(0);
      await expect(other).toHaveAttribute('aria-selected', 'false');
      await expect(page.getByRole('checkbox')).toHaveCount(0);
    }
  await chooseCell(other);
  await page.mouse.click(button.x + 5, button.y + 5);
  await expect(page.getByRole('checkbox').first()).toBeVisible();
});

test('menus and tips stay inside the window, and Escape closes a tip (K7)', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 });
  // Not 1: Safari's engine answers 0.9992 for a menu that is wholly inside, its edge being part way across a pixel.
  const isInside = part => expect(part).toBeInViewport({ ratio: 0.999 });
  const closes = async part => {
    await page.keyboard.press('Escape');
    await expect(part).toHaveCount(0);
  };
  // The score in the bottom right corner, a title by the right edge, and a name low down with a list beside its menu.
  const edge = await grid(page).boundingBox();
  await page.mouse.click(edge.x + edge.width - 6, edge.y + edge.height - 6, { button: 'right' });
  await isInside(menu(page));
  await closes(menu(page));
  await expect(grid(page)).toBeFocused();
  await titles(page).nth(10).getByRole('button').press('Enter');
  await isInside(menu(page));
  await expect(menu(page)).toBeFocused();
  await closes(menu(page));
  const card = page.getByRole('tooltip');
  await page.mouse.move(60, edge.y + edge.height - 20);
  await isInside(card);
  await closes(card);
  await page.mouse.click(60, edge.y + edge.height - 20);
  await item(page, 'Excuse').hover();
  await isInside(page.getByRole('menu', { name: 'Excuse' }));
  await isInside(menu(page).first());
  await page.keyboard.press('Escape');
  await closes(menu(page));

  // The words beside a score: the last one of the last student, then of the first.
  const words = tip(page);
  await expect(grid(page)).toBeFocused();
  for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowRight');
  for (const way of ['ArrowDown', 'ArrowUp']) {
    for (let i = 0; i < 30; i++) await page.keyboard.press(way);
    await page.keyboard.press('7');
    await isInside(words);
    await closes(words);
  }

  await show(page, 'Competencies');
  await titles(page).locator('button[data-column]').last().focus();
  await isInside(card);
  await closes(card);
});

const light = colour => {
  const [r, g, b] = colour
    .match(/[\d.]+/g)
    .slice(0, 3)
    .map(part => part / 255)
    .map(part => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratioOf = (one, other) => {
  const [more, less] = [light(one), light(other)].toSorted((a, b) => b - a);
  return (more + 0.05) / (less + 0.05);
};
const contrast = async part => {
  const [words, behind] = await part.evaluate(element => {
    const { color, backgroundColor } = getComputedStyle(element);
    return [color, backgroundColor];
  });
  return ratioOf(words, behind);
};

test('in dark, each level’s number is 4.5:1 or more on its tile in Competencies (C14, in part)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await show(page, 'Competencies');
  for (const [row, level] of ['1', '2', '3', '4'].entries()) {
    const cell = cellAt(page, row, 4);
    await chooseCell(cell);
    await page.keyboard.press(level);
    await expect(cell).toHaveText(level);
    expect(await contrast(cell.getByText(level, { exact: true }))).toBeGreaterThanOrEqual(4.5);
  }
});

test('each average is a button that says the average, and in Competencies its row (K10)', async ({ page }) => {
  const isSaid = async () => {
    const all = await averages(page).getByRole('button').all();
    const names = new Set();
    for (const each of all) {
      const shown = (await each.innerText()).replace(/\s+/g, '');
      const name = (await each.ariaSnapshot()).match(/button "([^"]*)"/)[1];
      const [work, average] = [name.slice(0, name.lastIndexOf(': ')), name.slice(name.lastIndexOf(': ') + 2)];
      expect(work).toMatch(/^Class Results for ./);
      expect(average.replace(/ · |\s/g, '')).toBe(shown === '—' ? 'noscore' : shown);
      names.add(work);
    }
    expect(all.length).toBeGreaterThan(5);
    expect(names.size).toBe(all.length);
  };
  await isSaid();
  await show(page, 'Competencies');
  await isSaid();
});

test('a refused score is told to a screen reader, and told again the next time (K11)', async ({ page }) => {
  const heard = page.getByRole('main').getByRole('status').and(page.locator('p'));
  // There before it has words: a screen reader says what changes in it.
  await expect(heard).toHaveCount(1);
  await expect(heard).toBeEmpty();
  await expect(grid(page).getByRole('status')).toHaveCount(0);
  const part = await heard.elementHandle();
  await cellAt(page, 0, 0).click({ button: 'right' });
  await item(page, 'Mark Missing').click();
  await page.keyboard.press('4');
  await expect(heard).toHaveText(/^Marked Missing\. Take it off/);
  expect(await part.evaluate(element => element.isConnected)).toBe(true);
  const first = await heard.locator('span').elementHandle();
  await page.keyboard.press('4');
  await expect.poll(() => first.evaluate(element => element.isConnected)).toBe(false);
  await expect(heard).toHaveText(/^Marked Missing\. Take it off/);
  await page.keyboard.press('Escape');
  await expect(heard).toBeEmpty();
  // A score that is typed and refused, twice.
  const quiz = page.getByRole('columnheader').getByRole('button', { name: /^Data Reading Quiz/ });
  const cell = cellAt(page, 1, await quiz.getAttribute('data-title'));
  const refuse = async () => {
    await chooseCell(cell);
    await page.keyboard.type('99');
    await page.keyboard.press('Enter');
  };
  await refuse();
  await expect(heard).toHaveText(/99 was not saved\. This is out of 10/);
  const refused = await heard.locator('span').elementHandle();
  await refuse();
  await expect.poll(() => refused.evaluate(element => element.isConnected)).toBe(false);
  await expect(heard).toHaveText(/99 was not saved\. This is out of 10/);
});

for (const colorScheme of ['light', 'dark'])
  test(`the keyboard on an edge shows at 3:1 or more in ${colorScheme} (K12)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    for (const name of ['Names Column Width', 'Titles Row Height']) {
      const edge = page.getByRole('separator', { name });
      await edge.press('ArrowRight');
      await expect(edge).toHaveCSS('outline-style', 'solid');
      await expect(edge).toHaveCSS('outline-width', '2px');
      // Painted, so a line that is partly see-through counts as what it looks like.
      const pairs = await edge.evaluate(element => {
        const brush = document.createElement('canvas').getContext('2d');
        const style = getComputedStyle(element);
        return ['--surface', '--bg'].map(token =>
          [style.getPropertyValue(token), style.outlineColor].map(colour => {
            brush.fillStyle = colour;
            brush.fillRect(0, 0, 1, 1);
            return brush.getImageData(0, 0, 1, 1).data.join(' ');
          }),
        );
      });
      for (const [behind, line] of pairs) expect(ratioOf(line, behind)).toBeGreaterThanOrEqual(3);
      // Under the titles it lies on the categories' colours: the page's colour inside it keeps them off the line.
      const [surface] = pairs[0];
      const [r, g, b] = surface.split(' ');
      if (name === 'Titles Row Height') {
        await edge.hover();
        await expect(edge).toHaveCSS('background-color', `rgb(${r}, ${g}, ${b})`);
      }
    }
  });
