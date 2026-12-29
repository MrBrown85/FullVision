// How Class Results is drawn in the rebuilt Gradebook: its ring's words, and what is left of it in High Contrast, when
// the system takes a page's colours away. In Demo Mode.
import { expect, test } from '@playwright/test';
import { NEW_APP, NO_HIGH_CONTRAST } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { button, DONE, LEVELS, open, panel, POINTS, withMore } from './new-class-results-page.js';
import { FONTS, useFont } from './wide-font.js';

const openGradebook = async page => {
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByRole('grid', { name: 'Scores' })).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 3600, height: 900 });
  await openDemo(page);
});

/** Everyone has done the contract, so its average is as long as it gets. */
const allDone = (page, gradingSystem) =>
  page.evaluate(
    ([title, style]) => {
      const read = key => JSON.parse(localStorage.getItem(key));
      const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
      const { id } = read('gb-assessments-sci8').find(each => each.title === title);
      const scores = read('gb-scores-sci8');
      for (const entry of Object.values(scores).flat()) if (entry.assessmentId === id) entry.score = 1;
      write('gb-scores-sci8', scores);
      const statuses = Object.entries(read('gb-statuses-sci8') ?? {}).filter(([key]) => !key.endsWith(`:${id}`));
      write('gb-statuses-sci8', Object.fromEntries(statuses));
      write('gb-courses', { sci8: { id: 'sci8', name: 'Science 8', gradingSystem: style, calcMethod: 'average' } });
    },
    [DONE, gradingSystem],
  );

/** Each word in the middle of the ring: the least room between its ink and the ring, in pixels, and how far down it is. */
const wordsInRing = page =>
  panel(page)
    .getByRole('img', { name: /Complete/ })
    .evaluate(svg => {
      const box = svg.getBoundingClientRect();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      const inner = 52 - 16 / 2;
      const pen = document.createElement('canvas').getContext('2d');
      const texts = document.createTreeWalker(svg.nextElementSibling, NodeFilter.SHOW_TEXT);
      const found = [];
      while (texts.nextNode()) {
        const { font, letterSpacing } = getComputedStyle(texts.currentNode.parentElement);
        Object.assign(pen, { font, letterSpacing });
        for (const { 0: word, index } of texts.currentNode.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(texts.currentNode, index);
          range.setEnd(texts.currentNode, index + word.length);
          const at = range.getBoundingClientRect();
          const ink = pen.measureText(word);
          const line = at.top + ink.fontBoundingBoxAscent;
          const across = [at.left - ink.actualBoundingBoxLeft - x, at.left + ink.actualBoundingBoxRight - x];
          const down = [line - ink.actualBoundingBoxAscent - y, line + ink.actualBoundingBoxDescent - y];
          const far = Math.hypot(Math.max(...across.map(Math.abs)), Math.max(...down.map(Math.abs)));
          found.push({ word, room: Math.round((inner - far) * 10) / 10, top: at.top });
        }
      }
      return found;
    });

for (const style of ['proficiency', 'letter', 'both'])
  test(`the words in the middle of the ring stay clear of it (C6, ${style})`, async ({ page }, info) => {
    await allDone(page, style);
    await openGradebook(page);
    await open(page, DONE);
    for (const font of FONTS) {
      await useFont(page, font);
      const words = await wordsInRing(page);
      const said = `${font} font: ${words.map(({ word, room }) => `${word} ${room}`).join(', ')}`;
      info.annotations.push({ type: 'room in the ring, in pixels', description: said });
      expect(words.map(({ word }) => word)).toEqual(['100%', 'Class', 'Average']);
      const [figure, first, second] = words;
      expect(second.top, said).toBeGreaterThan(first.top);
      for (const { room } of [first, second]) expect(room, said).toBeGreaterThan(2);
      // "100%" is the widest figure, at today's size in today's ring: a pixel and a half clear. The wide font is wider
      // than any the app is drawn in, and it can't fit in it at this size.
      if (font !== 'wide') expect(figure.room, said).toBeGreaterThan(1);
    }
  });

/** What an element is filled with and edged with, and the system's own colours beside them. */
const painted = element =>
  element.evaluate(el => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.cssText = 'forced-color-adjust: none; background: Canvas; border: 1px solid ButtonBorder';
    const { backgroundColor: page, borderTopColor: buttonEdge } = getComputedStyle(probe);
    probe.remove();
    const { backgroundColor: fill, outlineColor, outlineStyle, stroke } = getComputedStyle(el);
    return { page, buttonEdge, fill, edge: outlineStyle === 'none' ? 'none' : outlineColor, stroke };
  });

/** Each level that has scores is drawn, no two of them alike. */
const areTold = async (parts, by) => {
  const colours = new Map();
  for (const part of await parts.all()) {
    const { page: behind, [by]: colour } = await painted(part);
    expect(colour).not.toBe(behind);
    colours.set(await part.getAttribute('data-level'), colour);
  }
  expect(colours.size).toBeGreaterThan(1);
  expect(new Set(colours.values()).size).toBe(colours.size);
};

/** Each chart of Score Spread, its parts, and what in it is only a colour. */
const CHARTS = [
  ['Bars', page => panel(page).locator('button[aria-label*=" scored "] [data-level]'), 'fill'],
  ['Donut', page => panel(page).locator('circle[data-level]'), 'stroke'],
  ['Dots', page => panel(page).locator('a[data-level]'), 'fill'],
];

const COUNTS = [
  ['a count of a level', LEVELS, '5 Developing on Communication'],
  ['a count of readers', 'Reading Check', /^\d+ .* at Middle/],
];

/** The middle of an element's words. */
const middleOf = element =>
  element.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const { x, y, width } = range.getBoundingClientRect();
    return { x: x + width / 2, y };
  });

/** Once nothing is moving: the panel slides open, and what is in it goes along. */
const settled = page =>
  page.evaluate(() => Promise.allSettled(document.getAnimations().map(each => each.finished)).then(() => {}));

for (const colorScheme of ['light', 'dark']) {
  const forced = { colorScheme, forcedColors: 'active' };

  for (const [chart, parts, by] of CHARTS)
    test(`in High Contrast the levels in the ${chart} can be told apart (E1 E2 E3, ${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia(forced);
      await openGradebook(page);
      await open(page, POINTS);
      if (chart !== 'Bars') {
        await button(page, 'Score Spread as Bars').click();
        await page.getByRole('menuitemradio', { name: chart, exact: true }).click();
      }
      await expect(parts(page).first()).toBeVisible();
      await areTold(parts(page), by);
    });

  test(`in High Contrast the ring keeps its colours (C6, ${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, forcedColors: 'none' });
    await openGradebook(page);
    await open(page, DONE);
    const parts = panel(page)
      .getByRole('img', { name: /Complete/ })
      .locator('circle');
    const strokes = () => parts.evaluateAll(all => all.map(part => getComputedStyle(part).stroke));
    const before = await strokes();
    // The ring behind, then Complete, Incomplete, Unmarked and Missing: nobody is Excused. In the dark Incomplete and
    // Missing are one red, as in today's ring (shared/tokens.css).
    expect(before).toHaveLength(5);
    expect(new Set(before).size).toBe(colorScheme === 'dark' ? 4 : 5);
    await page.emulateMedia(forced);
    expect(await strokes()).toEqual(before);
    for (const part of await parts.all()) {
      const { stroke, page: behind } = await painted(part);
      expect(stroke).not.toBe(behind);
    }
  });

  for (const [what, work, words] of COUNTS)
    test(`in High Contrast ${what} has an edge, and stays where it was (D1 G2, ${colorScheme})`, async ({
      page,
      browserName,
    }) => {
      test.skip(browserName === 'webkit', NO_HIGH_CONTRAST);
      await page.emulateMedia({ colorScheme, forcedColors: 'none' });
      await withMore(page);
      await open(page, work);
      const count = panel(page).getByRole('button', { name: words }).first();
      expect((await painted(count)).edge).toBe('none');
      await settled(page);
      const before = await middleOf(count);
      await page.emulateMedia(forced);
      const { edge, buttonEdge, page: behind } = await painted(count);
      expect(edge).toBe(buttonEdge);
      expect(edge).not.toBe(behind);
      const after = await middleOf(count);
      expect(after.x).toBeCloseTo(before.x, 0);
      expect(after.y).toBeCloseTo(before.y, 0);
      await count.press('Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(count).toBeFocused();
      await expect(count).toHaveCSS('outline-width', '2px'); // the keyboard's ring, over the edge
    });

  test(`in High Contrast another class’s average shows how full it is (C8, ${colorScheme})`, async ({ page }) => {
    await page.emulateMedia(forced);
    await withMore(page);
    await open(page, LEVELS);
    const track = panel(page).getByText('This Class', { exact: true }).locator('xpath=following-sibling::span[1]');
    const [whole, filled] = [await painted(track), await painted(track.locator('span'))];
    expect(filled.fill).not.toBe(whole.page);
    expect(filled.fill).not.toBe(whole.fill);
  });

  test(`in High Contrast this one is filled among the earlier averages (C9, ${colorScheme})`, async ({ page }) => {
    await page.emulateMedia(forced);
    await openGradebook(page);
    await open(page, LEVELS);
    const dots = panel(page)
      .getByRole('img', { name: /^Earlier in Labs/ })
      .locator('xpath=following-sibling::*[1]')
      .locator('i');
    const [earlier, own] = [await painted(dots.first()), await painted(dots.last())];
    expect(own.fill).not.toBe(own.page);
    expect(own.fill).not.toBe(earlier.fill);
  });
}
