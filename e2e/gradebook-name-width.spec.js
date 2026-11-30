import { test, expect } from '@playwright/test';
import {
  mockAuth,
  seedCourse,
  seedStudents,
  seedAssessments,
  gotoApp,
  TEST_STUDENTS,
  TEST_ASSESSMENT,
} from './helpers.js';

// The Gradebook's names column fits the class's longest name, a dragged
// width is kept across a reload, a double-click goes back to the fit, and
// the arrow keys move the edge.

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const LONG = {
  ...TEST_STUDENTS[0],
  id: 'stu-long',
  firstName: 'Maximiliana',
  preferred: 'Maximiliana',
  lastName: 'Featherstonehaugh',
};

async function open(page, { wide = false, width = 1440, height = 900 } = {}) {
  await page.setViewportSize({ width, height });
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page, [...TEST_STUDENTS, LONG]);
  await seedAssessments(page, [{ ...TEST_ASSESSMENT, title: 'Quiz 1' }]);
  if (wide)
    await page.addInitScript(css => {
      const st = document.createElement('style');
      st.textContent = css;
      document.documentElement.appendChild(st);
    }, WIDE);
  await gotoApp(page, '/gradebook');
  await expect(page.locator('.gb-name-resize-handle')).toBeAttached();
}

const colWidth = page =>
  page.evaluate(() => Math.round(document.querySelector('#gb-rowheads').getBoundingClientRect().width));
// Names cut by their box ("…").
const cutNames = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#gb-rowheads .gb-grid-rowhead-name')]
      .filter(n => n.scrollWidth > n.clientWidth + 1)
      .map(n => n.textContent),
  );

for (const wide of [false, true]) {
  test(`every name shows whole${wide ? ' in the wide font' : ''}`, async ({ page }) => {
    await open(page, { wide });
    expect(await colWidth(page)).toBeGreaterThan(200);
    expect(await cutNames(page)).toEqual([]);
  });
}

test('a short class keeps the usual 200px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await seedAssessments(page, [{ ...TEST_ASSESSMENT, title: 'Quiz 1' }]);
  await gotoApp(page, '/gradebook');
  await expect(page.locator('.gb-name-resize-handle')).toBeAttached();
  expect(await colWidth(page)).toBe(200);
});

test('a dragged width is kept, and a double-click fits again', async ({ page }) => {
  await open(page);
  const fitted = await colWidth(page);
  const h = await page.locator('.gb-name-resize-handle').boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + 300);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2 + 60, h.y + 300, { steps: 4 });
  await page.mouse.up();
  const dragged = await colWidth(page);
  expect(dragged).toBeGreaterThan(fitted + 50);
  // The names, the scores and the header stay lined up with the column.
  const edges = await page.evaluate(() => ({
    names: Math.round(document.querySelector('#gb-rowheads').getBoundingClientRect().right),
    data: Math.round(document.querySelector('#gb-data').getBoundingClientRect().left),
    heads: Math.round(document.querySelector('#gb-colheads').getBoundingClientRect().left),
  }));
  expect(Math.abs(edges.names - edges.data)).toBeLessThanOrEqual(1);
  expect(edges.heads).toBe(edges.data);

  await page.reload();
  await expect(page.locator('.gb-name-resize-handle')).toBeAttached();
  expect(await colWidth(page)).toBe(dragged);

  await page.locator('.gb-name-resize-handle').dblclick();
  expect(await colWidth(page)).toBe(fitted);
  await page.reload();
  await expect(page.locator('.gb-name-resize-handle')).toBeAttached();
  expect(await colWidth(page)).toBe(fitted);
});

test('the arrow keys move the edge', async ({ page }) => {
  await open(page);
  const start = await colWidth(page);
  await page.locator('.gb-name-resize-handle').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await colWidth(page)).toBe(start + 16);
  await expect(page.locator('.gb-name-resize-handle')).toHaveAttribute('aria-valuenow', String(start + 16));
});
