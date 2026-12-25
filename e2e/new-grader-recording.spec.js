// A recording in the new Grader: played, commented on at a moment, and sent as a link. Demo Mode's short samples.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { NO_WORKER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { card, grader, level, nameShown, openGradebook, openGrader, step } from './new-grader.js';

const [PRIYA, LIAM, PIECE] = ['Priya Kaur', 'Liam Chen', 'Plate Tectonics Presentation'];
const [ANALYSIS, PRESENT] = ['Critical Analysis', 'Presentation'];
const side = page => grader(page).getByRole('region', { name: 'Student Work' });
const press = (page, name) => side(page).getByRole('button', { name, exact: true });
const line = (page, time) =>
  side(page)
    .locator('[data-moment]')
    .filter({ has: page.getByText(time, { exact: true }) });

test.use(NO_WORKER);
test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

/** The comments kept on one student's recording. */
const kept = (page, last) =>
  page.evaluate(name => {
    const { id } = JSON.parse(localStorage.getItem('gb-students-sci8')).find(each => each.lastName === name);
    const { items } = JSON.parse(localStorage.getItem('gb-student-recordings-sci8'));
    return items.find(each => each.sid === id && each.aid === 'sci8a5').comments.map(({ at, text }) => [at, text]);
  }, last);
/** Where it is, in seconds. */
const at = async page => {
  const [, minutes, seconds] = /(\d+):(\d\d) \//.exec(await side(page).innerText());
  return Number(minutes) * 60 + Number(seconds);
};

const open = async (page, who) => {
  await openDemo(page);
  await openGradebook(page);
  await openGrader(page, who, PIECE);
  await page.setViewportSize({ width: 1440, height: 900 });
};

test('it plays, and a comment or a level is kept at its moment, and nobody else’s (J1 J7 J8 J21–J28 J30)', async ({
  page,
}) => {
  await open(page, PRIYA);
  await expect(grader(page).getByRole('button', { name: /^Recording · 0:22 · 2 Parts · / })).toBeVisible();
  const had = await kept(page, 'Kaur');

  await page.keyboard.press(' ');
  await expect(press(page, 'Pause')).toBeVisible();
  await expect.poll(() => at(page)).toBeGreaterThan(0);
  // A level picked as it plays marks its moment on the criterion.
  await level(page, ANALYSIS, 'Proficient').click();
  await expect(card(page, ANALYSIS).getByRole('button', { name: /^Play the recording at 0:0/ })).toBeVisible();
  await press(page, 'Pause').click();
  await side(page)
    .getByRole('button', { name: /The Boundaries/ })
    .click();
  await expect.poll(() => at(page)).toBeGreaterThanOrEqual(11);
  await press(page, 'Pause').click();

  // Escape makes none. Then one, with its criterion, saved a moment after the last key.
  const start = had.length + 1;
  await expect.poll(async () => (await kept(page, 'Kaur')).length).toBe(start);
  await page.keyboard.press('c');
  const criteria = page.getByRole('listbox', { name: 'Tag a Criterion' });
  await expect(criteria).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(criteria).toHaveCount(0);
  expect((await kept(page, 'Kaur')).length).toBe(start);
  await page.keyboard.press('c');
  await criteria.getByRole('option', { name: PRESENT }).click();
  await page.keyboard.type('Say <b>why</b> 1, 2');
  await expect.poll(async () => (await kept(page, 'Kaur')).map(([, text]) => text)).toContain('Say <b>why</b> 1, 2');
  expect(had.every(([, text]) => text)).toBe(true);

  await line(page, '0:06')
    .getByRole('button', { name: /^Delete/ })
    .click();
  await expect.poll(async () => (await kept(page, 'Kaur')).map(([time]) => time)).not.toContain(6000);
  expect(await kept(page, 'Chen')).toEqual([]);
});

test('a link opens in a tab of its own, and takes a comment at a time typed in (J32 J33)', async ({ page }) => {
  await open(page, LIAM);
  await expect(side(page).getByRole('link', { name: 'Open in a New Tab' })).toHaveAttribute(
    'href',
    'https://example.org/liam-plate-model',
  );
  await side(page).getByRole('textbox', { name: 'At', exact: true }).fill('two');
  await side(page).getByRole('textbox', { name: 'Comment', exact: true }).fill('Louder here.');
  await press(page, 'Add').click();
  await expect(side(page).getByRole('alert')).toHaveText('Type a time like 2:14.');
  await side(page).getByRole('textbox', { name: 'At', exact: true }).fill('2:14');
  await press(page, 'Add').click();
  await expect.poll(() => kept(page, 'Chen')).toEqual([[134_000, 'Louder here.']]);
});

/** In place of the worker that writes the words out: the model isn't in a test. */
const WORDS = `self.onmessage = async ({ data: { type, id } }) => {
  if (type === 'prepare') self.postMessage({ type: 'ready' });
  await new Promise(done => setTimeout(done, 700));
  if (type === 'segment') self.postMessage({ type: 'chunks', id, chunks: [
    { s: 0, e: 3, text: 'Plates move slowly.' },
    { s: 4, e: 7, text: 'They meet at boundaries.' },
  ] });
};`;

test('a transcript made here is kept for the student it was begun for, for the teacher alone, and takes a comment (K2 K3 K7 K9 K12)', async ({
  page,
}) => {
  const model = readFileSync(resolve(__dirname, '../scripts/transcribe-model.json'), 'utf8');
  await page.route('**/shared/transcribe-worker.js', to => to.fulfill({ contentType: 'text/javascript', body: WORDS }));
  await page.route('**/models/transcribe/**', to => to.fulfill({ contentType: 'application/json', body: model }));
  const made = () =>
    page.evaluate(() => {
      const { items } = JSON.parse(localStorage.getItem('gb-student-recordings-sci8'));
      const mine = items.filter(each => each.transcript);
      return mine.map(({ aid, sid, transcript, rec }) => [aid, sid, transcript.by, rec.transcript]);
    });
  await open(page, PRIYA);
  await press(page, 'Transcript').click();
  let letGo;
  const sound = new Promise(go => (letGo = go));
  await page.route('**/sample-audio/**', async to => (await sound, to.continue()));
  await press(page, 'Make a Transcript Here').click();
  await expect(side(page).getByRole('progressbar', { name: 'Transcript Progress' })).toBeVisible();
  // Stop is quiet, and keeps nothing, though it is pressed before the sound has come.
  await press(page, 'Stop').click();
  letGo();
  await expect(side(page).getByRole('progressbar')).toHaveCount(0);
  await expect(side(page).getByRole('alert')).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(await made()).toEqual([]);
  await press(page, 'Make a Transcript Here').click();
  await expect(side(page).getByRole('progressbar', { name: 'Transcript Progress' })).toBeVisible();
  await step(page, 'Next').click();
  await expect(nameShown(page)).not.toHaveText(PRIYA);
  await expect.poll(made).toEqual([['sci8a5', 'st9', 'teacher', null]]);
  await step(page, 'Previous').click();
  await expect(side(page)).toContainText('Made on Your Computer · Not Checked by the Students');
  await expect(side(page)).toContainText('You Only');

  const comment = press(page, 'Comment on These Words');
  await expect(comment).toBeDisabled();
  await side(page)
    .getByRole('button', { name: /They meet at boundaries/ })
    .first()
    .click();
  await press(page, 'Pause').click();
  await comment.click();
  await page.getByRole('option', { name: 'No Criterion' }).click();
  await page.keyboard.type('Which three?');
  await expect.poll(() => kept(page, 'Kaur')).toContainEqual([4000, 'Which three?']);
});

/** Priya's recording had comments, and has its second part done over. */
function doneOver() {
  const read = key => JSON.parse(localStorage.getItem(key));
  const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  keep('gb-courseconfig-sci8', { ...read('gb-courseconfig-sci8'), student_page_enabled: true });
  const work = read('gb-student-work-sci8');
  const sent = work.submissions.find(each => each.enrollment_id === 'st9' && each.files?.length);
  const first = { ...sent, id: 'plates-1', assessment_id: 'sci8a5', version: 1 };
  const submissions = [...work.submissions, first];
  keep('gb-student-work-sci8', { ...work, submissions, course: { ...work.course, send_work: true } });
  const store = read('gb-student-recordings-sci8');
  const mine = store.items.find(each => each.sid === 'st9' && each.aid === 'sci8a5');
  const [one, two] = mine.rec.parts;
  mine.rec.first = { parts: [one, { ...two, id: 'old-take' }] };
  mine.comments = [2000, 15_000].map((at, i) => ({ id: `c${i}`, at, crit: null, text: ['Slow down.', 'Why?'][i] }));
  keep('gb-student-recordings-sci8', store);
}

test('sent again, it opens on the new one, with what changed, the comments moved once and the first levels outlined (J35–J38)', async ({
  page,
}) => {
  await openDemo(page);
  await openGradebook(page, doneOver);
  await openGrader(page, PRIYA, PIECE);
  await page.setViewportSize({ width: 1440, height: 900 });
  const box = page.getByRole('dialog', { name: 'Return for Revision' });
  await grader(page).locator('footer').getByRole('button', { name: 'Return for Revision' }).click();
  await box.getByLabel('What to Fix').fill('Say why.');
  await box.getByRole('button', { name: 'Return for Revision' }).click();
  await expect(box).toHaveCount(0);
  const was = await card(page, ANALYSIS).locator('[data-level] button').first().innerText();
  const isSent = await page.evaluate(() => {
    const [file] = window.getStudentSubmission('sci8', 'st9', 'sci8a5').files;
    return window.sendStudentRevision('sci8', 'st9', 'sci8a5', [file], '', 'st9').ok;
  });
  expect(isSent).toBe(true);

  const version = name => side(page).getByRole('button', { name });
  await expect(version(/^Sent Again/)).toHaveAttribute('aria-pressed', 'true');
  await expect(side(page).getByRole('button', { name: /Redone/ })).toHaveCount(1);
  await expect(side(page).getByRole('button', { name: /Same/ })).toHaveCount(1);
  // Its part was done again: the comment is at that part's start now, and moves no further.
  await expect(side(page)).toContainText('In Part 2, Redone');
  const moved = [
    [2000, 'Slow down.'],
    [11_753, 'Why?'],
  ];
  await expect.poll(() => kept(page, 'Kaur')).toEqual(moved);

  // The levels given the first time are outlined, whatever is picked now.
  const outlined = () =>
    card(page, ANALYSIS).evaluate(at =>
      [...at.querySelectorAll('[aria-pressed]')]
        .filter(each => getComputedStyle(each.parentElement).boxShadow.includes('inset'))
        .map(each => each.textContent),
    );
  expect(await outlined()).toEqual([was]);
  await level(page, ANALYSIS, 'Emerging').click();
  expect(await outlined()).toEqual([was]);

  await version(/^First Time/).click();
  await expect(side(page).getByRole('textbox', { name: /^Comment at 0:15/ })).toHaveJSProperty('readOnly', true);
  expect(await outlined()).toEqual([]);
  await version(/^Sent Again/).click();
  await expect(side(page)).toContainText('In Part 2, Redone');
  expect(await kept(page, 'Kaur')).toEqual(moved);

  await version(/^Play What Changed/).click();
  await expect.poll(() => at(page)).toBeGreaterThanOrEqual(11);
});
