// The rebuilt Student page's tabs in a browser: what they save, and what they keep off the screen. Each test names the
// lines of docs/plans/student-parity.md it holds. What they say is held by features/student/tests/.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const panel = page => page.getByRole('tabpanel');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const openTab = (page, tab, id = 'st2') =>
  page.goto(`${NEW_APP}/student?${new URLSearchParams({ id, course: 'sci8', tab })}`);

test.beforeEach(({ page }) => openDemo(page));

test('a level set by hand needs a reason, counts at once, and Undo brings it back once cleared (P1 P5 P6 P11)', async ({
  page,
}) => {
  await openTab(page, 'comps', 'st7');
  const row = panel(page).getByRole('button', { name: /^Sustained Inquiry/ });
  await row.click();
  await button(page, 'Override Proficiency').click();
  await button(page, '4 Extending').click();
  await button(page, 'Save Override').click();
  await expect(page.getByLabel('Reason (required)')).toBeFocused();
  await expect(page.getByText('Reason is required')).toBeVisible();
  await page.keyboard.type('Seen in class');
  await button(page, 'Save Override').click();
  await expect(row).toContainText('Overridden');
  await expect(row).toContainText('4.0 Extending');
  await expect(page.getByText('Overridden to Extending: Seen in class.')).toBeVisible();

  await button(page, 'Edit Override').click();
  await button(page, 'Clear Override').click();
  await expect(row).not.toContainText('Overridden');
  await button(page, 'Undo').click();
  await expect(row).toContainText('4.0 Extending');
  await page.reload();
  await expect(row).toContainText('Overridden');
});

test('a goal is saved with Enter, and Undo brings back one taken off (W4 W6 W7)', async ({ page }) => {
  await openTab(page, 'profile');
  await button(page, 'Add Goal').click();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Ask one question a class');
  await page.keyboard.press('Enter');
  const goal = panel(page).getByText('Ask one question a class');
  await expect(goal).toBeVisible();
  await button(page, 'Edit Goal: Sustained Inquiry').click();
  await button(page, 'Remove Goal').click();
  await expect(goal).toHaveCount(0);
  await button(page, 'Undo').click();
  await expect(goal).toBeVisible();
  await page.reload();
  await expect(goal).toBeVisible();
});

test('a private note is covered on every tab until Show, and again for the next student (N4 T1 T10 U6)', async ({
  page,
}) => {
  await openTab(page, 'evidence');
  await panel(page).getByPlaceholder('Add an observation…').fill('Tired all week');
  await button(page, 'Concern').click();
  await button(page, 'Add observation').click();
  await expect(page.getByRole('tab', { name: /^Observations/ })).toContainText('7 Notes');
  const about = await page.evaluate(() =>
    Object.entries(window.getQuickObs('sci8')).flatMap(([id, all]) =>
      all.some(({ text }) => text === 'Tired all week') ? [id] : [],
    ),
  );
  expect(about).toEqual(['st2']);
  await expect(panel(page).getByText('Tired all week')).toHaveCount(0);
  await panel(page)
    .getByRole('article')
    .first()
    .getByRole('button', { name: /^Show Note/ })
    .click();
  await expect(panel(page).getByText('Tired all week')).toBeVisible();
  for (const step of [/^Next Student/, /^Previous Student/]) await page.getByRole('button', { name: step }).click();
  await expect(panel(page).getByRole('article').first()).toBeVisible();
  await expect(panel(page).getByText('Tired all week')).toHaveCount(0);
});

test('Edit Student saves the name everywhere, and Undo reopens what Escape put away (Z4 Z5 Z6)', async ({ page }) => {
  await openTab(page, 'overview');
  await button(page, 'Edit Student').click();
  await expect(page.getByLabel('First Name (Required)')).toBeFocused();
  await page.getByLabel('Preferred Name').fill('Nora');
  await page.keyboard.press('Escape');
  await button(page, 'Undo').click();
  await expect(page.getByLabel('Preferred Name')).toHaveValue('Nora');
  await page.getByLabel('First Name (Required)').fill(' ');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Enter a first name.')).toBeVisible();
  await page.getByLabel('First Name (Required)').fill('Noor');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nora Al-Rashid');
  await expect(page.getByRole('complementary').getByRole('link', { name: /Nora Al-Rashid/ })).toBeVisible();
});

test('Full Screen has the Overview alone, and stays through a press (E1 K1)', async ({ page }) => {
  await openTab(page, 'overview');
  await button(page, 'Full Screen').click();
  const isFull = () => page.evaluate(() => document.fullscreenElement?.querySelector('h1, [role=tab]') === null);
  await expect.poll(isFull).toBe(true);
  await button(page, 'Missing').click();
  await expect(panel(page).getByText('Nothing here.')).toBeVisible();
  expect(await isFull()).toBe(true);
  await button(page, 'Full Screen').click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
});

test('View as Student draws the student’s own page, and Escape gives the keyboard back (AA1 AA6 AA7)', async ({
  page,
}) => {
  await openTab(page, 'overview');
  await button(page, 'View as Student').click();
  const preview = page.getByRole('dialog', { name: /Previewing as/ });
  await expect(preview).toContainText('Noor Al-Rashid');
  await expect(preview.getByRole('button', { name: /My Learning/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await expect(button(page, 'View as Student')).toBeFocused();
});

test('View as Student closes when the Student Page goes off, or another class is opened (AA9)', async ({ page }) => {
  await openTab(page, 'overview');
  const preview = page.getByRole('dialog', { name: /Previewing as/ });
  await expect(button(page, 'View as Student')).toBeVisible();
  const other = { id: 'other', name: 'Math 9', gradingSystem: 'proficiency' };
  await page.evaluate(math => window.saveCourses({ ...window.COURSES, other: math }), other);
  await button(page, 'View as Student').click();
  await page.evaluate(() => window.setStudentPageSwitch('sci8', true));
  await expect(preview).toContainText('Noor Al-Rashid');
  await page.evaluate(() => window.switchActiveCourse('other'));
  await expect(preview).toHaveCount(0);
  await openTab(page, 'overview');
  await button(page, 'View as Student').click();
  await expect(preview).toContainText('Noor Al-Rashid');
  await page.evaluate(() => window.setStudentPageSwitch('sci8', false));
  await expect(preview).toHaveCount(0);
});

test('a change from another device waits while the teacher types or holds the mouse down (A10 V6)', async ({
  page,
}) => {
  await openTab(page, 'profile');
  /** What a refresh does with another device's goal for this student, on the competency at this place. */
  const comesIn = (text, place) =>
    page.evaluate(
      async ([words, at]) => {
        const all = structuredClone(window.getGoals('sci8'));
        const { id } = window.getSections('sci8')[at];
        window._persistLoadedField('sci8', 'goals', { ...all, st2: { ...all.st2, [id]: words } });
        window._invalidateAndRerender();
        for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame);
      },
      [text, place],
    );
  await button(page, 'Add Goal').click();
  await page.keyboard.press('Enter');
  const box = page.getByLabel('Goal for Sustained Inquiry');
  await box.fill('Half a sen');
  await comesIn('From the other computer', 5);
  await expect(panel(page).getByText('From the other computer')).toHaveCount(0);
  await box.pressSequentially('tence');
  await expect(box).toHaveValue('Half a sentence');
  await page.keyboard.press('Enter');
  await expect(panel(page).getByText('Half a sentence')).toBeVisible();
  await expect(panel(page).getByText('From the other computer')).toBeVisible();

  await page.getByRole('heading', { name: 'Goals', exact: true }).hover();
  await page.mouse.down();
  await comesIn('While the mouse is down', 6);
  await expect(panel(page).getByText('While the mouse is down')).toHaveCount(0);
  await page.mouse.up();
  await expect(panel(page).getByText('While the mouse is down')).toBeVisible();
});

/** The level set by hand on this student's first competency, as it is kept. */
const levelKept = (page, id) =>
  page.evaluate(student => {
    const [first] = JSON.parse(localStorage.getItem('gb-learningmap-sci8')).sections;
    return JSON.parse(localStorage.getItem('gb-overrides-sci8') ?? '{}')[student]?.[first.id] ?? null;
  }, id);
/** Opens the row, chooses Extending and gives a reason. */
async function setByHand(page) {
  await panel(page)
    .getByRole('button', { name: /^Sustained Inquiry/ })
    .click();
  await button(page, 'Override Proficiency').click();
  await button(page, '4 Extending').click();
  await page.getByLabel('Reason (required)').fill('Seen at the conference');
}

test('× and Cancel close the override and save nothing (P12)', async ({ page }) => {
  await openTab(page, 'comps', 'st7');
  await setByHand(page);
  const box = page.getByRole('region', { name: 'Override Proficiency' });
  for (const name of ['Cancel', 'Close']) {
    if (name === 'Close') {
      await button(page, 'Override Proficiency').click();
      await button(page, '4 Extending').click();
      await page.getByLabel('Reason (required)').fill('Seen at the conference');
    }
    await box.getByRole('button', { name, exact: true }).click();
    await expect(box).toHaveCount(0);
    expect(await levelKept(page, 'st7')).toBe(null);
  }
});

test('the reason for a level is not on the student’s own page (P13)', async ({ page }) => {
  await openTab(page, 'comps', 'st7');
  await setByHand(page);
  await button(page, 'Save Override').click();
  await expect.poll(async () => (await levelKept(page, 'st7'))?.reason).toBe('Seen at the conference');
  await button(page, 'View as Student').click();
  const preview = page.getByRole('dialog', { name: /Previewing as/ });
  await preview.getByRole('button', { name: /My Learning/ }).click();
  await expect(preview).toContainText('Extending');
  await expect(preview).not.toContainText('Seen at the conference');
});

test('a note written in a competency’s row is this student’s, on that competency, and can flag them (N5 T3)', async ({
  page,
}) => {
  await openTab(page, 'comps', 'st7');
  const row = panel(page).getByRole('button', { name: /^Sustained Inquiry/ });
  const level = async () => /\d\.\d/.exec(await row.innerText())?.[0];
  await row.click();
  const before = await level();
  expect(Number(before)).toBeGreaterThan(0);
  await button(page, 'Add observation').click();
  await panel(page).getByRole('textbox', { name: 'Observation', exact: false }).first().fill('Lost in the lab');
  await button(page, 'Concern').click();
  await panel(page)
    .getByRole('region', { name: 'Add Observation' })
    .getByRole('button', { name: 'Add observation', exact: true })
    .click();
  const kept = () =>
    page.evaluate(() => {
      const line = window.getSections('sci8')[0].tags[0].id;
      const all = Object.entries(window.getQuickObs('sci8'));
      const those = all.flatMap(([sid, list]) => list.map(each => ({ ...each, sid })));
      return those
        .filter(({ text }) => text === 'Lost in the lab')
        .map(({ sid, competencyId }) => [sid, competencyId === line]);
    });
  await expect.poll(kept).toEqual([['st7', true]]);
  await panel(page)
    .getByRole('button', { name: /^Flag / })
    .click();
  const flag = page
    .getByRole('complementary', { name: 'Student roster' })
    .locator('[aria-current="page"]')
    .getByRole('img', { name: 'Flagged' });
  await expect(flag).toBeVisible();
  await button(page, 'Undo').click();
  await expect(flag).toHaveCount(0);
  await expect(row).toContainText('1 observation');
  expect(await level()).toBe(before);
});

test('the reason for a level is not on a printed report, with every part on, whatever the class shows (P13)', async ({
  page,
}) => {
  test.slow();
  const parts = [
    ...['header', 'proficiency', 'legend', 'assessments', 'category-summary', 'course-grade', 'progress', 'next-steps'],
    ...['teacher-narrative', 'self-assessment', 'learner-dimensions', 'student-page', 'parent-response'],
  ];
  await openTab(page, 'comps', 'st1');
  await setByHand(page);
  await button(page, 'Save Override').click();
  await expect.poll(async () => (await levelKept(page, 'st1'))?.reason).toBe('Seen at the conference');
  for (const gradingSystem of ['letter', 'both', 'proficiency']) {
    await page.evaluate(
      ([style, all]) => {
        window.updateCourse('sci8', { gradingSystem: style });
        const feedback = { rubrics: true, comments: true, observations: true };
        localStorage.setItem(
          'gb-report-config-sci8',
          JSON.stringify({ one: { v: 1, setup: '', parts: all, feedback } }),
        );
      },
      [gradingSystem, parts],
    );
    await page.goto(`${NEW_APP}/reports?course=sci8&tab=progress`);
    await expect(page.getByText('for the class, double-sided')).toBeVisible({ timeout: 30_000 });
    await page
      .getByRole('complementary', { name: 'Student roster' })
      .getByRole('link', { name: 'Cece Adeyemi' })
      .click();
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Cece Adeyemi' })).toBeVisible();
    await page.evaluate(() => {
      window.print = () => (document.documentElement.dataset.printing = document.title);
    });
    await page.locator('[data-print-button]').click();
    await page
      .getByRole('dialog', { name: 'Print Reports' })
      .getByRole('button', { name: /^Print \d/ })
      .click();
    const without = button(page, 'Print Without Them');
    // Only paper shows it, so it is here without being visible.
    const paper = page.locator('html[data-printing] [data-paper-reports] [data-student="st1"][data-prints]');
    await expect
      .poll(async () => (await without.isVisible()) || (await paper.count()) > 0, { timeout: 30_000 })
      .toBe(true);
    if (await without.isVisible()) await without.click();
    await expect(paper).toContainText('Sustained Inquiry', { timeout: 30_000 });
    await expect(paper).not.toContainText('Seen at the conference');
  }
});

test('Withdraw and Replace ask first in the preview, and take back nothing the student sent (AB6)', async ({
  page,
}) => {
  const asked = [];
  page.on('request', request => /functions\/v1\/|\/rpc\//.test(request.url()) && asked.push(request.url()));
  await openTab(page, 'overview', 'st9');
  await expect(button(page, 'View as Student')).toBeVisible();
  // Someone whose photos are in and not graded yet, whose page then offers both.
  const [piece, whose] = await page.evaluate(() => {
    const work = window.getCourseSubmissions('sci8');
    work.course.send_work = true;
    window.saveDemoStudentWork('sci8', work);
    const scores = JSON.parse(localStorage.getItem('gb-scores-sci8'));
    const isIn = ({ state, files, enrollment_id: student, assessment_id: on }) =>
      state === 'sent' && files.length && !scores[student]?.some(({ assessmentId }) => assessmentId === on);
    const { assessment_id: aid, enrollment_id: sid } = work.submissions.find(isIn);
    return [aid, sid];
  });
  await openTab(page, 'overview', whose);
  await expect(button(page, 'View as Student')).toBeVisible();
  const real = () =>
    page.evaluate(() => JSON.stringify([window.getCourseSubmissions('sci8'), Object.entries(localStorage).sort()]));
  const before = await real();
  const first = asked.length;
  expect(before).toContain(piece);
  await button(page, 'View as Student').click();
  const preview = page.getByRole('dialog', { name: /Previewing as/ });
  for (const [press, title] of [
    ['Replace Photos', 'Replace Photos?'],
    ['Withdraw', 'Withdraw Work?'],
  ]) {
    const act = preview.getByRole('button', { name: press, exact: true });
    // Back from the first question the card is still open.
    if (!(await act.isVisible())) {
      await preview.locator('[data-act="tab"][data-tab="assignments"]:visible').first().click();
      const card = preview.locator(`.sp-piece[data-piece="${piece}"]`).first();
      await card.getByRole('button', { name: 'View or Change Work' }).click();
    }
    await act.click();
    const question = preview.getByRole('alertdialog', { name: title });
    await expect(question).toBeVisible();
    await question.getByRole('button', { name: press, exact: true }).click();
    await expect(question).toHaveCount(0);
    expect(await real()).toBe(before);
    const back = preview.locator('[data-act="send-back"]:visible');
    if (await back.count()) await back.first().click();
  }
  expect(asked).toHaveLength(first);
});
