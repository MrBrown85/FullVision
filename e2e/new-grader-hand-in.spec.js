// Work the teacher puts in for a student, or takes back out, in the new Grader. Demo Mode's made-up class.
import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { test } from './new-app-files.js';
import { openDemo } from './new-app-demo.js';
import { grader, NOOR, openGradebook, openGrader, saved, step } from './new-grader.js';

const LAB = 'Cell Microscope Lab';
const ETHAN = 'Ethan Dubois';
const PHOTO = 'assets/sample-work/cell-lab-cece-1.jpg';
const side = page => grader(page).getByRole('region', { name: 'Student Work' });
const more = async (page, name) => {
  await grader(page).getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name }).click();
};

/** How many pages are kept as handed in, null for nothing. */
const sent = (page, who) =>
  page.evaluate(name => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const { id } = read('gb-students-sci8').find(each => `${each.firstName} ${each.lastName}` === name);
    const { id: lab } = read('gb-assessments-sci8').find(each => each.title === 'Cell Microscope Lab');
    const { submissions } = read('gb-student-work-sci8');
    const mine = submissions.find(each => each.enrollment_id === id && each.assessment_id === lab);
    return mine ? mine.files.length : null;
  }, who);

/** Turns the students' page and Send Work on, and takes Ethan's levels on the lab off, all but one. */
function withWork() {
  const read = key => JSON.parse(localStorage.getItem(key));
  const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  keep('gb-courseconfig-sci8', { ...read('gb-courseconfig-sci8'), student_page_enabled: true });
  const work = read('gb-student-work-sci8');
  keep('gb-student-work-sci8', { ...work, course: { ...work.course, send_work: true } });
  const { id } = read('gb-students-sci8').find(each => each.lastName === 'Dubois');
  const lab = read('gb-assessments-sci8').find(each => each.title === 'Cell Microscope Lab').id;
  const scores = read('gb-scores-sci8');
  const [first] = scores[id].filter(each => each.assessmentId === lab);
  scores[id] = [...scores[id].filter(each => each.assessmentId !== lab), { ...first, score: 4 }];
  keep('gb-scores-sci8', scores);
}

test('Unsubmit asks and keeps the grade; a file goes in for that student; Set To fills only the empty rows, and undoes (B18 B19 B20 F10 F11 F13 F14)', async ({
  page,
}) => {
  await openDemo(page);
  await openGradebook(page, withWork);
  await openGrader(page, ETHAN, LAB);
  await page.setViewportSize({ width: 1440, height: 900 });
  const before = await saved(page, ETHAN, LAB);
  expect(before.scores).toEqual([4]);

  const ask = page.getByRole('alertdialog', { name: 'Unsubmit Ethan’s Work?' });
  await more(page, 'Unsubmit');
  await ask.getByRole('button', { name: 'Keep It' }).click();
  await expect(side(page)).toContainText('Handed in on paper.');
  await more(page, 'Unsubmit');
  await ask.getByRole('button', { name: 'Unsubmit' }).click();
  await expect(side(page).getByRole('heading', { name: 'Add Work for Ethan' })).toBeVisible();
  expect(await saved(page, ETHAN, LAB)).toEqual(before);

  await side(page).getByRole('button', { name: 'Set Ethan To' }).click();
  await page.getByRole('menuitem', { name: 'Proficient' }).click();
  await expect(side(page)).toContainText('Handed in on paper.');
  const set = (await saved(page, ETHAN, LAB)).scores;
  expect(set.length).toBeGreaterThan(1);
  expect(set.filter(score => score !== 4).every(score => score === 3)).toBe(true);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await saved(page, ETHAN, LAB)).scores).toEqual([4]);
  await expect(side(page)).toContainText('Handed in on paper.');

  await more(page, 'Unsubmit');
  await ask.getByRole('button', { name: 'Unsubmit' }).click();
  // One it can't take keeps out the good one chosen with it, and is said on this student alone.
  const text = { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') };
  const photo = { name: 'a.jpg', mimeType: 'image/jpeg', buffer: readFileSync(PHOTO) };
  await side(page).getByLabel('Choose Files').setInputFiles([photo, text]);
  await expect(side(page)).toContainText('That file couldn');
  await expect(side(page).getByLabel('Choose Files')).toBeEnabled();
  expect(await sent(page, ETHAN)).toBe(null);
  await step(page, 'Next').click();
  await expect(side(page)).not.toContainText('That file couldn');
  await step(page, 'Previous').click();
  await expect(side(page)).not.toContainText('That file couldn');
  // While they go in, the button is off.
  await page.evaluate(() => {
    const { prepare } = window.PhotoShrink;
    const held = new Promise(go => (window.__go = go));
    window.PhotoShrink.prepare = async (...asked) => (await held, prepare(...asked));
  });
  await side(page).getByLabel('Choose Files').setInputFiles([PHOTO, PHOTO]);
  await expect(side(page).getByLabel('Adding…')).toBeDisabled();
  await page.evaluate(() => window.__go());
  await expect(side(page).getByRole('figure')).toHaveCount(2);
  expect(await sent(page, ETHAN)).toBe(2);
  await expect(grader(page).getByRole('button', { name: /^Added by you .+ · 2 photos$/ })).toBeVisible();
  // Nobody else's.
  await step(page, 'Previous').click();
  await step(page, 'Next').click();
  await expect(side(page).getByRole('figure')).toHaveCount(2);
  expect((await saved(page, NOOR, LAB)).scores.length).toBeGreaterThan(0);
});
