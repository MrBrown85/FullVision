// One of a pair has a line of her own beside the pair's Overall Comment, under her name in the Grader. She goes home with
// the pair's comment and then hers, and her partner with the pair's (Colin, Dec 29, 2026: "Yes, keep both";
// docs/decisions/2026-12-29-a-comment-for-one-student-stays-theirs.md). Everything is read back from the database.
import { cell, comment, grader } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';
import { openUsualNext } from './usual-class.js';
import { IS_NEW } from './where.js';

test.skip(!IS_NEW, 'the old layer keeps no line beside a group’s Overall Comment');
test.afterEach(({ database }) => openUsualNext(database));

const WORK = 'Bridge in Pairs';
// Names no other class here has.
const NAMES = { Ana: 'Ana Birch', Bo: 'Bo Cypress' };
const line = (page, who) => grader(page).getByRole('textbox', { name: `${NAMES[who]} Only` });
const both = (...paragraphs) => paragraphs.join('\n\n');

/** A class of its own, the two in a pair, and what each has stored: a score and an Overall Comment. */
async function openPair(page, database) {
  const course = await database.call('create_course', {
    p_name: `Lines ${Date.now().toString(36)}`,
    p_grade_level: '8',
  });
  const work = await database.call('create_assessment', {
    ...{ p_course_id: course, p_title: WORK, p_score_mode: 'points', p_max_points: 20 },
  });
  const places = {};
  for (const [first, name] of Object.entries(NAMES)) {
    const who = { p_course_id: course, p_first_name: first, p_last_name: name.split(' ')[1] };
    places[first] = (await database.call('create_student_and_enroll', who)).enrollment_id;
  }
  await database.call('save_collab', { p_id: work, p_mode: 'pairs', p_config: { pairs: [[places.Ana, places.Bo]] } });
  await page.goto('/gradebook');
  await page.getByRole('combobox', { name: 'Select course' }).selectOption(course);
  await openGrader(page);
  return async () => {
    const stored = Object.values(places).map(async place => {
      const [mark] = await database.rows('score', { enrollment_id: place, assessment_id: work });
      return [mark?.value == null ? null : Number(mark.value), mark?.comment || null];
    });
    return Promise.all(stored);
  };
}

async function openGrader(page) {
  await (await cell(page, NAMES.Ana, WORK)).click();
  await expect(grader(page)).toBeVisible();
}

test('a line for one of a pair is stored after the pair’s comment on her mark alone, and each is changed without the other', async ({
  page,
  database,
}, info) => {
  const marks = await openPair(page, database);
  await grader(page)
    .getByRole('textbox', { name: /^Score, out of/ })
    .fill('15');
  await comment(page).fill('Your bridge held the most.');
  await line(page, 'Ana').fill('See me about your plan.');
  await line(page, 'Ana').blur();
  await expect.poll(marks).toEqual([
    [15, both('Your bridge held the most.', 'See me about your plan.')],
    [15, 'Your bridge held the most.'],
  ]);
  // A picture for whoever ran it, once the page has stopped moving.
  await page.waitForFunction(() => document.getAnimations().every(each => each.playState !== 'running'));
  await page.screenshot({ path: info.outputPath('own-comment.png') });

  // Each box has its own words once the page is loaded again, and saves its own.
  await page.reload();
  await openGrader(page);
  await expect(comment(page)).toHaveValue('Your bridge held the most.');
  await expect(line(page, 'Ana')).toHaveValue('See me about your plan.');
  await expect(line(page, 'Bo')).toHaveValue('');
  await comment(page).fill('Strong triangles, both.');
  await line(page, 'Ana').fill('Come at lunch.\n\nBring the plan.');
  await line(page, 'Ana').blur();
  const last = [
    [15, both('Strong triangles, both.', 'Come at lunch.', 'Bring the plan.')],
    [15, 'Strong triangles, both.'],
  ];
  await expect.poll(marks).toEqual(last);
  await line(page, 'Ana').fill('');
  await line(page, 'Ana').blur();
  await expect.poll(marks).toEqual([last[1], last[1]]);
});
