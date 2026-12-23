// The rebuild's speed bar (Mac-Build-Plan.md): 1 s to open a page and 0.1 s a click, held on the Gradebook. The times
// are read in the page, the middle of 10 tries, on Demo Mode's own class: 27 students, about 50 assessments.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';

// A kept copy would answer for the server on every try after the first.
test.use({ serviceWorkers: 'block' });

const TRIES = 10;
const grid = page => page.getByRole('grid', { name: 'Scores' });
const middle = times => {
  const sorted = [...times].sort((a, b) => a - b);
  return (sorted[TRIES / 2 - 1] + sorted[TRIES / 2]) / 2;
};

test.beforeEach(({ page }) => page.goto(NEW_APP + '/login.html?demo=1'));

test('the Gradebook opens in under 1 s', async ({ page }) => {
  // performance.now() counts from the start of this page's navigation. The second frame is after the grid is painted.
  await page.addInitScript(() => {
    const seen = new MutationObserver(() => {
      if (!document.querySelector('[role=gridcell]')) return;
      seen.disconnect();
      requestAnimationFrame(() => requestAnimationFrame(() => (window.__drawn = performance.now())));
    });
    seen.observe(document, { childList: true, subtree: true });
  });
  const times = [];
  for (let i = 0; i < TRIES; i++) {
    await page.goto(NEW_APP + '/gradebook');
    times.push(await (await page.waitForFunction(() => window.__drawn)).jsonValue());
  }
  console.log(`Gradebook opened in ${middle(times).toFixed(0)} ms`);
  expect(middle(times)).toBeLessThan(1000);
});

test('a typed mark is in its cell in under 0.1 s', async ({ page }) => {
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
  const column = await grid(page)
    .getByRole('columnheader')
    .evaluateAll(titles => titles.findIndex(title => /Quick Check/.test(title.innerText)));
  const cell = row => page.locator(`[data-row="${row}"][data-column="${column}"]`);
  await cell(0).click();
  const times = [];
  for (let row = 0; row < TRIES; row++) {
    const mark = (await cell(row).innerText()).startsWith('3') ? '2' : '3';
    await page.keyboard.press(mark);
    await expect(cell(row).getByRole('textbox').or(cell(row).getByRole('spinbutton'))).toHaveValue(mark);
    // From Return to the frame after the one that shows the mark in place of the box.
    await cell(row).evaluate((at, want) => {
      window.__took = null;
      const enter = ({ timeStamp }) => {
        const look = () => {
          if (at.querySelector('input') || !at.textContent.startsWith(want)) return requestAnimationFrame(look);
          requestAnimationFrame(() => (window.__took = performance.now() - timeStamp));
        };
        requestAnimationFrame(look);
      };
      window.addEventListener('keydown', enter, { capture: true, once: true });
    }, mark);
    await page.keyboard.press('Enter');
    times.push(await (await page.waitForFunction(() => window.__took)).jsonValue());
  }
  console.log(`Typed mark shown in ${middle(times).toFixed(0)} ms`);
  expect(middle(times)).toBeLessThan(100);
});
