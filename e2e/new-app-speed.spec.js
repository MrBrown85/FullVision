// The rebuild's speed bar (Mac-Build-Plan.md): 1 s to open a page and 0.1 s a click, held on the Gradebook. The times
// are read in the page, the middle of 10 tries, on the plan's class of 30 students and 60 assessments: Demo Mode's own,
// filled up with copies of its first students and assessments, marks and all.
//
// The bar is for a teacher's computer, and fails a run on one. GitHub's shared machines are several times slower and
// uneven (a typed mark: 27 ms on a 2026 Mac, 130 and 180 ms there), so there the times go to the run's summary and
// nothing fails on them, as the Speed workflow does for today's app (e2e-perf/speed.spec.js).
import { appendFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { chooseCell } from './new-grader.js';

// A kept copy would answer for the server on every try after the first.
test.use({ serviceWorkers: 'block' });

const TRIES = 10;
const grid = page => page.getByRole('grid', { name: 'Scores' });
const middle = times => {
  const sorted = [...times].sort((a, b) => a - b);
  return (sorted[TRIES / 2 - 1] + sorted[TRIES / 2]) / 2;
};
const held = (what, times, most) => {
  const ms = middle(times);
  const line = `${what} in ${ms.toFixed(0)} ms (the bar: ${most})`;
  console.log(line);
  if (!process.env.CI) expect(ms).toBeLessThan(most);
  else if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`);
};

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
    const copy = each => ({ ...each, id: each.id + '-copy' });
    const students = read('gb-students-sci8');
    const work = read('gb-assessments-sci8');
    const marks = read('gb-scores-sci8');
    // One is a draft, which the Gradebook leaves out.
    const moreWork = work.slice(0, 61 - work.length);
    const copied = new Set(moreWork.map(({ id }) => id));
    for (const [id, own] of Object.entries(marks)) {
      const more = own.filter(({ assessmentId }) => copied.has(assessmentId));
      marks[id] = [...own, ...more.map(mark => ({ ...copy(mark), assessmentId: mark.assessmentId + '-copy' }))];
    }
    const moreStudents = students.slice(0, 30 - students.length);
    for (const { id } of moreStudents)
      marks[id + '-copy'] = marks[id].map(mark => ({ ...mark, id: mark.id + '-' + id }));
    write('gb-students-sci8', [...students, ...moreStudents.map(copy)]);
    write('gb-assessments-sci8', [...work, ...moreWork.map(copy)]);
    write('gb-scores-sci8', marks);
  });
  await page.goto(NEW_APP + '/gradebook');
  // The two rows of titles and the column of names are counted too.
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '32');
  await expect(grid(page)).toHaveAttribute('aria-colcount', '61');
});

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
  held('Gradebook opened', times, 1000);
});

test('a typed mark is in its cell in under 0.1 s', async ({ page }) => {
  const column = await grid(page)
    .getByRole('columnheader')
    .evaluateAll(titles => titles.findIndex(title => /Quick Check/.test(title.innerText)));
  const cell = row => page.locator(`[data-row="${row}"][data-column="${column}"]`);
  await chooseCell(cell(0));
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
  held('Typed mark shown', times, 100);
});

/** Watches what a press costs: the longest the page was held up, how often it drew the words under `watch` again, and how
    far anything moved that the press did not ask to. */
const watchPress = (page, watch) =>
  page.evaluate(words => {
    window.__held = [];
    window.__drew = [];
    new PerformanceObserver(list => window.__held.push(...list.getEntries().map(({ duration }) => duration))).observe({
      type: 'longtask',
    });
    const look = () => {
      const now = document.body.innerText.match(new RegExp(words))?.[0] ?? '';
      if (window.__drew.at(-1) !== now) window.__drew.push(now);
    };
    look();
    new MutationObserver(look).observe(document.body, { childList: true, subtree: true, characterData: true });
  }, watch);

test('a part switched on in Print Reports shows in under 0.2 s, and counts the class once', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(NEW_APP + '/reports?tab=progress');
  const line = page.getByText(/sheets? for the class/);
  await expect(line).toBeVisible();
  const part = page.getByRole('switch', { name: 'Rubrics', exact: true });
  const times = [];
  for (let i = 0; i < TRIES; i++) {
    // Every report is measured before the next press.
    await page.waitForTimeout(1500);
    await part.evaluate(at => {
      window.__took = null;
      at.addEventListener(
        'click',
        ({ timeStamp }) =>
          requestAnimationFrame(() => setTimeout(() => (window.__took = performance.now() - timeStamp))),
        { once: true },
      );
    });
    if (i === 0) await watchPress(page, '\\d+ sheets? for the class');
    await part.press('Space');
    times.push(await (await page.waitForFunction(() => window.__took)).jsonValue());
    if (i > 0) continue;
    await page.waitForTimeout(3000);
    const { held: tasks, drew } = await page.evaluate(() => ({ held: window.__held, drew: window.__drew }));
    console.log(
      `Held up ${tasks.length} times, ${Math.round(Math.max(0, ...tasks))} ms at most; counts: ${drew.join(', ')}`,
    );
    // As it was, with the one on screen done, and with everyone done.
    expect(drew.length).toBeLessThanOrEqual(3);
  }
  held('Part switched on', times, 200);
});
