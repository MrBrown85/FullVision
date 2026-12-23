import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { NEW_APP } from '../../e2e/new-app.js';
import { measure } from './measure.js';
import { BOXES, cell, grid, LISTS, name, parts, pick, scroller, title, TRIED } from './parts.js';
import { report } from './report.js';

const DIR = path.resolve(process.env.MATCH_DIR || 'test-results/gradebook-match');
const APPROVED = JSON.parse(fs.readFileSync('e2e-visual/gradebook-match/approved.json', 'utf8'));
const NOW = new Date('2026-12-22T09:00:00-08:00');
const WINDOWS = ['light', 'dark'].flatMap(scheme => [1680, 1440, 1280].map(width => ({ width, scheme })));
const STILL =
  '*, ::before, ::after { transition: none !important; animation: none !important; caret-color: transparent !important }';

/** The low end of a title. Its middle is a corner of the box round it, and another title leans over that. */
async function titleFoot(page, side, view) {
  const { x, y, height } = await title(view, TRIED.column)[side](page).boundingBox();
  return [x + 16, y + height - 16];
}

async function enterGrid(page, side) {
  await page.keyboard.press('Shift'); // so the browser shows the focus as it does for someone on the keys
  await [cell({ row: 0, column: 0 })[0], scroller[1]][side](page).focus();
  // The rebuilt grid chooses its first cell a moment after the keyboard arrives: a key pressed sooner would only do that.
  if (side) await expect(scroller[1](page)).toHaveAttribute('aria-activedescendant', /./);
}

/** Each state of the page: what to do to a page to get it. `side` is 0 for today's page and 1 for the rebuilt one. */
const STATES = {
  'At Rest': async () => {},
  'Scrolled to Missing Work': async () => {}, // scrollFor() does it
  'Scrolled to the Class Average': async () => {},
  'Pointer on a Cell': (page, side) => cell(TRIED)[side](page).hover(),
  'Pointer on a Name': (page, side) => name(TRIED.row)[side](page).hover(),
  'Pointer on a Title': async (page, side, view) => page.mouse.move(...(await titleFoot(page, side, view))),
  'Keyboard Enters the Grid': enterGrid,
  'Keyboard on a Cell': async (page, side) => {
    await enterGrid(page, side);
    for (const key of [...Array(TRIED.row).fill('ArrowDown'), 'ArrowRight']) await page.keyboard.press(key);
  },
  'Menu on a Score': (page, side) => cell(TRIED)[side](page).click({ button: 'right' }),
  'Menu on a Name': (page, side) => name(TRIED.row)[side](page).click(),
  'Menu on a Title': async (page, side, view) => page.mouse.click(...(await titleFoot(page, side, view))),
  'Filter Panel Open': page => page.getByRole('button', { name: 'Filter', exact: true }).click(),
};

/** Demo Mode's class in both apps, in one window each. */
async function openBoth(browser, { width, scheme }) {
  const both = await Promise.all(
    [`http://localhost:${process.env.PORT || 8347}`, NEW_APP].map(async site => {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        colorScheme: scheme,
        reducedMotion: 'reduce',
        bypassCSP: true,
      });
      const page = await context.newPage();
      await page.clock.setFixedTime(NOW);
      await page.goto(site + '/login.html?demo=1');
      await page.waitForURL(/\/dashboard/);
      return { page, site };
    }),
  );
  // Today's Dashboard gives the class the groups its students made, and the rebuilt one is not built: one class for both.
  const [today, rebuilt] = both.map(({ page }) => page);
  await today.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('gb-teams-')));
  const saved = await today.evaluate(() => ({ ...localStorage }));
  await rebuilt.evaluate(all => Object.assign(localStorage, all), saved);
  return both;
}

/** The Gradebook opened fresh, in a view, scrolled where the state wants it. */
async function start({ page, site }, side, view) {
  await page.goto(site + '/gradebook');
  await page.getByRole('tab', { name: view }).click();
  await expect(cell({ row: 0, column: 0 })[side](page)).toBeVisible();
  await page.addStyleTag({ content: STILL });
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(700, 20);
}

/** Where today's grid is scrolled to for a state. The rebuilt one is put at the same place. */
const scrollFor = (page, state) =>
  scroller[0](page).evaluate((box, want) => {
    if (want === 'Scrolled to Missing Work')
      [...box.querySelectorAll('td')]
        .find(td => td.ariaLabel?.includes(': Missing'))
        .scrollIntoView({ block: 'center', inline: 'center' });
    if (want === 'Scrolled to the Class Average') box.scrollTop = box.scrollHeight;
    return [box.scrollLeft, box.scrollTop];
  }, state);

/** The things in a list on one page, by their words. */
async function listed(page, find) {
  const all = await find(page).filter({ visible: true }).all();
  const words = await Promise.all(
    all.map(one => one.evaluate(e => (e.innerText.trim() || e.ariaLabel).replace(/\s+/g, ' '))),
  );
  return new Map(words.map((word, index) => [word, all[index]]));
}

async function read(locator, origin) {
  const [first] = await locator.filter({ visible: true }).all();
  return first ? first.evaluate(measure, origin) : null;
}

/** Both windows show the very same picture where a part is, so how it is built can't be seen. */
function isSame([before, after], { left, top, width, height }, grid) {
  const [x, y] = [left + grid.x, top + grid.y].map(at => Math.max(0, Math.floor(at) - 3));
  const right = Math.min(before.width, Math.ceil(left + grid.x + width) + 3);
  const bottom = Math.min(before.height, Math.ceil(top + grid.y + height) + 3);
  for (let line = y; line < bottom; line++) {
    const [from, to] = [(line * before.width + x) * 4, (line * before.width + right) * 4];
    if (before.data.compare(after.data, from, to, from, to)) return false;
  }
  return true;
}

function compare(part, before, after) {
  if (!before && !after) return [];
  if (!before || !after) return [{ part, what: 'is there', old: before ? 'yes' : 'no', new: after ? 'yes' : 'no' }];
  const differ = Object.keys({ ...before, ...after })
    .map(what => ({ part, what, old: before[what] ?? 'none', new: after[what] ?? 'none' }))
    .filter(({ old, new: now }) =>
      typeof old === 'number' && typeof now === 'number' ? Math.abs(old - now) > 0.02 : old !== now,
    );
  // Room and line height are seen only in where things land.
  const hasMoved = differ.some(one => typeof one.new === 'number');
  return differ.filter(({ what }) => hasMoved || !/padding|line height/.test(what));
}

/** The grids' pictures in files, with a third that marks what differs. */
function comparePictures(shots, box, file) {
  const [width, height] = [Math.floor(box.width), Math.floor(box.height)];
  const cut = shots.map(shot => {
    const picture = new PNG({ width, height });
    PNG.bitblt(shot, picture, Math.ceil(box.x), Math.ceil(box.y), width, height);
    return picture;
  });
  const marked = new PNG({ width, height });
  // What an eye could tell apart: the edges of letters and lines, drawn a shade differently by two pages built two ways,
  // are not counted. The sizes, places and colours above are held exactly.
  const count = pixelmatch(cut[0].data, cut[1].data, marked.data, width, height, { threshold: 0.1 });
  if (!count) return [];
  ['today', 'rebuilt', 'marked'].forEach((which, index) =>
    fs.writeFileSync(path.join(DIR, `${file} ${which}.png`), PNG.sync.write([...cut, marked][index])),
  );
  return [{ part: 'Picture of the Grid', what: 'pixels that differ', old: 0, new: count }];
}

/** Every difference in one state of one view, and the parts that were found on either page. */
async function look(both, view, state, file) {
  const pages = both.map(({ page }) => page);
  await Promise.all(both.map((one, side) => start(one, side, view)));
  const at = await scrollFor(pages[0], state);
  await scroller[1](pages[1]).evaluate((box, [left, top]) => box.scrollTo(left, top), at);
  await Promise.all(pages.map((page, side) => STATES[state](page, side, view)));
  // Today's page waits before it opens a name's card, or a title's menu, which could be a double-click.
  await pages[0].waitForTimeout(/Pointer|Menu/.test(state) ? 700 : 150);
  const shots = await Promise.all(pages.map(async page => PNG.sync.read(await page.screenshot())));
  const box = await grid[0](pages[0]).boundingBox();
  // Behind an open menu the rebuilt page is switched off, and then it can't be asked what is drawn at a point.
  await pages[1].evaluate(() => document.querySelectorAll('[inert]').forEach(one => (one.inert = false)));
  const grids = await Promise.all(pages.map((page, side) => grid[side](page).elementHandle()));
  const pairs = Object.entries(parts(view, await pages[1].evaluate(pick))).map(([part, find]) => {
    const [before, after] = [find].flat();
    return [part, before(pages[0]), (after ?? before)(pages[1])];
  });
  const found = [];
  const differences = [];
  let unseen = 0;
  const add = async (part, locators) => {
    const [before, after] = await Promise.all(
      locators.map((one, side) => (one ? read(one, { grid: grids[side], isBox: BOXES.includes(part) }) : null)),
    );
    if (before || after) found.push(part);
    const each = compare(part, before, after);
    if (before && after && isSame(shots, before, box)) unseen += each.length;
    else differences.push(...each);
  };
  for (const [part, ...locators] of pairs) await add(part, locators);
  for (const [called, find] of LISTS) {
    const [before, after] = await Promise.all(pages.map(page => listed(page, find)));
    for (const words of new Set([...before.keys(), ...after.keys()]))
      await add(`${called}: ${words}`, [before.get(words), after.get(words)]);
  }
  differences.push(...comparePictures(shots, box, file));
  return { found, differences, unseen };
}

/** A held word ending in * holds every word that starts so; `atMost` holds a count up to it. */
const holds = (difference, [key, value]) =>
  key === 'atMost'
    ? difference.new <= value
    : String(value).endsWith('*')
      ? String(difference[key]).startsWith(value.slice(0, -1))
      : difference[key] === value;
const approval = difference =>
  APPROVED.find(({ kind, why, ...held }) => kind && why && Object.entries(held).every(one => holds(difference, one)));

test('the rebuilt Gradebook looks as today’s does', async ({ browser }) => {
  fs.mkdirSync(DIR, { recursive: true });
  const all = [];
  const found = new Set();
  let unseen = 0;
  for (const window of WINDOWS) {
    const where = `${window.width} ${window.scheme}`;
    if (process.env.MATCH_ONLY && process.env.MATCH_ONLY !== where) continue;
    const both = await openBoth(browser, window);
    for (const view of ['Scores', 'Competencies'])
      for (const state of Object.keys(STATES)) {
        const seen = await look(both, view, state, `${view}, ${state}, ${where}`);
        seen.found.forEach(part => found.add(part));
        unseen += seen.unseen;
        all.push(...seen.differences.map(one => ({ view, state, window: where, ...one })));
      }
    await Promise.all(both.map(({ page }) => page.context().close()));
  }
  const left = all.filter(one => !approval(one));
  const approved = all.flatMap(one => approval(one) ?? []);
  fs.writeFileSync(path.join(DIR, 'report.md'), report(left, { approved, unseen, found: [...found] }));
  expect(left.length, `differences nobody approved: ${DIR}/report.md`).toBe(0);
});

test('three small mistakes planted in the rebuilt page are each reported', async ({ browser }) => {
  fs.mkdirSync(path.join(DIR, 'planted'), { recursive: true });
  const both = await openBoth(browser, { width: 1440, scheme: 'light' });
  const [, { page }] = both;
  const seen = async (state, css) => {
    if (css) await page.addInitScript(plantStyle, css);
    const { differences } = await look(both, 'Scores', state, `planted/${state}${css ? ' planted' : ''}`);
    return differences.map(({ part, what, new: now }) => `${part}: ${what}: ${now}`);
  };
  const clean = [await seen('At Rest'), await seen('Keyboard on a Cell')];
  const [red, green, blue] = await page
    .getByRole('tab', { name: 'Competencies' })
    .evaluate(tab => getComputedStyle(tab).color.match(/\d+/g).map(Number));
  const nameWas = await page
    .getByRole('rowheader')
    .first()
    .evaluate(one => parseFloat(getComputedStyle(one).paddingLeft));
  const css = `[role=rowheader] { padding-left: ${nameWas + 1}px !important }
    [role=tab][aria-selected=false] { color: rgb(${red}, ${green + 1}, ${blue}) !important }
    [role=gridcell][aria-selected=true] { outline-color: transparent !important }`;
  const planted = [await seen('At Rest', css), await seen('Keyboard on a Cell')];
  const added = planted.map((now, index) => now.filter(one => !clean[index].includes(one)));
  expect(added[0].filter(one => one.startsWith('Tried Name Cell: padding'))).toHaveLength(1);
  expect(added[0]).toContain(`Competencies Tab: words colour: rgb(${red}, ${green + 1}, ${blue})`);
  expect(added[1]).toContain('Tried Cell: focus ring: none');
});

function plantStyle(css) {
  addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
  });
}
