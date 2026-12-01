import { test, expect } from '@playwright/test';
import { mockAuth, seedCourse, seedStudents, gotoApp, TEST_COURSE } from './helpers.js';

// Sentry, Dec 1 2026: "e.target.closest is not a function" in assign-drag-events.js.
// Dragging selected text gives a drag event whose target is a Text node, which has no closest().
const ASSESSMENT = {
  id: 'assess-dragtext',
  title: 'Dragged Words Lab',
  date: '2026-03-21',
  type: 'summative',
  tagIds: ['QAP'],
  scoreMode: '',
  maxPoints: 0,
  weight: 1,
  collaboration: 'individual',
  created: new Date('2026-03-21').toISOString(),
};

test('dragging selected text on Assignments throws nothing and moves nothing', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await page.addInitScript(
    ({ assessment, cid }) => {
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify([assessment]));
    },
    { assessment: ASSESSMENT, cid: TEST_COURSE.id },
  );
  await gotoApp(page, '/assignments');
  const title = page.locator('#ac-assess-dragtext .assess-title');
  await expect(title).toBeVisible();
  const before = await page.locator('.assess-card').evaluateAll(els => els.map(e => e.id));

  const prevented = await title.evaluate(el => {
    var text = el.firstChild;
    while (text && text.nodeType !== 3) text = text.firstChild;
    var out = [];
    ['dragstart', 'dragenter', 'dragover', 'dragleave', 'drop', 'dragend'].forEach(function (type) {
      var ev = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() });
      text.dispatchEvent(ev);
      out.push(ev.defaultPrevented);
    });
    var over = new MouseEvent('mouseover', { bubbles: true });
    var out2 = new MouseEvent('mouseout', { bubbles: true });
    text.dispatchEvent(over);
    text.dispatchEvent(out2);
    return out;
  });
  // The text drag is not cancelled (dragstart), and the list is as it was.
  expect(prevented[0]).toBe(false);
  expect(await page.locator('.assess-card').evaluateAll(els => els.map(e => e.id))).toEqual(before);
  expect(errors).toEqual([]);
});
