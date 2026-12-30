// A student's own work beside the grading, in the new Grader: the right pictures and the right writing under the right
// name. Demo Mode's made-up class and its drawn sample pages.
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { NO_WORKER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import {
  CECE,
  cell,
  grader,
  GROUP,
  HANNAH,
  level,
  nameShown,
  NOOR,
  openGradebook,
  openGrader,
  saved,
  status,
  step,
} from './new-grader.js';

test.use(NO_WORKER);

const LAB = 'Cell Microscope Lab';
const side = page => grader(page).getByRole('region', { name: 'Student Work' });
const SAMPLES = readdirSync(resolve('assets/sample-work')).filter(name => /\d\.jpg$/.test(name));
/** The sample pictures drawn, known by what is in them: where the page has one from is its own business. Safari's engine
    draws one picture a little differently from one time to the next (1 of 255 at most; the two pages most alike are about 1 apart), so a
    picture is the sample nearest to it, where that is near and no other is close behind. */
const addresses = page =>
  side(page)
    .getByRole('img')
    .evaluateAll(async (all, names) => {
      const look = picture => {
        const canvas = new OffscreenCanvas(24, 32);
        const pen = canvas.getContext('2d');
        pen.drawImage(picture, 0, 0, 24, 32);
        return pen.getImageData(0, 0, 24, 32).data;
      };
      const apart = (one, two) => one.reduce((sum, value, at) => sum + Math.abs(value - two[at]), 0) / one.length;
      const known = (window.__samples ??= new Map());
      for (const name of names.filter(each => !known.has(each))) {
        const picture = Object.assign(new Image(), { src: `/assets/sample-work/${name}` });
        const isThere = await picture.decode().then(
          () => true,
          () => false,
        );
        if (isThere) known.set(name, look(picture));
      }
      const nameOf = picture => {
        if (!picture.naturalWidth) return 'not drawn yet';
        const drawn = look(picture);
        const [first, second] = [...known]
          .map(([name, sample]) => ({ name, off: apart(sample, drawn) }))
          .sort((one, two) => one.off - two.off);
        return first.off < 2 && first.off * 2 < second.off
          ? first.name
          : `none of them: ${first.off} from ${first.name}`;
      };
      return all.map(each => `/assets/sample-work/${nameOf(each)}`);
    }, SAMPLES);

/** Turns the students' page and Send Work on, and gives Hannah, who comes after Noor, a piece of the sample writing. */
function withWork() {
  const read = key => JSON.parse(localStorage.getItem(key));
  const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  keep('gb-courseconfig-sci8', { ...read('gb-courseconfig-sci8'), student_page_enabled: true });
  const work = read('gb-student-work-sci8');
  const idOf = last => read('gb-students-sci8').find(each => each.lastName === last).id;
  const lab = read('gb-assessments-sci8').find(each => each.title === 'Cell Microscope Lab').id;
  const written = work.submissions.find(each => each.writing);
  const runs = [
    { x: 'Hannah saw ' },
    { x: 'ten', h: 'y' },
    { x: 'thousand cells, 10' },
    { x: '4', sup: 1 },
    { x: ', at ' },
    { x: 'the museum', a: 'https://example.com' },
  ];
  work.course = { ...work.course, send_work: true };
  work.submissions = [
    ...work.submissions.filter(each => !(each.assessment_id === lab && each.enrollment_id === idOf('Berg'))),
    {
      ...written,
      id: 'hannahs-writing',
      assessment_id: lab,
      enrollment_id: idOf('Berg'),
      writing: { chars: 40, start: 'Hannah saw', body: { v: 1, blocks: [{ t: 'p', c: runs }] } },
    },
  ];
  keep('gb-student-work-sci8', work);
}

/** The pages stored for a student, by name, to hold what is drawn to. */
const stored = (page, last) =>
  page.evaluate(name => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const { id } = read('gb-students-sci8').find(each => each.lastName === name);
    const lab = read('gb-assessments-sci8').find(each => each.title === 'Cell Microscope Lab').id;
    const sent = read('gb-student-work-sci8').submissions;
    const own = sent.find(each => each.enrollment_id === id && each.assessment_id === lab);
    return own.files.map(each => `/assets/sample-work/${each.path}`);
  }, last);

const open = async (page, who) => {
  await openDemo(page);
  await openGradebook(page, withWork);
  await openGrader(page, who, LAB);
  await page.setViewportSize({ width: 1440, height: 900 });
};

test('shows each student’s own pages and writing, and nobody else’s (D1, F2, D12, F1 but the zoom)', async ({
  page,
}) => {
  await open(page, NOOR);
  const noors = await stored(page, 'Al-Rashid');
  expect(noors).toHaveLength(2);
  await expect.poll(() => addresses(page)).toEqual(noors);
  // Real pictures, at Fit Width: as wide as the room.
  await expect
    .poll(() =>
      side(page)
        .getByRole('img')
        .evaluateAll(all => all.every(each => each.naturalWidth > 0)),
    )
    .toBe(true);
  await expect(side(page).getByText('Noor’s Note, Sent With the Work')).toBeVisible();
  // Drawn again for the same student, it keeps its place.
  await side(page).evaluate(pane => pane.scrollTo(0, 400));
  await status(page, 'Late').click();
  await expect(grader(page).locator('header').getByText('Late', { exact: true })).toBeVisible();
  expect(await side(page).evaluate(pane => pane.scrollTop)).toBe(400);

  await step(page, 'Next').click();
  await expect(grader(page).getByText(HANNAH)).toBeVisible();
  const writing = side(page).getByRole('region', { name: 'Writing' });
  await expect(writing).toHaveText('Hannah saw tenthousand cells, 104, at the museum');
  await expect(side(page).getByRole('img')).toHaveCount(0);
  await expect(side(page).getByText('Noor’s Note')).toHaveCount(0);
  expect(await side(page).evaluate(pane => pane.scrollTop)).toBe(0);
  await expect(writing.locator('mark')).toHaveCSS('background-color', 'rgb(255, 241, 118)');
  await expect(writing.locator('sup')).toHaveText('4');
  await expect(writing.getByRole('link')).toHaveCount(0);

  await step(page, 'Previous').click();
  await expect.poll(() => addresses(page)).toEqual(noors);
  await step(page, 'Previous').click();
  await expect(grader(page).getByText(CECE)).toBeVisible();
  await expect.poll(() => addresses(page)).toEqual(await stored(page, 'Adeyemi'));
});

test('a page that didn’t load says so by itself, and comes with Try Again', async ({ page }) => {
  await openDemo(page);
  const [first, second] = await stored(page, 'Al-Rashid');
  let isBroken = true;
  // Both the page and its small picture.
  await page.route(`**${second.replace('.jpg', '')}*`, route => (isBroken ? route.abort() : route.continue()));
  await openGradebook(page, withWork);
  await openGrader(page, NOOR, LAB);
  const failed = side(page).getByRole('figure', { name: 'Page 2 of 2' });
  await expect(failed.getByText('This Page Didn’t Load')).toBeVisible();
  await expect.poll(() => addresses(page)).toEqual([first]);
  isBroken = false;
  await failed.getByRole('button', { name: 'Try Again' }).click();
  await expect.poll(() => addresses(page)).toEqual([first, second]);
  await expect(side(page).getByText('This Page Didn’t Load')).toHaveCount(0);
});

test('fills the window with work beside the rubric, and says what came in', async ({ page }) => {
  await open(page, CECE);
  const box = async part => (await part.boundingBox()) ?? {};
  // A5, its first half: 12px on every side. E5: 42% of the window.
  expect(await box(grader(page))).toMatchObject({ x: 12, y: 12, width: 1416, height: 876 });
  const pane = await box(side(page));
  expect(Math.round(1428 - (pane.x + pane.width))).toBe(605);
  await page.setViewportSize({ width: 2000, height: 900 });
  await expect.poll(async () => Math.round((({ x, width }) => 1988 - x - width)(await box(side(page))))).toBe(760);
  // Pointing at the chip gives its whole line (B9).
  const chip = grader(page).getByRole('button', { name: /^Handed In .+, \d+:\d\d [ap]m · 1 photo$/ });
  await chip.hover();
  await expect(page.getByText(/^Handed In .+ · 1 photo$/)).toBeVisible();
  await page.mouse.move(1000, 600);
  await expect(page.getByText(/^Handed In .+ · 1 photo$/)).toHaveCount(0);
  await chip.focus();
  await expect(page.getByText(/^Handed In .+ · 1 photo$/)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByText(/^Handed In .+ · 1 photo$/)).toHaveCount(0);
  await chip.click();
  await expect(page.getByText(/^Handed In .+ · 1 photo$/)).toBeVisible();
});

test('says to grade paper from the paper (F9)', async ({ page }) => {
  await openDemo(page);
  await openGradebook(page, withWork);
  await openGrader(page, 'Ethan Dubois', LAB);
  await expect(side(page)).toHaveText('Handed in on paper. Grade it from the paper.');
  await expect(grader(page).getByRole('button', { name: 'Handed In on Paper' })).toHaveText('Handed In on Paper');
});

test('a group where each hands in their own opens on the work of the member pressed, and the level is everyone’s', async ({
  page,
}) => {
  const MATEO = 'Mateo Cruz';
  await openDemo(page);
  await page.evaluate(withWork);
  await openGradebook(page, () => {
    const read = key => JSON.parse(localStorage.getItem(key));
    const work = read('gb-student-work-sci8');
    const { id } = read('gb-assessments-sci8').find(each => each.title === 'The Conscription Crisis');
    const [first] = work.submissions.filter(each => each.files?.length && !each.kept);
    const idOf = last => read('gb-students-sci8').find(each => each.lastName === last).id;
    work.assessments = [
      ...(work.assessments ?? []).filter(each => each.id !== id),
      { id, students_send: 'photos', group_work: 'each' },
    ];
    work.submissions = [
      ...work.submissions.filter(each => each.assessment_id !== id),
      ...['Cruz'].map(last => ({
        ...first,
        id: `own-${last}`,
        assessment_id: id,
        enrollment_id: idOf(last),
        note: `From ${last}`,
      })),
    ];
    localStorage.setItem('gb-student-work-sci8', JSON.stringify(work));
  });
  // Noor sent none: none of Mateo's is under Noor.
  await (await cell(page, NOOR, GROUP)).click();
  await expect(side(page)).toContainText('Add Work for Noor');
  await expect(side(page).getByRole('figure')).toHaveCount(0);
  // A press on Mateo shows his.
  await side(page).getByRole('button', { name: 'Mateo', exact: true }).click();
  await expect(side(page)).toContainText('From Cruz');
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await (await cell(page, MATEO, GROUP)).click();
  await expect(nameShown(page)).not.toHaveText(MATEO);
  await expect(side(page)).toContainText('From Cruz');
  await expect(grader(page).getByText(/^Sent by Mateo C\./)).toBeVisible();
  await level(page, 'Research Quality', 'Emerging').click();
  await expect(side(page)).toContainText('From Cruz');
  for (const who of [NOOR, MATEO]) expect((await saved(page, who, GROUP)).scores[0]).toBe(1);
});
