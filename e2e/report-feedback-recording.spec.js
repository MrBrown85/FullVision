/**
 * A returned recording on the Feedback Pages (docs/plans/audio-submissions-plan.md, call 9; slice D1). Demo Mode, Science 8:
 * Priya's two-part recording on Plate Tectonics Presentation prints one line, the teacher's comments with their times and
 * criteria, and the transcript the students sent (never the teacher's own). No link, no picture, no colour. Behind the
 * recordings flag: off, the card is as it was.
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

async function open(page, flag) {
  await page.addInitScript(on => localStorage.setItem('fv-build-recordings', on ? '1' : '0'), flag);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.goto('/reports');
  await page.waitForFunction(
    () => window.ReportFeedback && window.ReportFeedbackRecording && getStudents('sci8').length,
  );
}

// Priya's Plate Tectonics card, as the Feedback Pages draw it.
const card = () => {
  const priya = getStudents('sci8').find(s => s.id === 'st9');
  const item = ReportFeedback.forStudent('sci8', priya).find(i => i.id === 'sci8a5');
  return { item, html: item ? ReportFeedback.cardHtml(item) : '' };
};

test('flag on: the line, the comments at their times, and the students’ transcript', async ({ page }) => {
  await open(page, true);
  await page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem('gb-student-recordings-sci8'));
    const mine = store.items.find(i => i.sid === 'st9');
    mine.rec.transcript = {
      by: 'students',
      lang: 'en',
      lines: [{ at: 3000, part: 'demo-rec-st9-1', text: 'Plates <i>move</i> slowly.' }],
    };
    mine.transcript = { by: 'teacher', lang: 'en', lines: [{ at: 1000, part: 'x', text: 'Made by the teacher.' }] };
    mine.comments[0].text = 'Clear <b>start</b>.';
    localStorage.setItem('gb-student-recordings-sci8', JSON.stringify(store));
  });
  const got = await page.evaluate(card);
  expect(got.item.recording.line).toBe('Recording · 0:22 · 2 Parts');
  expect(got.item.recording.comments.map(c => c.time)).toEqual(['0:06', '0:15']);
  expect(got.item.recording.comments.every(c => c.crit)).toBe(true);
  const box = await page.evaluate(h => {
    const d = document.createElement('div');
    d.innerHTML = h;
    const rec = d.querySelector('.fb-rec');
    return (
      rec && {
        rows: [...rec.children].map(r => r.textContent),
        html: rec.innerHTML,
        inCard: !!d.querySelector('.fb-card .fb-rec'),
      }
    );
  }, got.html);
  expect(box.inCard).toBe(true);
  expect(box.rows).toEqual([
    'Recording · 0:22 · 2 Parts',
    '0:06 Clear <b>start</b>. Presentation',
    '0:15 Good use of your model to show why the rock slips. Critical Analysis',
    'Transcript',
    '0:03 Plates <i>move</i> slowly.',
  ]);
  // Escaped, and nothing a printed page cannot use or the teacher keeps to themselves.
  expect(box.html).not.toMatch(/<(a|img|svg|canvas)\b|href|style=/i);
  expect(box.html).not.toContain('Made by the teacher');
});

test('flag off: the card has no recording on it', async ({ page }) => {
  await open(page, false);
  const got = await page.evaluate(card);
  expect(got.item).toBeTruthy();
  expect('recording' in got.item).toBe(false);
  expect(got.html).not.toContain('fb-rec');
});

test('a piece with no recording is as it was', async ({ page }) => {
  await open(page, true);
  const got = await page.evaluate(() => {
    const priya = getStudents('sci8').find(s => s.id === 'st9');
    const items = ReportFeedback.forStudent('sci8', priya);
    return items.filter(i => 'recording' in i).map(i => i.id);
  });
  expect(got).toEqual(['sci8a5']);
});
