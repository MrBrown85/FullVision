/**
 * Until End of Term: shown on the assessment form's late row as Yes with the term's last day
 * (docs/plans/assignments-calendar-plan.md, part C; migrations/2026120204_late_until_end_of_term.sql). Late work is
 * taken up to the last day of the reporting term that holds the due date, worked out when read. In Demo Mode, with
 * the class's terms dated from its own today. The Quiz card's row keeps three answers.
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

// A wide face as a Chromebook, Windows or CI's Linux draws it, forced on every element.
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const SHOTS = process.env.TERM_SHOTS || '';
// The three sizes a designed screen is checked at (docs/plans/assignments-calendar-plan.md, rule 8), and the
// narrower widths where the answers go under the question.
const SIZES = [
  [1366, 640],
  [1536, 740],
  [1920, 950],
  [1280, 720],
  [1024, 768],
];

// FV_CPU=4: the page's CPU slowed four times, as on GitHub's runners (docs/testing.md).
test.beforeEach(async ({ page }) => {
  if (!process.env.FV_CPU) return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
});

/* Demo Mode with Send Work on and two terms: Term 1 from 60 days ago to 10 days from now, Term 2 the 70 days
   after. Answers the days the tests use, and the piece they edit. */
async function demo(page, quizzes) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  return page.evaluate(on => {
    const cid = 'sci8';
    if (on) localStorage.setItem('fv-build-quizzes', '1');
    // Today's Quiz card, which a device can still choose (the redrawn one's After Due Date is e2e/quiz-creator.spec.js's).
    if (on) localStorage.setItem('fv-build-quizCreator2', '0');
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
    // Dated from the class's own today, as the app takes it.
    const day = n => {
      const d = new Date(courseToday(cid) + 'T12:00:00Z');
      d.setUTCDate(d.getUTCDate() + n);
      return d.toISOString().slice(0, 10);
    };
    const terms = [
      { ordinal: 1, label: 'Term 1', starts_on: day(-60), ends_on: day(10) },
      { ordinal: 2, label: 'Term 2', starts_on: day(11), ends_on: day(80) },
    ];
    if (saveReportingTerms(cid, terms)) throw new Error('the terms were refused');
    return {
      t1: day(10),
      t2: day(80),
      yesterday: day(-1),
      start: day(-60),
      due: day(-3),
      inTerm2: day(20),
      outside: day(120),
      aid: getAssessments(cid).find(a => a.title === 'Science Fair Proposal').id,
      sid: getStudents(cid)[0].id,
    };
  }, quizzes);
}

async function editForm(page, aid) {
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('#ac-' + aid);
  await page.evaluate(id => document.querySelector(`[data-action="editAssess"][data-aid="${id}"]`).click(), aid);
  await expect(page.locator('#af-title')).toBeVisible();
}

async function setDue(page, due) {
  await page.locator('#af-due').fill(due);
  await page.locator('#af-due').dispatchEvent('change');
}

const short = (page, iso) => page.evaluate(d => formatShortDate(d), iso);

/* Until End of Term is set from Bulk Edit and the calendar, never from the form (docs/plans/student-work-card-plan.md):
   the form's late row is No / Yes with an Assignment Close Date. A piece set to it shows Yes and its term's last day. */
async function setTerm(page, aid) {
  await page.evaluate(id => {
    const work = getCourseSubmissions('sci8');
    work.assessments = (work.assessments || []).filter(x => x.id !== id);
    work.assessments.push({ id, students_send: 'photos', after_due: 'term', accept_until: null });
    saveDemoStudentWork('sci8', work);
  }, aid);
}

test("the form shows Until End of Term as Yes with the term's last day, follows the due date, and keeps the choice", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const d = await demo(page);
  await setTerm(page, d.aid);
  await editForm(page, d.aid);
  const card = page.locator('.af-card-work');
  await setDue(page, d.due);
  const box = card.locator('#af-accept-until');
  await expect(card.locator('[data-field="late"][aria-checked="true"]')).toHaveText('Yes');
  await expect(box).toHaveValue(d.t1);
  // The due date moved into Term 2 on the form: the day follows it.
  await setDue(page, d.inTerm2);
  await expect(box).toHaveValue(d.t2);
  await setDue(page, d.due);
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toHaveCount(0);

  // Kept with no day, and the student's page works the day out: open until Term 1's last day.
  const read = () =>
    page.evaluate(
      ([aid, sid]) => ({
        kept: getAssessmentStudentWork('sci8', aid),
        sees: getStudentWork('sci8', sid).assessments.find(a => a.id === aid),
      }),
      [d.aid, d.sid],
    );
  let now = await read();
  expect(now.kept).toMatchObject({ after_due: 'term', accept_until: null });
  expect(now.sees).toMatchObject({ open: true, closes_on: d.t1, late_now: true });
  // The class's Term 1 changed to end yesterday: closed, with nothing saved on the piece.
  await page.evaluate(
    ([a, b, c]) =>
      saveReportingTerms('sci8', [
        { ordinal: 1, label: 'Term 1', starts_on: a, ends_on: b },
        { ordinal: 2, label: 'Term 2', starts_on: courseToday('sci8'), ends_on: c },
      ]),
    [d.start, d.yesterday, d.t2],
  );
  now = await read();
  expect(now.kept).toMatchObject({ after_due: 'term', accept_until: null });
  expect(now.sees).toMatchObject({ open: false, closes_on: d.yesterday });

  // Opened again: still Yes with the term's day. A due date no term holds: still Yes, the box empty (it stays open).
  await editForm(page, d.aid);
  await expect(box).toHaveValue(d.yesterday);
  await setDue(page, d.outside);
  await expect(card.locator('[data-field="late"][aria-checked="true"]')).toHaveText('Yes');
  await expect(box).toHaveValue('');
  // Another day typed: a plain Until that day.
  await setDue(page, d.due);
  await box.fill(d.inTerm2);
  await box.dispatchEvent('change');
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
  expect((await read()).kept).toMatchObject({ after_due: 'until', accept_until: d.inTerm2 });
});

/* The late row with Until End of Term fits at the sizes a designed screen is checked at, in the page's own face and
   a wide one; the Quiz card keeps its three answers. */
for (const font of ['own', 'wide']) {
  test(`the late row fits on the form, and the Quiz card keeps its three, in the ${font} font`, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 1366, height: 640 });
    const d = await demo(page, true);
    await setTerm(page, d.aid);
    await editForm(page, d.aid);
    if (font === 'wide') await page.addStyleTag({ content: WIDE });
    await setDue(page, d.due);
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      const m = await page.evaluate(() => {
        const box = el => el.getBoundingClientRect();
        const list = box(document.querySelector('.af-sw-list'));
        const out = [];
        document
          .querySelectorAll('.af-sw-group[aria-labelledby="af-sw-q-late"] .seg-btn, #af-accept-until')
          .forEach(el => {
            const r = box(el);
            if (r.left < list.left - 0.5 || r.right > list.right + 0.5) out.push('out ' + (el.textContent || el.id));
            if (el.scrollWidth > el.clientWidth + 1) out.push('clipped ' + (el.textContent || el.id));
          });
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push('page scrolls');
        return out;
      });
      expect(m, `the form at ${w}`).toEqual([]);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/form-${font}-${w}.png` });
    }

    // The Quiz card asks its own question in its narrow side and keeps its three answers. New Quiz is the way in.
    await page.setViewportSize({ width: 1366, height: 640 });
    await page.goto('/assignments?course=sci8');
    await page.getByRole('button', { name: 'More Ways to Add' }).click();
    await page.locator('[data-action="newQuiz"]').click();
    await expect(page.locator('.quiz-card')).toBeVisible();
    if (font === 'wide') await page.addStyleTag({ content: WIDE });
    await page.locator('#af-title').fill('Food Webs Check');
    await setDue(page, d.due);
    const quizRow = page.locator('#quiz-settings [data-work-row="quiz_after_due"]');
    await expect(quizRow.locator('[data-action="quizAfterDue"]')).toHaveText(['Yes', /^Until /, 'No']);
    await quizRow.locator('[data-value="until"]').click();
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      const m = await page.evaluate(() => {
        const row = document.querySelector('#quiz-settings [data-work-row="quiz_after_due"]');
        const btns = Array.from(row.querySelectorAll('.seg-btn'));
        return {
          count: btns.length,
          clipped: btns.filter(b => b.scrollWidth > b.clientWidth + 1).length,
          pageScrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        };
      });
      expect(m, `the Quiz card at ${w}`).toEqual({ count: 3, clipped: 0, pageScrolls: false });
      if (SHOTS) {
        await quizRow.evaluate(el => el.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `${SHOTS}/quiz-${font}-${w}.png` });
      }
    }
  });
}

/* "End of Term" beside the Assignment Close Date while the piece is still Until End of Term. */
test('the close date says End of Term while the piece is Until End of Term, and not once the day is changed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const d = await demo(page);
  await setTerm(page, d.aid);
  await editForm(page, d.aid);
  const card = page.locator('.af-card-work');
  await setDue(page, d.due);
  const box = card.locator('#af-accept-until');
  const tag = card.locator('.af-sw-term-tag');
  await expect(tag).toHaveText('End of Term');
  await expect(box).toHaveAttribute('aria-describedby', 'af-accept-until-term');
  // Untouched: saved as term.
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
  const kept = () => page.evaluate(id => getAssessmentStudentWork('sci8', id), d.aid);
  expect(await kept()).toMatchObject({ after_due: 'term', accept_until: null });
  // Another day typed: the tag goes and it saves Until that day.
  await editForm(page, d.aid);
  await setDue(page, d.due);
  await expect(tag).toHaveCount(1);
  await box.fill(d.inTerm2);
  await box.dispatchEvent('change');
  await expect(tag).toHaveCount(0);
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
  expect(await kept()).toMatchObject({ after_due: 'until', accept_until: d.inTerm2 });
  // A due date no term holds: the box is empty and there is no tag.
  await setTerm(page, d.aid);
  await editForm(page, d.aid);
  await setDue(page, d.outside);
  await expect(box).toHaveValue('');
  await expect(tag).toHaveCount(0);
});

for (const font of ['own', 'wide']) {
  for (const scheme of ['light', 'dark']) {
    test(`the End of Term tag fits beside the box in the ${font} font, ${scheme}`, async ({ page }) => {
      test.setTimeout(90000);
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 1366, height: 640 });
      const d = await demo(page);
      await setTerm(page, d.aid);
      await editForm(page, d.aid);
      if (font === 'wide') await page.addStyleTag({ content: WIDE });
      await setDue(page, d.due);
      for (const [w, h] of [
        [1366, 640],
        [1536, 740],
        [1920, 950],
      ]) {
        await page.setViewportSize({ width: w, height: h });
        const m = await page.evaluate(() => {
          const list = document.querySelector('.af-sw-list').getBoundingClientRect();
          const out = [];
          const t = document.querySelector('.af-sw-term-tag');
          const b = document.querySelector('#af-accept-until');
          if (!t) return ['no tag'];
          for (const el of [t, b]) {
            const r = el.getBoundingClientRect();
            if (r.left < list.left - 0.5 || r.right > list.right + 0.5) out.push('out ' + el.id + el.className);
          }
          if (t.scrollWidth > t.clientWidth + 1) out.push('clipped');
          if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push('page scrolls');
          return out;
        });
        expect(m, `at ${w}`).toEqual([]);
      }
    });
  }
}
