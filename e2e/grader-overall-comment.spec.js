/**
 * The grader's Overall Comment (Colin, Nov 30 2026, from the quad review):
 * one line at rest, as tall as an input, so the rubric's scroll area has the
 * height back. With text it shows the whole of it up to 72 px, then
 * scrolls; it keeps that height while it holds text. Typing sets the height
 * at once, a line at a time, and never jumps the text; a change of focus
 * glides in the grader's 180 ms ease-out, or not at all under reduced
 * motion. The grade and the Return buttons under it never move or clip. At
 * 1366x657 and 1280x720, in the page font and a wide one. Demo Mode.
 */
import { test, expect } from '@playwright/test';
import { useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

const LAB = 'sci8a1'; // Cell Microscope Lab: an Advanced rubric, with sample work
const MAX = 72;

async function openGrader(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments(getActiveCourse()).some(a => a.id === 'sci8a1'));
  const sid = await page.evaluate(() => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
    return sortStudents(getStudents(cid), 'lastName')[0].id;
  });
  await page.evaluate(r => window.Router.navigate(r), '/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + LAB + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toHaveClass(/has-work/);
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  return dialog;
}

// The box, the rubric's scroll area and the foot's row, as they stand once nothing is moving.
async function measure(dialog) {
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  return dialog.evaluate(d => {
    const r = el => {
      const b = el.getBoundingClientRect();
      return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) };
    };
    const note = d.querySelector('.grader-foot-comment textarea');
    return {
      note: note.getBoundingClientRect().height,
      noteScrolls: note.scrollHeight > note.clientHeight + 1,
      noteTop: note.scrollTop,
      control: parseFloat(getComputedStyle(d).getPropertyValue('--control-h')),
      input: d.querySelector('.grader-foot .grader-return button').getBoundingClientRect().height,
      scroll: r(d.querySelector('.grader-scroll')),
      line: r(d.querySelector('.grader-foot-line')),
      next: r(d.querySelector('.grader-return')),
      grade: r(d.querySelector('.grader-foot-line .grader-grade')),
      dialog: r(d),
    };
  });
}

for (const [width, height] of [
  [1366, 657],
  [1280, 720],
]) {
  for (const font of ['page', 'wide']) {
    test(`the Overall Comment is one line at rest and grows to its text, ${width}x${height}, ${font} font`, async ({
      page,
    }) => {
      // About 25 typed chunks, each measured: GitHub's runners need more than the default 30 s.
      test.setTimeout(90000);
      await page.setViewportSize({ width, height });
      const dialog = await openGrader(page);
      await useFont(page, font);
      const note = dialog.locator('.grader-foot-comment textarea');
      await note.fill('');
      await note.blur();

      // At rest: one line, the height of an input, and the rubric's scroll area has the rest.
      const rest = await measure(dialog);
      expect(Math.abs(rest.note - rest.control)).toBeLessThan(0.5);
      expect(Math.abs(rest.note - rest.input)).toBeLessThan(0.5);
      // The old box was 72 px; the scroll area gains all but the one line back.
      expect(rest.scroll.height).toBeGreaterThan(0);
      for (const box of [rest.line, rest.next, rest.grade]) expect(box.bottom).toBeLessThanOrEqual(rest.dialog.bottom);
      await expect(dialog.locator('.grader-return button').first()).toBeInViewport({ ratio: 1 });

      // Focused and empty, it is still one line: it grows to its text, and there is none.
      await note.focus();
      const focused = await measure(dialog);
      expect(Math.abs(focused.note - rest.note)).toBeLessThan(0.5);

      // Typing: the height is set at once a line at a time, never shrinks, never passes the
      // max, and the text never scrolls inside the box until the box is at the max.
      const words = 'The hypothesis is clear and the trials are fair, but the table needs units. '.repeat(4);
      const seen = [];
      for (const chunk of words.match(/.{1,12}/g)) {
        // Typed as one input per chunk, as a fast typist or a paste gives it.
        await page.keyboard.insertText(chunk);
        const m = await dialog.evaluate(d => {
          const t = d.querySelector('.grader-foot-comment textarea');
          return { h: t.getBoundingClientRect().height, top: t.scrollTop, full: t.scrollHeight <= t.clientHeight + 1 };
        });
        seen.push(m);
      }
      for (let i = 1; i < seen.length; i++) expect(seen[i].h).toBeGreaterThanOrEqual(seen[i - 1].h - 0.5);
      for (const m of seen) {
        expect(m.h).toBeLessThanOrEqual(MAX + 0.5);
        if (m.h < MAX - 0.5) {
          expect(m.top).toBe(0);
          expect(m.full).toBe(true);
        }
      }
      const typed = await measure(dialog);
      expect(Math.abs(typed.note - MAX)).toBeLessThan(0.5);
      expect(typed.noteScrolls).toBe(true);
      // The foot grew up into the scroll area: the grade and the Return buttons did not move or clip.
      expect(typed.line).toEqual(rest.line);
      expect(typed.next.bottom).toBe(rest.next.bottom);
      expect(typed.grade.bottom).toBe(rest.grade.bottom);
      expect(rest.scroll.height - typed.scroll.height).toBe(Math.round(MAX - rest.control));
      await expect(dialog.locator('.grader-return button').first()).toBeInViewport({ ratio: 1 });

      // Holding text, it stays grown when it loses focus.
      await note.blur();
      const blurred = await measure(dialog);
      expect(Math.abs(blurred.note - MAX)).toBeLessThan(0.5);

      // A short comment shows whole, at its own height: two lines, not the max.
      await note.fill('Clear question.\nUnits on the table.');
      await note.blur();
      const two = await measure(dialog);
      expect(two.note).toBeGreaterThan(rest.note + 0.5);
      expect(two.note).toBeLessThan(MAX - 0.5);
      expect(two.noteScrolls).toBe(false);
      expect(two.line).toEqual(rest.line);

      // Emptied and left, it is one line again.
      await note.fill('');
      await note.blur();
      expect(Math.abs((await measure(dialog)).note - rest.note)).toBeLessThan(0.5);
    });
  }
}

test('an Overall Comment already written shows whole when the grader opens', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  let dialog = await openGrader(page);
  const note = dialog.locator('.grader-foot-comment textarea');
  await note.fill('Clear question.\nUnits on the table.\nA fair test.');
  await note.blur();
  await page.keyboard.press('Escape');
  await expect(page.locator('#grader-overlay .grader-dialog')).toHaveCount(0);
  const sid = await page.evaluate(() => sortStudents(getStudents(getActiveCourse()), 'lastName')[0].id);
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + LAB + '"]');
  await cell.click();
  dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toHaveClass(/has-work/);
  const m = await measure(dialog);
  await expect(dialog.locator('.grader-foot-comment textarea')).toHaveValue(/A fair test\./);
  expect(m.note).toBeGreaterThan(m.control + 0.5);
  expect(m.note).toBeLessThanOrEqual(MAX + 0.5);
  expect(m.noteScrolls).toBe(false);
});

test('the Overall Comment glides in 180 ms, ease-out; under reduced motion it does not glide', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  const dialog = await openGrader(page);
  const transition = () =>
    dialog.locator('.grader-foot-comment textarea').evaluate(t => {
      const cs = getComputedStyle(t);
      const parts = v => v.split(/,(?![^(]*\))/).map(x => x.trim());
      const props = parts(cs.transitionProperty);
      const i = props.indexOf('height');
      return i < 0 ? null : { d: parts(cs.transitionDuration)[i], f: parts(cs.transitionTimingFunction)[i] };
    });
  // The token as the browser resolves it: a build's stylesheet may write the same curve another way (.25 for 0.25).
  const ease = await dialog.evaluate(d => {
    const probe = d.appendChild(document.createElement('i'));
    probe.style.transitionTimingFunction = 'var(--ease-out)';
    const curve = getComputedStyle(probe).transitionTimingFunction;
    probe.remove();
    return curve;
  });
  expect(await transition()).toEqual({ d: '0.18s', f: ease });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reduced = await transition();
  expect(reduced === null || parseFloat(reduced.d) <= 0.001).toBe(true);
});
