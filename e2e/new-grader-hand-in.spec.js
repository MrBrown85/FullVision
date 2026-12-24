// Work the teacher puts in for a student, or takes back out, in the new Grader. Demo Mode's made-up class.
import { expect, test } from '@playwright/test';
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
  await side(page)
    .getByLabel('Choose Files')
    .setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') });
  await expect(side(page)).toContainText('That file couldn');
  await side(page).getByLabel('Choose Files').setInputFiles([PHOTO, PHOTO]);
  await expect(side(page).getByRole('figure')).toHaveCount(2);
  await expect(grader(page).getByRole('button', { name: /^Added by you .+ · 2 photos$/ })).toBeVisible();
  // Nobody else's.
  await step(page, 'Previous').click();
  await step(page, 'Next').click();
  await expect(side(page).getByRole('figure')).toHaveCount(2);
  expect((await saved(page, NOOR, LAB)).scores.length).toBeGreaterThan(0);
});
