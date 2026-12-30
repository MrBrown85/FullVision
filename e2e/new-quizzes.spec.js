// The rebuilt Quizzes page (features/quizzes/): one quiz's answers, to read. Each test names the lines of
// docs/plans/quizzes-parity.md it holds. The figures are tests/quizzes-same-as-today.test.js's to hold to today's card.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP, ON_LIVE_LAYER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { grader } from './new-grader.js';

const PLANT = 'sci8-quiz-plant-growth';
const list = page => page.getByRole('list', { name: 'Students' });
const who = (page, name) => list(page).getByRole('button', { name: new RegExp(`^${name}`) });
const panel = page => page.getByRole('main').getByRole('region');
const answers = page => page.getByRole('list', { name: 'Answers' }).getByRole('listitem');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const openQuiz = (page, open, asks = '') => page.goto(`${NEW_APP}/quizzes?course=sci8&open=${open}${asks}`);
const levels = (page, competency) => panel(page).getByRole('group', { name: new RegExp(`^${competency} for`) });
const said = (page, words) => page.getByRole('status').filter({ hasText: words });
const answerYes = (page, name) => page.getByRole('alertdialog').getByRole('button', { name }).click();

test.describe('in Demo Mode', () => {
  test.beforeEach(({ page }) => openDemo(page));

  test('a suggestion is dashed until a press saves it, and the next press takes it off (N1 N7 N8 X4 X5)', async ({
    page,
  }) => {
    await openQuiz(page, PLANT);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Plant Growth Quick Check');
    const row = levels(page, 'Data Patterns');
    const suggested = row.getByTitle('Suggested, not saved');
    await expect(suggested).toHaveCSS('border-top-style', 'dashed');
    await expect(row.getByRole('button', { pressed: true })).toHaveCount(0);
    await panel(page)
      .getByRole('button', { name: /^Step Up, Data Patterns/ })
      .click();
    await expect(suggested).toContainText('Developing +');
    await button(page, 'Use the Suggestion').click();
    await expect(suggested).toContainText(/^Developing,/);
    await row.getByRole('button', { name: 'Proficient' }).click();
    await expect(row.getByRole('button', { pressed: true })).toHaveText('Proficient');
    await page.reload();
    await expect(row.getByRole('button', { pressed: true })).toHaveText('Proficient');
    await row.getByRole('button', { name: 'Proficient' }).click();
    await expect(suggested).toBeVisible();
  });

  test('assesses a written answer, comments on it, and gives a student points of their own (N10 O3 O5 O8 O9 O11 O12)', async ({
    page,
  }) => {
    await openQuiz(page, PLANT);
    await who(page, 'Noor').click();
    await panel(page).getByRole('button', { name: 'Assess Question 8' }).click();
    const box = page.getByRole('textbox', { name: /^Points for Question 8/ });
    await expect(box).toBeFocused();
    await page.keyboard.type('1,5');
    await page.keyboard.press('Enter');
    await expect(box).toHaveValue('1.5');
    await expect(who(page, 'Noor')).toContainText('/ 13');
    await button(page, 'Add a Comment for Question 8').click();
    const comment = page.getByRole('textbox', { name: 'Comment for Noor on Question 8' });
    await expect(comment).toBeFocused();
    await page.keyboard.type('Say why.');
    await button(page, 'Only Me').click();
    const total = await who(page, 'Noor').innerText();
    await button(page, 'Doesn’t Count for Noor on Question 1').click();
    await expect(who(page, 'Noor')).toContainText('/ 12');
    await button(page, 'Count It for Noor on Question 1').click();
    await expect(who(page, 'Noor')).toHaveText(total.replace('\n', ''));
    await page.reload();
    await expect(comment).toHaveValue('Say why.');
    await expect(button(page, 'Only Me')).toHaveAttribute('aria-pressed', 'true');
    await expect(box).toHaveValue('1.5');
  });

  test('Confirm asks, writes the suggestions, and Undo takes them back (Q2 Q3 Q7)', async ({ page }) => {
    await openQuiz(page, PLANT, '&view=competency');
    const dashed = page.getByRole('table').getByTitle('Suggested, not saved');
    await expect(dashed.first()).toBeVisible();
    const before = await dashed.count();
    const confirm = page.getByRole('button', { name: /^Confirm \d+ Students$/ });
    await confirm.click();
    await expect(page.getByRole('alertdialog')).toContainText('count toward each student’s grade');
    await answerYes(page, /^Confirm/);
    await expect(confirm).toHaveCount(0);
    expect(await dashed.count()).toBeLessThan(before);
    await expect(said(page, /levels confirmed\./)).toBeVisible();
    await button(page, 'Undo').click();
    await expect(dashed).toHaveCount(before);
  });

  test('opens from Grade Submissions, and Return gives back what was confirmed', async ({ page }) => {
    await page.goto(`${NEW_APP}/assignments?course=sci8&open=sci8-quiz-journal-check`);
    const card = page.getByRole('article', { name: 'Growth Journal Check-In' });
    await card.getByRole('button', { name: 'Grade Submissions' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Growth Journal Check-In');
    await page.getByRole('button', { name: /^Confirm \d+ Students$/ }).click();
    await answerYes(page, /^Confirm/);
    const give = button(page, 'Return 5 Graded');
    await give.click();
    await expect(page.getByRole('alertdialog')).toContainText('5 drafts:');
    await answerYes(page, 'Return 5 Graded');
    await expect(give).toHaveCount(0);
    await page.goto(`${NEW_APP}/assignments?course=sci8&open=sci8-quiz-journal-check`);
    await expect(card).toContainText('Returned');
    // A click on a quiz's score in the Gradebook opens it too, on that student.
    await page.goto(`${NEW_APP}/gradebook`);
    await page.getByRole('gridcell', { name: /^Noor Al-Rashid, Growth Journal Check-In/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Growth Journal Check-In');
    await expect(list(page).locator('[aria-current]')).toContainText('Noor');
  });

  test('gives points to everyone who gave an answer, drops a question and puts it back (R11 R13 S4 S6 S7)', async ({
    page,
  }) => {
    await openQuiz(page, PLANT, '&view=question');
    const one = page.getByRole('region', { name: 'Question 1', exact: true });
    const act = name => one.getByRole('button', { name, exact: true });
    const box = one.getByRole('textbox', { name: 'Points for This Answer on Question 1' }).last();
    await box.fill('0.5');
    await box.press('Enter');
    await expect(said(page, '0.5 of 1 for all 2 who gave “A pie chart”.')).toBeVisible();
    await act('Undo').click();
    await expect(box).toHaveValue('0');
    await act('Count As Right').click();
    await answerYes(page, 'Count As Right');
    await expect(one).toContainText('18 of 18 right');
    await act('Drop This Question').click();
    await expect(page.getByRole('alertdialog')).toContainText('the quiz becomes out of 12.');
    await answerYes(page, 'Drop Question');
    await expect(act('Put It Back')).toBeFocused();
    await page.getByRole('tab', { name: 'By Student' }).click();
    await expect(who(page, 'Liam')).toContainText('12 / 12');
  });

  test('has every question on one page, and goes to the one pressed (R2 X8)', async ({ page }) => {
    await openQuiz(page, PLANT, '&view=question');
    const questions = page.getByRole('list', { name: 'Questions' }).getByRole('button');
    await expect(questions).toHaveCount(10);
    await expect(panel(page)).toHaveCount(10);
    const at = number => page.getByRole('region', { name: `Question ${number}`, exact: true });
    await questions.nth(5).click();
    await expect(at(6).getByRole('heading', { level: 2 })).toBeInViewport();
    await expect(questions.nth(5)).toHaveAttribute('aria-current', 'true');
    await at(6).getByRole('button', { name: 'Next Question' }).click();
    await expect(at(7).getByRole('heading', { level: 2 })).toBeFocused();
    await expect(questions.nth(6)).toHaveAttribute('aria-current', 'true');
    await at(1).evaluate(section => section.parentElement.scrollTo(0, 0));
    await expect(questions.first()).toHaveAttribute('aria-current', 'true');
  });

  test('lists only the students Assignments shows, who stay once graded, until Show All (M7)', async ({ page }) => {
    await page.goto(`${NEW_APP}/assignments?course=sci8`);
    await page
      .getByRole('button', { name: /^To Grade/ })
      .first()
      .click();
    await page.locator(`a[href*="${PLANT}"][href*="/quizzes"]`).click();
    await expect(page).toHaveURL(/show=toGrade/);
    const rows = list(page).getByRole('button');
    await expect(who(page, 'Hannah')).toHaveCount(0);
    const count = await rows.count();
    expect(count).toBeGreaterThan(2);
    await levels(page, 'Data Patterns').getByRole('button', { name: 'Proficient' }).click();
    await page.getByRole('button', { name: /^Confirm \d+ Students$/ }).click();
    await answerYes(page, /^Confirm/);
    await expect(rows).toHaveCount(count);
    await page.getByRole('tab', { name: 'By Competency' }).click();
    await expect(page.getByRole('table').getByRole('button', { name: /^Hannah/ })).toHaveCount(0);
    await page.getByRole('tab', { name: 'By Student' }).click();
    await button(page, 'Show All').click();
    await expect(who(page, 'Hannah')).toBeVisible();
  });

  test('Class Results has each question’s results, and opens the quiz on one (Class Results H1 H4, Y6 Y7 Y9)', async ({
    page,
  }) => {
    await page.goto(`${NEW_APP}/gradebook`);
    await page.getByRole('button', { name: 'Class Results for Plant Growth Quick Check' }).click();
    const results = page.getByRole('list', { name: 'Results by Question' });
    await expect(results.getByRole('link')).toHaveCount(10);
    await expect(results.getByRole('link').first()).toHaveAccessibleName(
      /^Question 1, .* 16 Right, 0 Partly Right, 2 Not Right, 89% right\. Most Picked Wrong: “A pie chart” \(2\)\. Open/,
    );
    // The same each time Demo Mode is made (shared/seed-data.js, _demoFirstRight).
    await expect(results.getByRole('link').nth(3)).toContainText('“Tray C, week 3; Tray A, week 5” (12)');
    const { violations } = await new AxeBuilder({ page })
      .include('[aria-label="Results by Question"]')
      .withTags(['wcag2a', 'wcag2aa'])
      .disableRules('color-contrast')
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
    await results.getByRole('link').nth(3).click();
    await expect(page.getByRole('list', { name: 'Questions' }).locator('[aria-current]')).toContainText('Question 4');
  });

  test('a score can be typed, and a mark goes on to the next student by key (N11 N12 N13)', async ({ page }) => {
    await openQuiz(page, 'sci8-quiz-points-check');
    const score = page.getByRole('textbox', { name: /^Score for/ });
    await score.fill('7.5');
    await score.press('Enter');
    await expect(list(page).locator('[aria-current]')).toContainText('7.5 / ');
    await openQuiz(page, 'sci8-quiz-journal-check');
    const name = await page.getByRole('heading', { level: 2 }).innerText();
    await panel(page).getByRole('button', { name: 'Next Student' }).focus();
    await page.keyboard.press('i');
    await expect(page.getByRole('heading', { level: 2 })).not.toHaveText(name);
    await expect(who(page, name)).toContainText('Incomplete');
  });

  test('points and a comment still being typed are saved when Back, or a link, takes the page away (O5 O9)', async ({
    page,
  }) => {
    await openQuiz(page, PLANT);
    await who(page, 'Noor').click();
    const points = page.getByRole('textbox', { name: /^Points for Question 8/ });
    const comment = page.getByRole('textbox', { name: 'Comment for Noor on Question 8' });
    // As Back does: the page goes with the cursor still in the box.
    const leave = async () => {
      const link = page.getByRole('navigation').getByRole('link', { name: 'Assignments', exact: true });
      await link.evaluate(each => each.click());
      await expect(page.getByRole('article').first()).toBeVisible();
      await openQuiz(page, PLANT);
      await who(page, 'Noor').click();
    };
    await points.fill('1.5');
    await leave();
    await expect(points).toHaveValue('1.5');
    await button(page, 'Add a Comment for Question 8').click();
    await comment.fill('Say why.');
    await leave();
    await expect(comment).toHaveValue('Say why.');
  });

  test('gives a student a later day, and takes it off with Missing (P1 P2 P6 P7)', async ({ page }) => {
    await openQuiz(page, PLANT);
    await who(page, 'Hannah').click();
    await button(page, 'Writes Later').click();
    await expect(who(page, 'Hannah')).toContainText(/Writes \w+ \d+/);
    await expect(page.getByLabel('Day Hannah writes it')).toBeVisible();
    await page.getByRole('button', { name: /^Answers Wait for/ }).click();
    await page.getByRole('menuitem', { name: 'Mark Hannah Missing' }).click();
    await expect(who(page, 'Hannah')).toContainText('Missing');
    await button(page, 'Missing').click();
    await expect(who(page, 'Hannah')).toContainText('Not Sent');
  });

  /** What is saved for one student on one quiz. */
  const scoresOf = (page, id, first) =>
    page.evaluate(
      ([id, first]) => {
        const read = name => JSON.parse(localStorage.getItem(`gb-${name}-sci8`));
        const student = read('students').find(({ firstName }) => firstName === first);
        const own = (read('scores')[student.id] ?? []).filter(({ assessmentId }) => assessmentId === id);
        // Points are kept on each of its competencies.
        return [...new Set(own.map(({ score }) => score))];
      },
      [id, first],
    );

  // Colin's rule: "The second press of a double click counts for nothing", and "a second press of its own still clears"
  // (docs/decisions/2026-12-24-a-double-click-counts-once.md). Hannah has not sent either quiz, so nothing is saved first.
  // A level taken off is kept as 0. A Complete taken off is not: 1 is Complete, and 0 would be Incomplete.
  for (const { on, id, name, given, cleared } of [
    { on: 'a level', id: PLANT, name: 'Proficient', given: [3], cleared: [0] },
    { on: 'Complete', id: 'sci8-quiz-journal-check', name: 'Complete', given: [1], cleared: [] },
  ]) {
    const hannahs = async page => {
      await openQuiz(page, id);
      await who(page, 'Hannah').click();
      expect(await scoresOf(page, id, 'Hannah')).toEqual([]);
      return panel(page).getByRole('button', { name, exact: true }).first();
    };

    test(`a double click on ${on} saves it`, async ({ page }) => {
      await (await hannahs(page)).dblclick();
      await page.reload();
      expect(await scoresOf(page, id, 'Hannah')).toEqual(given);
    });

    test(`a click of its own on ${on} already saved clears it`, async ({ page }) => {
      const button = await hannahs(page);
      await button.click();
      await page.reload();
      expect(await scoresOf(page, id, 'Hannah')).toEqual(given);
      await button.click();
      await page.reload();
      expect((await scoresOf(page, id, 'Hannah')).filter(score => score !== null)).toEqual(cleared);
    });
  }

  test('a double click on Late saves Late', async ({ page, browserName }) => {
    // On Late nothing on the page moves, so the second press is on Late too. (On Excused the levels go, and the row with
    // Excused in it moves out from under it.)
    const statusNow = () =>
      page.evaluate(id => {
        const read = name => JSON.parse(localStorage.getItem(`gb-${name}-sci8`) ?? '{}');
        const noor = read('students').find(({ firstName }) => firstName === 'Noor').id;
        return read('statuses')[`${noor}:${id}`] ?? null;
      }, PLANT);
    await openQuiz(page, PLANT);
    await who(page, 'Noor').click();
    expect(await statusNow()).toBeNull();
    // On a slow computer the first press is still being handled as the second comes. Only Chrome can be slowed.
    const slowed = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
    await slowed?.send('Emulation.setCPUThrottlingRate', { rate: 12 });
    await button(page, 'Late').dblclick();
    await slowed?.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.reload();
    expect(await statusNow()).toBe('LATE');
  });

  test('one who never sent it can be given a grade, however it is scored, and Confirm leaves it alone (N17)', async ({
    page,
  }) => {
    const unsent = async id => {
      await openQuiz(page, id);
      const row = list(page)
        .getByRole('button', { name: /Not Sent$/ })
        .first();
      const first = (await row.innerText()).split(' ')[0];
      await row.click();
      return first;
    };
    const plant = await unsent(PLANT);
    const row = levels(page, 'Data Patterns');
    await row.getByRole('button', { name: 'Proficient' }).click();
    await expect.poll(() => scoresOf(page, PLANT, plant)).toEqual([3]);
    await page.getByRole('button', { name: /^Confirm \d+ Students$/ }).click();
    await answerYes(page, /^Confirm/);
    await expect(said(page, /levels confirmed\./)).toBeVisible();
    expect(await scoresOf(page, PLANT, plant)).toEqual([3]);
    await page.getByRole('tab', { name: 'By Competency' }).click();
    const inTable = page.getByRole('row', { name: new RegExp(`^${plant}`) });
    await expect(inTable.getByRole('button', { name: 'Proficient' })).toBeVisible();

    const points = await unsent('sci8-quiz-points-check');
    const score = page.getByRole('textbox', { name: /^Score for/ });
    await score.fill('9');
    await score.press('Enter');
    await expect.poll(() => scoresOf(page, 'sci8-quiz-points-check', points)).toEqual([9]);
    // Out of what the class is: one of the sample's questions, worth 1 of its 13, was dropped for everyone.
    await expect(who(page, points)).toContainText('9 / 12');
    await expect(who(page, 'Liam')).toContainText('/ 12');

    const journal = await unsent('sci8-quiz-journal-check');
    await panel(page).getByRole('button', { name: 'Complete', exact: true }).click();
    await expect(who(page, journal)).toContainText('Complete');
    await page.reload();
    await expect(who(page, journal)).toContainText('Complete');
  });

  test('the Overall Comment is the Grader’s own, for one who sent it and one who never did (N18)', async ({ page }) => {
    const onQuiz = page.getByRole('main').getByLabel('Overall Comment');
    const inGrader = grader(page).getByLabel('Overall Comment');
    const open = async (id, first) => {
      await openQuiz(page, PLANT, `&student=${id}`);
      await expect(page.getByRole('heading', { level: 2 })).toContainText(first);
    };
    // The Gradebook opens a quiz on its own page. With its questions put aside the same piece opens in the Grader.
    const putAside = isAside =>
      page.evaluate(
        ([id, isAside]) => {
          const store = JSON.parse(localStorage.getItem('gb-quizzes-sci8'));
          if (isAside) sessionStorage.setItem('aside', JSON.stringify(store.quizzes[id]));
          if (isAside) delete store.quizzes[id];
          else store.quizzes[id] = JSON.parse(sessionStorage.getItem('aside'));
          localStorage.setItem('gb-quizzes-sci8', JSON.stringify(store));
          // The piece remembers whose answers wait, which says it is a quiz.
          const pieces = JSON.parse(localStorage.getItem('gb-assessments-sci8'));
          delete pieces.find(each => each.id === id).quizAssessing;
          localStorage.setItem('gb-assessments-sci8', JSON.stringify(pieces));
        },
        [PLANT, isAside],
      );
    const openGrader = async first => {
      await putAside(true);
      await page.goto(`${NEW_APP}/gradebook`);
      await page.getByRole('gridcell', { name: new RegExp(`^${first} .*, Plant Growth Quick Check`) }).click();
      await expect(inGrader).toBeVisible();
    };
    for (const first of ['Noor', 'Hannah']) {
      const id = await page.evaluate(
        name => JSON.parse(localStorage.getItem('gb-students-sci8')).find(({ firstName }) => firstName === name).id,
        first,
      );
      await open(id, first);
      await expect(onQuiz).toHaveValue('');
      await onQuiz.fill(`${first} on paper. `);
      // Gone with the cursor still in the box, and no blur.
      await page.reload();
      await expect(onQuiz).toHaveValue(`${first} on paper.`);
      await openGrader(first);
      await expect(inGrader).toHaveValue(`${first} on paper.`);
      await inGrader.fill(`${first}, from the Grader.`);
      await grader(page).getByRole('button', { name: 'Done' }).click();
      await putAside(false);
      await open(id, first);
      await expect(onQuiz).toHaveValue(`${first}, from the Grader.`);
    }
    // A status leaves it open.
    await button(page, 'Excused').click();
    await expect(onQuiz).toHaveValue('Hannah, from the Grader.');
    await onQuiz.fill('');
    await onQuiz.blur();
    await page.reload();
    await expect(page.getByRole('heading', { level: 2 })).toContainText('Hannah');
    await expect(onQuiz).toHaveValue('');
  });

  test('Excused hides a sent quiz’s answers, and Excused again brings them back (N14 N16)', async ({ page }) => {
    await openQuiz(page, PLANT);
    await who(page, 'Hannah').click();
    const statuses = panel(page).getByRole('group', { name: 'Status' }).getByRole('button');
    await expect(statuses).toHaveText(['Missing', 'Excused', 'Writes Later']);
    await who(page, 'Noor').click();
    await expect(statuses).toHaveText(['Excused', 'Late']);
    const count = await answers(page).count();
    expect(count).toBe(10);
    const reopen = button(page, 'Reopen for Noor');
    await expect(reopen).toBeVisible();
    await button(page, 'Excused').click();
    await expect(answers(page)).toHaveCount(0);
    await expect(reopen).toHaveCount(0);
    await expect(levels(page, 'Data Patterns')).toHaveCount(0);
    await page.reload();
    await who(page, 'Noor').click();
    await expect(answers(page)).toHaveCount(0);
    await button(page, 'Excused').click();
    await expect(answers(page)).toHaveCount(count);
  });

  test('a by-level answer’s press saves its level, and the next takes it off; a removed comment stays gone (O6 O7 O10 S3)', async ({
    page,
  }) => {
    const sheet = 'sci8-quiz-growth-explain';
    await openQuiz(page, sheet, '&view=question');
    const question = number => page.getByRole('region', { name: `Question ${number}`, exact: true });
    await expect(question(1).getByRole('button', { name: 'Give Everyone Full Points' })).toBeVisible();
    await expect(question(4).getByRole('button', { name: 'Drop This Question' })).toBeVisible();
    await expect(question(4).getByRole('button', { name: 'Give Everyone Full Points' })).toHaveCount(0);
    await openQuiz(page, sheet);
    const name = await page.getByRole('heading', { level: 2 }).innerText();
    const level = page.getByRole('group', { name: `Level for Question 4, ${name}` });
    const on = level.getByRole('button', { pressed: true });
    if (await on.count()) await on.click();
    await expect(on).toHaveCount(0);
    await level.getByRole('button', { name: 'Proficient' }).click();
    await expect(on).toHaveText('Proficient');
    const descriptor = level.locator('xpath=following-sibling::p');
    await expect(descriptor).not.toBeEmpty();
    await page.reload();
    await expect(on).toHaveText('Proficient');
    await on.click();
    await expect(on).toHaveCount(0);
    await expect(descriptor).toHaveCount(0);
    await page.reload();
    await expect(level).toBeVisible();
    await expect(on).toHaveCount(0);

    await button(page, 'Add a Comment for Question 1').click();
    const comment = page.getByRole('textbox', { name: /^Comment for .* on Question 1$/ });
    await comment.fill('Say why.');
    await button(page, 'Only Me').click();
    await page.reload();
    await expect(comment).toHaveValue('Say why.');
    await button(page, 'Remove Comment for Question 1').click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(comment).toHaveCount(0);
    await page.reload();
    await expect(answers(page).first()).toBeVisible();
    await expect(comment).toHaveCount(0);

    await openQuiz(page, 'sci8-quiz-plant-words');
    const toAssess = answers(page).filter({ hasText: 'To Assess' });
    const waits = list(page)
      .getByRole('button', { name: /To Assess/ })
      .first();
    await waits.click();
    await expect(toAssess.first().getByRole('textbox', { name: /^Points for/ })).toBeVisible();
  });

  test('a Number with no unit has the points box, To Assess until it has some, and they stay (O6)', async ({
    page,
  }) => {
    await openQuiz(page, 'sci8-quiz-measuring');
    await expect(answers(page).first()).toBeVisible();
    // Only what the key can't mark has the box. The sample's teacher has given these their points.
    const box = answers(page)
      .first()
      .getByRole('textbox', { name: /^Points for Question 1/ });
    for (const row of await list(page).getByRole('button').all()) {
      await row.click();
      if (await box.count()) break;
    }
    const student = await page.getByRole('heading', { level: 2 }).innerText();
    await box.fill('');
    await box.press('Enter');
    await expect(answers(page).first()).toContainText('To Assess');
    await box.fill('0.5');
    await box.press('Enter');
    await expect(answers(page).first()).toContainText('0.5 / 1');
    await page.reload();
    await who(page, student).click();
    await expect(box).toHaveValue('0.5');
  });

  test('Give Everyone Full Points asks, leaves the total alone, and no one’s own change is offered over it or a drop (O13 S1 S3)', async ({
    page,
  }) => {
    await openQuiz(page, PLANT);
    await who(page, 'Noor').click();
    const tool = (name, number) => button(page, `${name} for Noor on Question ${number}`);
    await expect(tool('Doesn’t Count', 1)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Change Points.* Question 1$/ })).toHaveCount(1);
    await expect(page.getByRole('button', { name: /^Change Points.* Question 8$/ })).toHaveCount(0);
    await openQuiz(page, PLANT, '&view=question');
    const question = number => page.getByRole('region', { name: `Question ${number}`, exact: true });
    await question(1).getByRole('button', { name: 'Give Everyone Full Points' }).click();
    await expect(page.getByRole('alertdialog')).toContainText(
      'Give everyone 1 of 1 on Question 1, whatever they answered? You can put it back.',
    );
    await answerYes(page, 'Give Full Points');
    await expect(question(1)).toContainText('Full Points for Everyone');
    await question(2).getByRole('button', { name: 'Drop This Question' }).click();
    await answerYes(page, 'Drop Question');
    await page.getByRole('tab', { name: 'By Student' }).click();
    // Question 2, worth 2, is out of the 13. Question 1 still counts.
    await expect(who(page, 'Liam')).toContainText('/ 11');
    await who(page, 'Noor').click();
    await expect(page.getByRole('button', { name: /Count.* for Noor on Question 2$/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Change Points.* Question 2$/ })).toHaveCount(0);
  });

  test('says who the answers wait for before a Return, and Excuse or Take the Day Off lets them go (P7 P9)', async ({
    page,
  }) => {
    await openQuiz(page, PLANT);
    const waits = page.getByRole('button', { name: /^Answers Wait for/ });
    const choose = async name => {
      await waits.click();
      await page.getByRole('menuitem', { name }).click();
    };
    await who(page, 'Hannah').click();
    await button(page, 'Writes Later').click();
    await page.getByRole('button', { name: /^Confirm \d+ Students$/ }).click();
    await answerYes(page, /^Confirm/);
    await page.getByRole('button', { name: /^Return \d+ Graded$/ }).click();
    await expect(page.getByRole('alertdialog')).toContainText(/Hannah/);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
    await choose('Take Hannah’s Day Off');
    await expect(waits).not.toContainText('Hannah');
    await expect(who(page, 'Hannah')).toContainText('Not Sent');
    await button(page, 'Writes Later').click();
    await choose('Excuse Hannah');
    await expect(waits).not.toContainText('Hannah');
    await page.reload();
    await expect(who(page, 'Hannah')).toContainText('Excused');
  });

  test('Reopen asks, for a student who sent it and one who never did, and its box is never under the press (P10 P13 Q11 X12)', async ({
    page,
  }) => {
    await openQuiz(page, PLANT);
    for (const [name, isSent] of [
      ['Noor', true],
      ['Hannah', false],
    ]) {
      await who(page, name).click();
      const reopen = button(page, `Reopen for ${name}`);
      await reopen.click();
      const box = page.getByRole('alertdialog');
      await expect(box).toContainText(
        'gets one more try, even after the quiz closes. It stays open until they send it.',
      );
      await box.getByRole('button', { name: 'Reopen' }).click();
      await expect(reopen).toHaveCount(0);
      await page.reload();
      await who(page, name).click();
      await expect(panel(page)).toContainText('Reopened');
      await expect(answers(page)).toHaveCount(isSent ? 10 : 0);
    }
    // The box opens in the middle: a press there would answer it.
    await who(page, 'Liam').click();
    const reopen = button(page, 'Reopen for Liam');
    const yes = page.getByRole('alertdialog').getByRole('button', { name: 'Reopen' });
    await reopen.click();
    const { x, y, width, height } = await yes.boundingBox();
    const [left, top] = [x + width / 2, y + height / 2];
    await page.keyboard.press('Escape');
    await expect(yes).toHaveCount(0);
    await reopen.evaluate((each, at) => Object.assign(each.style, { position: 'fixed', zIndex: 9, ...at }), {
      left: `${left - 40}px`,
      top: `${top - 16}px`,
    });
    await page.mouse.click(left, top);
    await expect(yes).toBeVisible();
    const now = await yes.boundingBox();
    expect(left >= now.x && left <= now.x + now.width && top >= now.y && top <= now.y + now.height).toBe(false);
  });

  test('too few questions suggest no level, but one can be picked; an answer from before a change says so (K11 N9)', async ({
    page,
  }) => {
    const words = 'sci8-quiz-plant-words';
    await openQuiz(page, words);
    const line = levels(page, '.*').first();
    await expect(panel(page).getByText('Too Few Questions').first()).toBeVisible();
    await expect(line.getByTitle('Suggested, not saved')).toHaveCount(0);
    await line.getByRole('button', { name: 'Developing' }).click();
    await page.reload();
    await expect(line.getByRole('button', { pressed: true })).toHaveText('Developing');
    await expect(page.getByText('Answered Before the Change')).toHaveCount(0);
    await page.evaluate(id => {
      const all = JSON.parse(localStorage.getItem('gb-quiz-tries-sci8'));
      for (const { tries } of Object.values(all[id]))
        for (const each of tries ?? []) each.answers[0].before_change = true;
      localStorage.setItem('gb-quiz-tries-sci8', JSON.stringify(all));
    }, words);
    await page.reload();
    await expect(answers(page).first()).toContainText('Answered Before the Change');
    await expect(answers(page).nth(1)).not.toContainText('Answered Before the Change');
  });

  test('Show Answers to Everyone is there only with Corrections on, asks, and is gone for good (I10 V8 V10)', async ({
    page,
  }) => {
    await openQuiz(page, PLANT);
    const show = button(page, 'Show Answers to Everyone');
    await expect(answers(page).first()).toBeVisible();
    await expect(show).toHaveCount(0);
    await page.evaluate(id => {
      const store = JSON.parse(localStorage.getItem('gb-quizzes-sci8'));
      store.quizzes[id].quiz.corrections = 'half';
      localStorage.setItem('gb-quizzes-sci8', JSON.stringify(store));
    }, PLANT);
    await page.reload();
    await show.click();
    await expect(page.getByRole('alertdialog')).toContainText('No one can send fixes after this.');
    await answerYes(page, 'Show Answers');
    await expect(show).toHaveCount(0);
    await page.reload();
    await expect(answers(page).first()).toBeVisible();
    await expect(show).toHaveCount(0);
    await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=${PLANT}`);
    const row = page.getByRole('button', { name: /^Corrections/ });
    await expect(row).toContainText('Answers Shown');
    await row.click();
    await expect(page.getByText('Answers Shown to Everyone')).toBeVisible();
  });

  test('a Blanks question worth 0 points still says who had only part of it right, By Question and By Student', async ({
    page,
  }) => {
    const CELLS = 'sci8-quiz-plant-cells';
    const PROMPT = 'Fill in the blanks about how plants make food.';
    const question = page.getByRole('region', { name: 'Question 1', exact: true });
    const signs = question.locator('li[data-glide]').getByRole('img');
    // Three students had one of its two blanks right.
    const isAsAnswered = async () => {
      await expect(question).toContainText(PROMPT);
      await expect(question).toContainText('3 of 6 right');
      await expect(question).toContainText('3 Other Answers');
      await expect(signs).toHaveCount(2);
      await expect(signs.first()).toHaveAccessibleName('Right');
      await expect(signs.last()).toHaveAccessibleName('Partly Right');
    };
    await openQuiz(page, CELLS, '&view=question');
    await isAsAnswered();
    await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=${CELLS}`);
    await page.locator('[data-row]').filter({ hasText: PROMPT }).click();
    await page.getByRole('textbox', { name: 'Points', exact: true }).fill('0');
    await page.getByRole('button', { name: /^Save/ }).click();
    await expect(page).not.toHaveURL(/assignments\/new/);
    await openQuiz(page, CELLS, '&view=question');
    await expect(question.getByRole('textbox', { name: /^Points for This Answer/ })).toHaveValue('0');
    if (!ON_LIVE_LAYER) {
      // The old data layer isn't changed: it reads every answer to such a question as Right.
      await expect(question).toContainText('6 of 6 right');
      await expect(signs).toHaveCount(1);
      await expect(signs).toHaveAccessibleName('Right');
      return;
    }
    await isAsAnswered();
    await button(page, 'Show the 3 other answers').click();
    await question.locator('li[data-glide]').last().getByRole('listitem').first().getByRole('button').first().click();
    await expect(answers(page).first()).toContainText(PROMPT);
    await expect(answers(page).first()).toContainText('0 / 0');
    await expect(answers(page).first().getByRole('img').first()).toHaveAccessibleName('Partly Right');
  });

  test('passes the accessibility check, but for the colours that wait on the owner', async ({ page }) => {
    for (const asks of ['', '&view=question', '&view=competency']) {
      await openQuiz(page, PLANT, asks);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Plant Growth Quick Check');
      await expect(page.getByRole('main').getByText('Question').or(page.getByRole('table')).first()).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .disableRules('color-contrast')
        .analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
    }
  });
});

test.describe('signed in', () => {
  const id = n => `e2e00000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
  const [CID, SID, FIRST, SECOND, OTHER_CLASS] = [1, 2, 3, 4, 5].map(id);

  /** Two quizzes of one class. `held` names the quizzes whose answers wait for `window.__land(id)`. */
  async function openSignedIn(page, held = []) {
    await mockAuth(page);
    await page.addInitScript(
      ([cid, other, course, student, quizzes, waits, question]) => {
        const put = (key, value) => localStorage.setItem(key, JSON.stringify(value));
        put('gb-courses', { [cid]: { ...course, id: cid }, [other]: { ...course, id: other, name: 'Other' } });
        put('gb-config', { activeCourse: cid });
        for (const each of [cid, other]) {
          put('gb-students-' + each, [student]);
          put('gb-courseconfig-' + each, { student_page_enabled: true });
          put('gb-bundle-meta-' + each, { studentPage: true });
        }
        put(
          'gb-assessments-' + cid,
          quizzes.map(quiz => ({ id: quiz, title: 'Quiz ' + quiz.slice(-1), date: '2026-11-01', tagIds: [] })),
        );
        window.__failTries = false;
        window.__asked = [];
        window.__sent = [];
        const landed = {};
        window.__land = quiz => landed[quiz]();
        const { rpc } = window._supabase;
        window._supabase.rpc = async (name, params) => {
          const quiz = params?.p_assessment_id;
          window.__asked.push(name);
          window.__sent.push([name, params]);
          if (name === 'list_quiz') {
            if (!quizzes.includes(quiz)) return { data: null, error: { code: 'P0002', message: 'not found' } };
            const one = { id: question, position: 1, kind: 'text', prompt: 'Ask', points: 2, key: { answer: null } };
            return { data: { quiz: { tries: 1 }, questions: [one], archived: [] }, error: null };
          }
          if (name !== 'list_quiz_tries') return rpc(name, params);
          if (waits.includes(quiz)) await new Promise(resolve => (landed[quiz] = resolve));
          if (window.__failTries) return { data: null, error: { code: '500', message: 'broken' } };
          const answer = { question_id: question, answer: 'Said on ' + quiz.slice(-1) };
          const sent = { attempt_id: question, try: 1, sent_at: '2026-11-02T18:00:00Z', answers: [answer] };
          return { data: { students: [{ enrollment_id: student.id, sent: 1, tries: [sent] }] }, error: null };
        };
      },
      [CID, OTHER_CLASS, TEST_COURSE, { ...TEST_STUDENTS[0], id: SID }, [FIRST, SECOND], held, id(9)],
    );
    await page.goto(`${NEW_APP}/quizzes?course=${CID}&open=${FIRST}`);
  }
  /** To another address without loading the app afresh. */
  const move = (page, asks) =>
    page.evaluate(to => {
      const link = Object.assign(document.createElement('a'), { href: '/quizzes?' + to });
      document.querySelector('main').append(link);
      link.click();
    }, asks);

  test('answers that arrive late never show under another quiz, nor in another class (M5 X3)', async ({ page }) => {
    await openSignedIn(page, [FIRST]);
    await expect(page.getByText('Reading the answers…')).toBeVisible();
    await move(page, `course=${CID}&open=${SECOND}`);
    await expect(answers(page)).toContainText('Said on 4');
    await page.evaluate(quiz => window.__land(quiz), FIRST);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quiz 4');
    await expect(answers(page)).toContainText('Said on 4');
    await expect(page.getByText('Said on 3')).toHaveCount(0);
    await move(page, `course=${OTHER_CLASS}&open=${SECOND}`);
    await expect(page.getByText('This quiz isn’t in the class.')).toBeVisible();
    await expect(page.getByText('Said on 4')).toHaveCount(0);
  });

  test('says so when the answers can’t be read, and Try Again brings them (X3)', async ({ page }) => {
    await openSignedIn(page, [FIRST]);
    await expect(page.getByText('Reading the answers…')).toBeVisible();
    await page.evaluate(quiz => {
      window.__failTries = true;
      window.__land(quiz);
    }, FIRST);
    await expect(page.getByRole('alert')).toContainText('The answers could not be read.');
    await expect(page.getByText('Not Sent')).toHaveCount(0);
    await page.evaluate(() => (window.__failTries = false));
    await button(page, 'Try Again').click();
    await page.waitForFunction(() => window.__asked.filter(name => name === 'list_quiz_tries').length > 1);
    await page.evaluate(quiz => window.__land(quiz), FIRST);
    await expect(answers(page)).toContainText('Said on 3');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('sends the points for a written answer once, for that try and question (O3 O5)', async ({ page }) => {
    await openSignedIn(page);
    const box = page.getByRole('textbox', { name: /^Points for Question 1/ });
    await box.fill('1.5');
    await box.press('Enter');
    await expect(who(page, '')).not.toContainText('To Assess');
    const sent = () =>
      page.evaluate(() => window.__sent.filter(([name]) => /quiz/.test(name) && !name.startsWith('list_')));
    await expect.poll(sent).toHaveLength(1);
    const [[name, params]] = await sent();
    expect(name).toBe('mark_quiz_answer');
    expect(params).toMatchObject({ p_attempt_id: id(9), p_question_id: id(9), p_points: 1.5 });
  });
});
