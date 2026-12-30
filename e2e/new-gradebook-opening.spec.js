// Opening the rebuilt Gradebook (features/gradebook/), and its Class Average. Each test names the lines of
// docs/plans/gradebook-parity.md it holds.
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';
import { keptHere, NEW_APP, NO_PAGE_OFFLINE } from './new-app.js';
import { chooseCell } from './new-grader.js';

const grid = page => page.getByRole('grid', { name: 'Scores' });
const cell = (page, who, work) => page.getByRole('gridcell', { name: `${who}, ${work}:` });
const title = (page, work) => page.getByRole('columnheader').filter({ hasText: work });
const average = (page, work) => page.getByRole('button', { name: `Class Results for ${work}` });
const classAverage = page => page.getByRole('rowheader').filter({ hasText: 'Class Average' });
const classes = page => page.getByLabel('Select course');
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const show = (page, name) => page.getByRole('group', { name: 'Show' }).getByRole('button', { name });
const size = async page => [
  await grid(page).getAttribute('aria-rowcount'),
  await grid(page).getAttribute('aria-colcount'),
];

const pupil = (id, firstName, lastName) => ({ id, firstName, lastName, sortName: `${lastName} ${firstName}` });
const AVA = pupil('ava', 'Ava', 'Adams');
const BEN = pupil('ben', 'Ben', 'Brown');
const CAL = pupil('cal', 'Cal', 'Chen');
const DEE = pupil('dee', 'Dee', 'Dhillon');
const essay = { id: 'essay', title: 'Essay', date: '2026-10-10', type: 'summative', tagIds: ['QAP', 'PI'] };
const quiz = { id: 'quiz', title: 'Quiz', date: '2026-10-11', type: 'summative', scoreMode: 'points', maxPoints: 10 };
/** A score, on the work's own day: the live layer keeps no other (layer/grades). */
const DAYS = { essay: essay.date, quiz: quiz.date, later: '2026-11-20' };
const mark = (assessmentId, score, tagId = assessmentId) => ({
  assessmentId,
  tagId,
  score,
  date: DAYS[assessmentId],
  type: 'summative',
});

/** The class's own, not its curriculum's. */
const COMPETENCIES = { ...TEST_LEARNING_MAP, _customized: true };

/** Demo Mode with these classes in place of its own, the first one open. Each holds its parts by their saved names. */
async function openWith(page, made) {
  await page.goto(NEW_APP + '/login.html?demo=1');
  await expect(page.getByRole('complementary').getByRole('listitem')).toHaveCount(27);
  await putIn(page, made);
}

/** These classes in place of those in Demo Mode now. */
async function putIn(page, made) {
  await page.evaluate(list => {
    const courses = list.map(({ id, name, style = 'proficiency' }) => [id, { id, name, gradingSystem: style }]);
    localStorage.setItem('gb-courses', JSON.stringify(Object.fromEntries(courses)));
    for (const { id, copies, parts = {} } of list) {
      for (const key of Object.keys(localStorage).filter(name => copies && name.endsWith(`-${copies}`)))
        localStorage.setItem(key.slice(0, -copies.length) + id, localStorage.getItem(key));
      for (const [part, value] of Object.entries(parts))
        localStorage.setItem(`gb-${part}-${id}`, JSON.stringify(value));
    }
  }, made);
  await page.goto(NEW_APP + '/gradebook');
  await expect(classes(page)).toBeVisible();
}

/** Demo Mode's class twice over: what was chosen in one would show in the other. */
const TWINS = [
  { id: 'sci8', name: 'First Class' },
  { id: 'twin', name: 'Second Class', copies: 'sci8' },
];

/** Uses the sort, Show, a filter and the search, each leaving less on screen. */
async function narrow(page) {
  await page.locator('button[title*="Last Name"]').click();
  const all = await size(page);
  await show(page, /^To Grade/).click();
  await expect.poll(() => size(page)).not.toEqual(all);
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Quizzes & Checks' }).click();
  await page.keyboard.press('Escape');
  await page.getByLabel('Search students').fill('a');
  await expect(page.getByRole('button', { name: /^Remove Filter/ })).toBeVisible();
}

async function expectFresh(page, all, first) {
  await expect.poll(() => size(page)).toEqual(all);
  await expect(page.getByRole('button', { name: /^Remove Filter/ })).toHaveCount(0);
  await expect(page.getByLabel('Search students')).toHaveValue('');
  await expect(show(page, 'All')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('rowheader').first()).toHaveText(first);
}

test.beforeEach(({ page }) => page.setViewportSize({ width: 5000, height: 1500 })); // wide enough to draw every column

test('shows the year so far, with no term to pick and none carried over (A3)', async ({ page }) => {
  const terms = [
    { ordinal: 1, label: 'Term 1', starts_on: '2026-09-01', ends_on: '2026-10-31' },
    { ordinal: 2, label: 'Term 2', starts_on: '2026-11-01', ends_on: '2027-01-31' },
  ];
  const later = { ...quiz, id: 'later', title: 'Later Quiz', date: DAYS.later };
  const parts = {
    students: [AVA],
    assessments: [quiz, later],
    scores: { ava: [mark('quiz', 5), mark('later', 10)] },
    courseconfig: { reportingTerms: terms },
  };
  await openWith(page, [{ id: 'eng', name: 'English 12', style: 'letter', parts }]);
  // Names this short once left the grid blank: it measured itself before it was on the page.
  await expect(title(page, 'Quiz')).toHaveCount(2);
  // Term 1 alone would be 50%, and Term 2 alone 100%.
  await expect(page.getByRole('rowheader').filter({ hasText: 'Ava' })).toContainText('75%');
  await expect(page.getByRole('combobox')).toHaveCount(1);
  await expect(page.locator('main')).not.toContainText(/Term \d/);

  // A term chosen on another page, as Reports does, is not the Gradebook's.
  await tab(page, 'Dashboard').click();
  await expect(grid(page)).toHaveCount(0);
  await page.evaluate(() => window.setActiveTerm('eng', 1));
  expect(await page.evaluate(() => window.getActiveTerm('eng')?.ordinal)).toBe(1);
  await tab(page, 'Gradebook').click();
  await expect(page.getByRole('rowheader').filter({ hasText: 'Ava' })).toContainText('75%');
});

/** Two classes; the second has two students of its own, and its Essay is on Questioning. */
const LINKED = [
  { id: 'one', name: 'First Class', parts: { students: [CAL], assessments: [quiz] } },
  {
    id: 'two',
    name: 'Second Class',
    parts: { students: [AVA, BEN, DEE], assessments: [quiz, essay], learningmap: COMPETENCIES },
  },
];
const names = page => page.getByRole('rowheader').filter({ hasNotText: 'Class Average' });
const link = (page, asks) => page.goto(`${NEW_APP}/gradebook?${asks}`);

test('a link opens its class on its students and its one competency, until they are let go (A2)', async ({ page }) => {
  await openWith(page, LINKED);
  const section = await page.evaluate(() => window.getSections('two').find(each => each.tags[0].id === 'QAP').id);
  const isNarrowed = async () => {
    await expect(classes(page)).toHaveValue('two');
    await expect(names(page)).toHaveText([/^Ava/, /^Dee/]);
    await expect(page.getByText('Showing 2 Students')).toBeVisible();
    await expect(title(page, 'Essay')).toHaveCount(1);
    await expect(title(page, 'Quiz')).toHaveCount(0);
  };
  await link(page, `course=two&students=ava,dee&section=${section}`);
  await isNarrowed();
  await page.reload();
  await isNarrowed();

  // Another class and back starts afresh (A5), and so does a reload.
  await classes(page).selectOption('First Class');
  await expect(names(page)).toHaveText([/^Cal/]);
  await classes(page).selectOption('Second Class');
  await expect(names(page)).toHaveCount(3);
  await expect(title(page, 'Quiz')).toHaveCount(1);
  await page.reload();
  await expect(names(page)).toHaveCount(3);

  // A class that isn't this teacher's leaves the one open as it was.
  await link(page, 'course=nobodys&students=ava');
  await expect(page).toHaveURL(/\/gradebook$/);
  await expect(classes(page)).toHaveValue('two');
  await expect(names(page)).toHaveCount(3);
});

test('Clear Filters leaves a link’s students as they are, after a reload too (A2)', async ({ page }) => {
  await openWith(page, LINKED);
  await link(page, 'course=two&students=ava,dee');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  const panel = page.getByRole('group', { name: 'Filter', exact: true });
  await panel.getByRole('checkbox').first().click();
  await panel.getByRole('button', { name: 'Clear Filters' }).click();
  await page.reload();
  await expect(names(page)).toHaveText([/^Ava/, /^Dee/]);
});

test('a link to students no longer in the class says so, with Show All Students (A10)', async ({ page }) => {
  await openWith(page, LINKED);
  await link(page, 'course=two&students=cal,gone');
  await expect(page.getByText('None of these students are in this class.')).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Show All Students' }).last().click();
  await expect(names(page)).toHaveCount(3);
  await page.reload();
  await expect(names(page)).toHaveCount(3);
});

test('leaves a draft out until it is assigned (A4)', async ({ page }) => {
  const parts = { students: [AVA], assessments: [quiz, { ...essay, isDraft: true }], learningmap: COMPETENCIES };
  await openWith(page, [{ id: 'eng', name: 'English 9', parts }]);
  await expect(title(page, 'Quiz')).toHaveCount(1);
  await expect(title(page, 'Essay')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Competencies' }).click();
  await expect(page.getByRole('columnheader').filter({ hasText: 'Quiz' })).not.toHaveCount(0);
  await expect(page.getByRole('columnheader').filter({ hasText: 'Essay' })).toHaveCount(0);

  // Not from the link again: on the live layer that keeps what was done in Demo Mode, and Reset Demo Data is what clears it.
  await putIn(page, [{ id: 'eng', name: 'English 9', parts: { ...parts, assessments: [quiz, essay] } }]);
  await expect(title(page, 'Essay')).toHaveCount(1);
});

test('another class starts with no search, filters, sort or Show, and so does the first again (A5)', async ({
  page,
}) => {
  await openWith(page, TWINS);
  const [all, first] = [await size(page), await page.getByRole('rowheader').first().textContent()];
  await narrow(page);
  for (const name of ['Second Class', 'First Class']) {
    await classes(page).selectOption(name);
    await expect(classes(page).getByRole('option', { selected: true })).toHaveText(name);
    await expectFresh(page, all, first);
  }
});

test('each visit starts with no search, filters, sort or Show (A7)', async ({ page }) => {
  await openWith(page, TWINS);
  const [all, first] = [await size(page), await page.getByRole('rowheader').first().textContent()];
  await narrow(page);
  await tab(page, 'Dashboard').click();
  await expect(grid(page)).toHaveCount(0);
  await tab(page, 'Gradebook').click();
  await expectFresh(page, all, first);
});

test('a click on a filter, another class or another page saves the score being typed (A6)', async ({ page }) => {
  await openWith(page, TWINS);
  const score = cell(page, 'Mateo Cruz', 'Cell Structure Quiz');
  const type = async digit => {
    await chooseCell(score);
    await page.keyboard.press(digit);
    await expect(score.getByRole('spinbutton')).toHaveValue(digit);
  };
  await type('3');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Labs & Investigations' }).click();
  await expect(score).toHaveCount(0);
  await page.getByRole('button', { name: /^Remove Filter/ }).click();
  await expect(score).toHaveText(/^3/);

  await type('4');
  await classes(page).click();
  await classes(page).selectOption('Second Class');
  await expect(score).toHaveText(/^9/);
  await classes(page).selectOption('First Class');
  await expect(score).toHaveText(/^4/);

  await type('5');
  await tab(page, 'Dashboard').click();
  await expect(grid(page)).toHaveCount(0);
  await page.reload();
  await tab(page, 'Gradebook').click();
  await expect(score).toHaveText(/^5/);
});

/** Types in a cell and leaves its box open. */
async function typeInto(score, keys) {
  await chooseCell(score);
  await score.page().keyboard.type(keys);
  await expect(score.getByRole('spinbutton')).toBeFocused();
}
/** Presses a button with no click, so the box has no chance to lose the keyboard first. */
const pressUnseen = button => button.evaluate(element => element.click());

test('Back saves the score being typed, once, and not a typo or one left with Escape (part of A6)', async ({
  page,
}) => {
  const parts = { students: [AVA], assessments: [quiz], scores: { ava: [mark('quiz', 9)] } };
  await openWith(page, [{ id: 'eng', name: 'English 9', parts }]);
  const score = cell(page, 'Ava Adams', 'Quiz');
  /** Back to the Dashboard, then the Gradebook again, read from the saved copy. */
  const goBack = async () => {
    await page.goBack();
    await expect(page).toHaveURL(/\/dashboard$/);
    await tab(page, 'Gradebook').click();
  };
  await tab(page, 'Dashboard').click();
  await tab(page, 'Gradebook').click();

  await typeInto(score, '8-5');
  await goBack();
  await expect(score).toHaveText('9');
  await typeInto(score, '5');
  await page.keyboard.press('Escape');
  await goBack();
  await expect(score).toHaveText('9');

  await typeInto(score, '5');
  await goBack();
  await expect(score).toHaveText(/^5/);
  // Saved twice, one Undo would leave the 5.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(score).toHaveText('9');

  await typeInto(score, '6');
  await goBack();
  await expect(score).toHaveText(/^6/);
  await page.reload();
  await expect(score).toHaveText(/^6/);

  await page.getByRole('tab', { name: 'Competencies' }).click();
  await typeInto(score, '4');
  await goBack();
  await expect(score).toHaveText(/^4/);
});

test('⌘Z after coming Back by keyboard chooses the cell it put back, and Tab the first (J2)', async ({ page }) => {
  await openWith(page, TWINS);
  const score = cell(page, 'Mateo Cruz', 'Cell Structure Quiz');
  const before = await score.textContent();
  await typeInto(score, '3');
  await page.keyboard.press('Enter');
  await expect(score).toHaveText(/^3/);
  await tab(page, 'Dashboard').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goBack();
  await expect(score).toHaveText(/^3/);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(score).toHaveText(before);
  await expect(grid(page)).toHaveAttribute('aria-activedescendant', await score.getAttribute('id'));

  await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(grid(page)).toBeFocused();
  await expect(grid(page)).toHaveAttribute(
    'aria-activedescendant',
    await page.getByRole('gridcell').first().getAttribute('id'),
  );
});

test('a class, view or filter that changes under the box saves the score being typed (part of A6)', async ({
  page,
}) => {
  await openWith(page, TWINS);
  const score = cell(page, 'Mateo Cruz', 'Cell Structure Quiz');
  await typeInto(score, '3');
  await classes(page).selectOption('Second Class');
  await expect(score).toHaveText(/^9/);
  await classes(page).selectOption('First Class');
  await expect(score).toHaveText(/^3/);

  await typeInto(score, '4');
  await pressUnseen(page.getByRole('tab', { name: 'Competencies' }));
  await pressUnseen(page.getByRole('tab', { name: 'Scores' }));
  await expect(score).toHaveText(/^4/);

  await typeInto(score, '6');
  await pressUnseen(show(page, /^To Grade/));
  await expect(score).toHaveCount(0);
  await pressUnseen(show(page, 'All'));
  await expect(score).toHaveText(/^6/);
});

test('closing or reloading the page saves the score being typed (part of A6)', async ({ page }) => {
  await openWith(page, TWINS);
  const score = cell(page, 'Mateo Cruz', 'Cell Structure Quiz');
  await typeInto(score, '3');
  await page.reload();
  await expect(score).toHaveText(/^3/);
});

test('says what a class is missing, and how to add it (A8)', async ({ page }) => {
  await openWith(page, [
    { id: 'none', name: 'Nothing Yet' },
    { id: 'work', name: 'Only Work', parts: { assessments: [quiz] } },
    { id: 'people', name: 'Only Students', parts: { students: [AVA] } },
  ]);
  const addStudents = page.getByRole('link', { name: 'Add Students' });
  await expect(page.getByText('This class has no students or assessments yet.')).toBeVisible();
  await expect(addStudents).toHaveAttribute('href', '/class-settings?manage=students&course=none');
  await classes(page).selectOption('Only Work');
  await expect(page.getByText('No students in this class yet.')).toBeVisible();
  await expect(addStudents).toHaveAttribute('href', '/class-settings?manage=students&course=work');
  await classes(page).selectOption('Only Students');
  await expect(page.getByText('No assessments in this class yet. Add one with + New Assessment.')).toBeVisible();
  await expect(addStudents).toHaveCount(0);
  await expect(page.getByRole('link', { name: '+ New Assessment' })).toHaveAttribute('href', /course=people$/);
  await expect(page.getByRole('grid')).toHaveCount(0);
});

test('a class not on this device is loading until the server answers, not empty (A8)', async ({ page }) => {
  const [first, next] = [1, 2].map(n => `e2e00000-0000-4000-8000-00000000001${n}`);
  await mockAuth(page);
  await page.addInitScript(
    ({ courses, open, late }) => {
      const { rpc } = window._supabase;
      const answers = new Promise(resolve => (window.answerNow = resolve));
      window._supabase.rpc = async (name, asks) => {
        if (name === 'get_class_bundle' && asks.p_course_id === late) await answers;
        return rpc(name, asks);
      };
      localStorage.setItem('gb-courses', JSON.stringify(courses));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: open }));
    },
    {
      courses: { [first]: { id: first, name: 'First Class' }, [next]: { id: next, name: 'Next Class' } },
      open: first,
      late: next,
    },
  );
  await page.goto(NEW_APP + '/gradebook');
  const isEmpty = page.getByText('This class has no students or assessments yet.');
  await expect(isEmpty).toBeVisible();
  await classes(page).selectOption('Next Class');
  await expect(page.getByText('Loading this class…')).toBeVisible();
  await expect(isEmpty).toBeHidden();
  await expect(page.getByRole('link', { name: 'Add Students' })).toHaveCount(0);
  await page.evaluate(() => window.answerNow());
  await expect(isEmpty).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add Students' })).toHaveAttribute('href', new RegExp(`course=${next}`));
});

const [HERE, LATE] = [1, 2].map(n => `e2e00000-0000-4000-8000-00000000002${n}`);
/** Two classes. The server can't be reached for the second, which has Ava and a quiz and no copy on this device. It is
    the one open at the end. */
async function openFailed(page) {
  await mockAuth(page);
  await page.addInitScript(
    ([here, late, parts]) => {
      const { rpc } = window._supabase;
      window.__e2eFailReads = [late];
      window._supabase.rpc = async (name, asks) => {
        if (name === 'get_class_bundle' && asks.p_course_id === late && window.answer) {
          window.asked += 1;
          await window.answered;
        }
        return rpc(name, asks);
      };
      const courses = { [here]: { id: here, name: 'First Class' }, [late]: { id: late, name: 'Late Class' } };
      localStorage.setItem('gb-courses', JSON.stringify(courses));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: here }));
      for (const [part, value] of Object.entries(parts))
        localStorage.setItem(`gb-${part}-${late}`, JSON.stringify(value));
    },
    [HERE, LATE, { students: [AVA], assessments: [quiz] }],
  );
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByText('This class has no students or assessments yet.')).toBeVisible();
  // The server has read what it holds.
  await page.evaluate(
    late => ['students', 'assessments'].forEach(p => localStorage.removeItem(`gb-${p}-${late}`)),
    LATE,
  );
  await classes(page).selectOption('Late Class');
  await expect(failure(page)).toBeVisible();
}
const failure = page => page.getByRole('main').getByRole('alert').filter({ hasText: /load/i });
const tryAgain = page => page.getByRole('main').getByRole('button', { name: 'Try Again' });
const tryingAgain = page => page.getByRole('main').getByRole('button', { name: 'Trying Again…' });
/** Presses Try Again, with the keyboard unless told how. The server is slow: it answers when `answer` is called. */
async function pressTryAgain(page, press = () => page.keyboard.press('Enter')) {
  await page.evaluate(() => {
    window.asked = 0;
    window.answered = new Promise(resolve => (window.answer = resolve));
  });
  await tryAgain(page).focus();
  await press();
  await expect.poll(() => page.evaluate(() => window.asked)).toBe(1);
}
/** The server answers: with the class, or that it still can't be reached. */
const answer = (page, arrives) =>
  page.evaluate(arrives => {
    if (arrives) window.__e2eFailReads = null;
    window.answer();
  }, arrives);

test('Try Again brings a class that didn’t load, asks once, and keeps the keyboard (A8)', async ({ page }) => {
  await openFailed(page);
  const middle = ({ x, y, width }) => [x + width / 2, y];
  const before = middle(await tryAgain(page).boundingBox());
  await pressTryAgain(page, async () => {
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
  });
  await expect(tryingAgain(page)).toBeFocused();
  await expect(tryingAgain(page)).toHaveAttribute('aria-disabled', 'true');
  const [across, down] = middle(await tryingAgain(page).boundingBox());
  expect(across).toBeCloseTo(before[0], 0);
  expect(down).toBeCloseTo(before[1], 0);
  await answer(page, true);
  await expect(names(page)).toHaveText([/^Ava/]);
  expect(await page.evaluate(() => window.asked)).toBe(1);
  await expect(tryAgain(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Gradebook', level: 1 })).toBeFocused();
});

test('Try Again that fails too says so again, and can be pressed again (A8)', async ({ page }) => {
  await openFailed(page);
  const words = await failure(page).textContent();
  await failure(page).evaluate(element => (element.dataset.before = ''));
  await pressTryAgain(page);
  await answer(page, false);
  await expect(tryAgain(page)).toHaveAttribute('aria-disabled', 'false');
  // A new alert, so a screen reader says the same words again.
  await expect(failure(page)).not.toHaveAttribute('data-before');
  await expect(failure(page)).toHaveText(words);
  await expect(tryAgain(page)).toBeFocused();
  await pressTryAgain(page, () => tryAgain(page).dblclick());
  await answer(page, true);
  await expect(names(page)).toHaveText([/^Ava/]);
  expect(await page.evaluate(() => window.asked)).toBe(1);
});

test('a class that didn’t load says so in the approved words, on a card clear of both edges of a phone (A8)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await openFailed(page);
  await expect(failure(page).locator('p')).toHaveText([
    'This Class Didn’t Load',
    'Check your internet connection, then try again. Nothing you saved is lost.',
  ]);
  // The page of the class being left says it too, for a moment, while main is still inert: measured there it can be gone.
  await expect(page.locator('main[inert]')).toHaveCount(0);
  const card = await failure(page).locator('..').boundingBox();
  expect(card.x).toBeGreaterThanOrEqual(12);
  expect(card.x + card.width).toBeLessThanOrEqual(400 - 12);
});

test('an answer to Try Again that comes after another class was picked leaves that class alone (A8)', async ({
  page,
}) => {
  await openFailed(page);
  await pressTryAgain(page);
  await classes(page).selectOption('First Class');
  const isEmpty = page.getByText('This class has no students or assessments yet.');
  await expect(isEmpty).toBeVisible();
  await classes(page).focus();
  await answer(page, true);
  await expect.poll(() => page.evaluate(id => window.getStudents(id).length, LATE)).toBe(1);
  await expect(isEmpty).toBeVisible();
  await expect(classes(page)).toBeFocused();
  await expect(classes(page)).toHaveValue(HERE);
  await classes(page).selectOption('Late Class');
  await expect(names(page)).toHaveText([/^Ava/]);
});

test('a signed-in teacher’s score is sent, and one typed offline is kept and sent later (A11)', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
  // Ids the server gave: only their marks are sent, and only their class opens from a saved copy.
  const [id, ava, ben, work] = [1, 2, 3, 4].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
  await mockAuth(page);
  await page.addInitScript(
    ({ course, parts }) => {
      const client = window._supabase;
      const ask = client.rpc;
      client.rpc = (...asked) =>
        navigator.onLine ? ask(...asked) : Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
      if (sessionStorage.getItem('e2e-visited')) return;
      sessionStorage.setItem('e2e-visited', '1');
      localStorage.setItem('gb-courses', JSON.stringify({ [course.id]: course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: course.id }));
      for (const [part, value] of Object.entries(parts))
        localStorage.setItem(`gb-${part}-${course.id}`, JSON.stringify(value));
    },
    {
      course: { id, name: 'English 9', gradingSystem: 'proficiency' },
      parts: {
        students: [
          { ...AVA, id: ava },
          { ...BEN, id: ben },
        ],
        assessments: [{ ...quiz, id: work }],
      },
    },
  );
  /** The scores the server was sent, by student. */
  const sent = () =>
    page.evaluate(() =>
      window.__e2eRpcLog
        .filter(({ name, ok }) => name === 'upsert_score' && ok)
        .map(({ params }) => [params.p_enrollment_id, params.p_value]),
    );
  const type = async (who, digit) => {
    await chooseCell(cell(page, who, 'Quiz'));
    await page.keyboard.press(digit);
    await page.keyboard.press('Tab');
    await expect(cell(page, who, 'Quiz')).toHaveText(digit);
  };
  await page.goto(NEW_APP + '/gradebook');
  await type('Ava Adams', '8');
  await expect.poll(sent).toEqual([[ava, 8]]);
  await keptHere(page);

  await context.setOffline(true);
  await type('Ben Brown', '6');
  await expect(average(page, 'Quiz')).toHaveText(/^7\s*\/10$/);
  await page.reload();
  await expect(cell(page, 'Ben Brown', 'Quiz')).toHaveText('6');
  await expect(cell(page, 'Ava Adams', 'Quiz')).toHaveText('8');
  expect(await sent()).toEqual([]);
  await context.setOffline(false);
  await expect.poll(sent, { timeout: 15_000 }).toEqual([[ben, 6]]);

  // One the server won't take, typed in the Grader, is said by the sync dot alone (grader-parity.md, U7).
  await page.evaluate(() => {
    const error = { code: '42501', message: 'permission denied' };
    window._supabase.rpc = () => Promise.resolve({ data: null, error });
  });
  await cell(page, 'Ben Brown', 'Quiz').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('7');
  await page.keyboard.press('Tab');
  await expect(page.locator('nav [data-state]')).toHaveAttribute('data-state', 'problem', { timeout: 15_000 });
  await expect(page.getByRole('dialog')).toContainText('7 of 10');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('dialog')).not.toContainText(/saved/i);
});

test('an average counts each student once, Excused never, and Missing by the grading style (L1 L2)', async ({
  page,
}) => {
  const scores = {
    ava: [mark('quiz', 9), mark('essay', 4, 'QAP'), mark('essay', 4, 'PI')],
    ben: [mark('quiz', 6), mark('essay', 2, 'QAP')],
    dee: [mark('quiz', 1), mark('essay', 1, 'QAP')],
  };
  const statuses = { 'cal:quiz': 'NS', 'cal:essay': 'NS', 'dee:quiz': 'EXC', 'dee:essay': 'EXC' };
  const students = [AVA, BEN, CAL, DEE];
  const parts = { students, assessments: [quiz, essay], scores, statuses, learningmap: COMPETENCIES };
  await openWith(page, [
    { id: 'levels', name: 'Levels', parts },
    { id: 'letters', name: 'Letters', style: 'letter', parts },
  ]);
  // Points: 9, 6 and 0 for Missing. Levels: 4 and 2, and Missing is out; Ava's two competencies would make it 3.3.
  await expect(average(page, 'Quiz')).toHaveText(/^5\s*\/10$/);
  await expect(average(page, 'Essay')).toHaveText('3.0');
  await expect(classAverage(page)).toHaveText(/^Class Average\s*3\.0$/);

  await classes(page).selectOption('Letters');
  // Missing is 0 here: 100%, 50% and 0% on the essay, then 92.9%, 57.1% and 0% overall.
  await expect(average(page, 'Essay')).toHaveText('50%');
  await expect(classAverage(page)).toHaveText(/^Class Average.*\b50%$/);
  // It stands under the students' own.
  const foot = await classAverage(page).getByText('50%').boundingBox();
  const ben = await page.getByRole('rowheader').filter({ hasText: 'Ben' }).getByText('57.1%').boundingBox();
  expect(foot.y).toBeGreaterThan(ben.y);
  expect(Math.abs(foot.x + foot.width - ben.x - ben.width)).toBeLessThan(2);
});

test('a quiz’s answers are counted once its class is here, and new ones at the next change (B13)', async ({ page }) => {
  const [first, next, ava, ben, asked, essays, tag, question, right] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(
    n => `e2e00000-0000-4000-8000-00000000002${n}`,
  );
  const people = [
    { ...AVA, id: ava },
    { ...BEN, id: ben },
  ];
  const levels = { scoreMode: '', tagIds: [tag], maxPoints: 0 };
  await mockAuth(page);
  await page.addInitScript(
    ({ courses, open, late, parts, quizId, quizAnswer, sentBy }) => {
      const { rpc } = window._supabase;
      const arrives = new Promise(resolve => (window.answerNow = resolve));
      const ok = data => ({ data, error: null });
      window.asks = [];
      window.sent = 1; // how many students have sent the quiz
      window._supabase.rpc = async (name, asks) => {
        if (name === 'get_class_bundle' && asks.p_course_id === late) {
          await arrives;
          const answer = await rpc(name, { ...asks, p_if_version: null });
          Object.assign(answer.data.gradebook.course, {
            student_page_enabled: true,
            return_grades: 'on_return',
            send_work: true,
          });
          return answer;
        }
        if (name !== 'list_quiz' && name !== 'list_quiz_tries') return rpc(name, asks);
        window.asks.push([name, asks.p_assessment_id]);
        const isQuiz = asks.p_assessment_id === quizId;
        if (name === 'list_quiz') return ok(isQuiz ? quizAnswer : { quiz: null, questions: [], archived: [] });
        return ok({ students: isQuiz ? sentBy.slice(0, window.sent) : [] });
      };
      localStorage.setItem('fv-build-quizzes', '1');
      localStorage.setItem('gb-courses', JSON.stringify(courses));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: open }));
      // The fake server takes its copy at its first answer. Then this device has none: the class is only on the server.
      const names = Object.keys(parts).map(part => `gb-${part}-${late}`);
      names.forEach((name, i) => localStorage.setItem(name, JSON.stringify(Object.values(parts)[i])));
      rpc('get_class_bundle', { p_course_id: late }).then(() => names.forEach(name => localStorage.removeItem(name)));
    },
    {
      courses: { [first]: { id: first, name: 'First Class' }, [next]: { id: next, name: 'Next Class' } },
      open: first,
      late: next,
      parts: {
        students: people,
        assessments: [
          { ...quiz, ...levels, id: asked },
          { ...essay, ...levels, id: essays },
        ],
        learningMaps: {
          subjects: [{ id: 'LAW', name: 'Law', color: '#0891b2' }],
          sections: [{ id: 'sec', subject: 'LAW', name: 'Reasoning', tags: [{ id: tag, label: 'Reasoning' }] }],
        },
      },
      quizId: asked,
      quizAnswer: {
        quiz: { tries: 1, counts: 'best', shows: 'answers', add_total: false, after_due: 'keep' },
        questions: [
          {
            id: question,
            position: 1,
            kind: 'choice',
            prompt: 'Which?',
            choices: [
              { id: right, text: 'This' },
              { id: tag, text: 'That' },
            ],
            multiple: false,
            points: 1,
            tag_id: tag,
            answered: true,
            archived_at: null,
            key: { answer: [right], tolerance: null, why: null },
          },
        ],
        archived: [],
      },
      sentBy: people.map(({ id }) => ({
        enrollment_id: id,
        sent: 1,
        in_progress: false,
        reopened: false,
        tries: [
          {
            attempt_id: id.replace('e2e', 'e2f'),
            try: 1,
            started_at: '2026-12-02T18:00:00Z',
            sent_at: '2026-12-02T18:05:00Z',
            question_order: { questions: [question], choices: { [question]: [right, tag] } },
            marked: null,
            marked_at: null,
            answers: [{ question_id: question, answer: [right], saved_at: '2026-12-02T18:04:00Z' }],
          },
        ],
      })),
    },
  );
  const reads = () =>
    page.evaluate(id => window.asks.filter(ask => ask[0] === 'list_quiz' && ask[1] === id).length, asked);
  /** A level on the essay, and long enough for the page to rest after it. */
  const change = async level => {
    await chooseCell(cell(page, 'Ava Adams', 'Essay'));
    await page.keyboard.press(level);
    await page.keyboard.press('Enter');
    await expect(cell(page, 'Ava Adams', 'Essay')).toContainText(level);
    await page.waitForTimeout(600);
  };
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByText('This class has no students or assessments yet.')).toBeVisible();
  await classes(page).selectOption('Next Class');
  await page.waitForTimeout(600); // the page has settled on a class that isn't here
  await expect(grid(page)).toHaveCount(0);
  expect(await reads()).toBe(0);
  await page.evaluate(() => window.answerNow());
  await expect(title(page, 'Quiz')).toBeVisible();
  await expect(show(page, /^To Grade/)).toHaveText(/1$/);
  expect(await reads()).toBe(1);

  await page.evaluate(() => (window.sent = 2));
  await change('3');
  expect(await reads()).toBe(1); // read less than two minutes ago
  await page.evaluate(() => {
    const { now } = Date;
    Date.now = () => now() + 130_000;
  });
  await change('2');
  await expect(show(page, /^To Grade/)).toHaveText(/2$/);
  await change('4');
  expect(await reads()).toBe(2);
});
