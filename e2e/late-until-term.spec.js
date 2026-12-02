/**
 * Until End of Term: the fourth answer to "Can Students Send After <due>?" on the assessment form
 * (docs/plans/assignments-calendar-plan.md, part C; migrations/2026120204_late_until_end_of_term.sql). Late work is
 * taken up to the last day of the reporting term that holds the due date, worked out when read. In Demo Mode, with
 * the class's terms dated from its own today. The Quiz card's row keeps three answers.
 */
import { test, expect } from '@playwright/test';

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
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  return page.evaluate(on => {
    const cid = 'sci8';
    if (on) localStorage.setItem('fv-build-quizzes', '1');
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

test('the form offers Until End of Term when a term holds the due date, shows the day, and keeps the choice', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const d = await demo(page);
  await editForm(page, d.aid);
  const card = page.locator('.af-card-work');
  await setDue(page, d.due);
  await card.locator('[data-field="students_send"][data-value="photos"]').click();
  const row = card.locator('[data-work-row="after_due"]');
  const choices = row.locator('[data-field="after_due"]');
  await expect(choices).toHaveText(['Yes, Marked Late', 'Until End of Term', /^Until \w+\.? \d+/, 'No']);
  await expect(row.locator('[aria-checked="true"]')).toHaveText('Yes, Marked Late');

  await row.locator('[data-value="term"]').click();
  await expect(row.locator('[aria-checked="true"]')).toHaveText('Until End of Term');
  await expect(row.locator('[data-value="term"]')).toBeFocused();
  // The day it closes, where Until shows its date box; no date to type.
  await expect(row.locator('.af-work-until-label')).toHaveText('Last Day');
  await expect(row.locator('.af-work-term-day')).toHaveText(await short(page, d.t1));
  await expect(row.locator('#af-accept-until')).toHaveCount(0);
  await expect(row.locator('.af-work-hint')).toHaveCount(0);

  // The due date moved into Term 2 on the form: the day follows it.
  await setDue(page, d.inTerm2);
  await expect(row.locator('.af-work-term-day')).toHaveText(await short(page, d.t2));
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

  // Opened again: still the choice. A due date no term holds: the choice stays, and the row says what it does.
  await editForm(page, d.aid);
  await expect(row.locator('[aria-checked="true"]')).toHaveText('Until End of Term');
  await expect(row.locator('.af-work-term-day')).toHaveText(await short(page, d.yesterday));
  await setDue(page, d.outside);
  await expect(row.locator('[aria-checked="true"]')).toHaveText('Until End of Term');
  await expect(row.locator('.af-work-hint')).toHaveText('No term holds this due date, so it stays open.');
  await expect(row.locator('.af-work-term-day')).toHaveCount(0);
  // Another answer chosen there: the choice is no longer offered.
  await row.locator('[data-value="keep"]').click();
  await expect(choices).toHaveCount(3);
  await expect(row.locator('[data-value="term"]')).toHaveCount(0);
  await expect(row.locator('.af-work-hint')).toHaveCount(0);
});

/* Four answers on one line, each word whole, inside the list, the question not squeezed out: at the three widths a
   designed screen is checked at, in the page's own face and in a wide one. */
for (const font of ['own', 'wide']) {
  test(`the four answers fit on the form, and the Quiz card keeps its three, in the ${font} font`, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 1366, height: 640 });
    const d = await demo(page, true);
    await editForm(page, d.aid);
    if (font === 'wide') await page.addStyleTag({ content: WIDE });
    await setDue(page, d.due);
    const card = page.locator('.af-card-work');
    await card.locator('[data-field="students_send"][data-value="photos"]').click();

    const measure = sel =>
      page.evaluate(s => {
        const row = document.querySelector(s);
        const box = el => el.getBoundingClientRect();
        const seg = row.querySelector('.af-work-seg');
        const btns = Array.from(seg.querySelectorAll('.seg-btn'));
        const holder = row.parentElement;
        const q = row.querySelector('.af-work-q');
        // The words' own width, against the button that holds them.
        const words = b => {
          const r = document.createRange();
          r.selectNodeContents(b);
          return r.getBoundingClientRect();
        };
        return {
          count: btns.length,
          oneLine: btns.every(
            b => Math.abs(box(b).top - box(btns[0]).top) < 1 && box(b).height === box(btns[0]).height,
          ),
          wordsInside: btns.every(b => words(b).left >= box(b).left && words(b).right <= box(b).right + 0.5),
          wordsOnOneLine: btns.every(b => words(b).height < 1.9 * parseFloat(getComputedStyle(b).fontSize)),
          segInside: box(seg).left >= box(holder).left - 0.5 && box(seg).right <= box(holder).right + 0.5,
          // Beside the question (the form) or under it (the Quiz card), never over it.
          clearOfQuestion: box(seg).left >= box(q).right - 0.5 || box(seg).top >= box(q).bottom - 0.5,
          questionLines: Math.round(box(q).height / parseFloat(getComputedStyle(q).lineHeight)),
          pageScrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        };
      }, sel);
    const fits = {
      count: 4,
      oneLine: true,
      wordsInside: true,
      wordsOnOneLine: true,
      segInside: true,
      clearOfQuestion: true,
    };

    for (const chosen of ['term', 'until']) {
      await card.locator(`[data-field="after_due"][data-value="${chosen}"]`).click();
      for (const [w, h] of SIZES) {
        await page.setViewportSize({ width: w, height: h });
        const m = await measure('.af-card-work [data-work-row="after_due"]');
        expect(m, `the form at ${w}, ${chosen} chosen`).toMatchObject(fits);
        expect(m.questionLines, `the question's lines at ${w}`).toBeLessThanOrEqual(2);
        expect(m.pageScrolls, `no sideways scroll at ${w}`).toBe(false);
        if (SHOTS) {
          await card.evaluate(el => el.scrollIntoView({ block: 'center' }));
          await page.screenshot({ path: `${SHOTS}/form-${font}-${chosen}-${w}.png` });
        }
      }
    }

    // The Quiz card asks the same question through the same row, stacked in its narrow side: it keeps its three
    // answers (four do not fit there), and they still fit. A new assessment: a quiz cannot join a graded piece.
    await page.setViewportSize({ width: 1366, height: 640 });
    await page.goto('/assignments?course=sci8');
    await page.locator('[data-action="showNewForm"]').first().click();
    await expect(page.locator('#af-title')).toBeVisible();
    if (font === 'wide') await page.addStyleTag({ content: WIDE });
    await page.locator('#af-title').fill('Food Webs Check');
    await setDue(page, d.due);
    await page.locator('.af-card-work [data-field="students_send"][data-value="quiz"]').click();
    await expect(page.locator('.quiz-card')).toBeVisible();
    const quizRow = page.locator('#quiz-settings [data-work-row="quiz_after_due"]');
    await expect(quizRow.locator('[data-action="quizAfterDue"]')).toHaveText(['Yes', /^Until /, 'No']);
    await quizRow.locator('[data-value="until"]').click();
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      const m = await measure('#quiz-settings [data-work-row="quiz_after_due"]');
      expect(m, `the Quiz card at ${w}`).toMatchObject({ ...fits, count: 3 });
      expect(m.pageScrolls, `no sideways scroll at ${w}`).toBe(false);
      if (SHOTS) {
        await quizRow.evaluate(el => el.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `${SHOTS}/quiz-${font}-${w}.png` });
      }
    }
  });
}
