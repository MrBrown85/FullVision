// The rebuilt Assignments page (features/assignments/): the list. Each test names the lines of
// docs/plans/assignments-parity.md it holds. Grading in a card, Bulk Edit and the rest have specs of their own.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP, tabKey } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const cards = page => page.getByRole('article');
const card = (page, title) => page.getByRole('article', { name: title, exact: true });
/** A chip with a tip: its name to a screen reader ends with the tip. */
const tipped = (within, tip) => within.getByRole('button', { name: tip });
const opener = (page, title) => card(page, title).getByRole('button', { name: title, exact: true });
const folder = (page, name) =>
  page.locator('section[data-folder]').filter({ has: page.getByRole('button', { name: new RegExp(`^${name},`) }) });
const folderButton = (page, name) =>
  page
    .getByRole('main')
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .first();
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const classes = page => page.getByLabel('Select course');
/** A day as a card writes it: "Oct 10", with the year in another school year. Demo Mode's days follow today's. */
const DAY = '[A-Z][a-z]{2} \\d{1,2}(, \\d{4})?';

test.describe('in Demo Mode', () => {
  test.beforeEach(async ({ page }) => {
    await openDemo(page);
    await tab(page, 'Assignments').click();
    await expect(cards(page).first()).toBeVisible();
  });

  test('lists the class’s work in its module folders, with what each card says (A15 D4 D7 D13 D14 D16 F1 F7)', async ({
    page,
  }) => {
    await expect(page).toHaveTitle('FullVision — Assignments');
    await expect(page.getByRole('complementary', { name: 'Student roster' })).toBeVisible();
    await expect(folderButton(page, 'Cells & Body Systems')).toHaveAccessibleName(
      'Cells & Body Systems, 7 Assignments',
    );
    await expect(folderButton(page, 'Ungrouped Assignments')).toHaveAccessibleName(/, \d+ Assignments$/);
    await expect(folder(page, 'Cells & Body Systems').getByRole('article')).toHaveCount(7);

    const quiz = card(page, 'Cell Structure Quiz');
    await expect(quiz.getByRole('heading', { level: 3 })).toHaveText('Cell Structure Quiz');
    await expect(quiz).toContainText(new RegExp(`Quizzes & Checks10 PointsCRT${DAY}1 Missing25 Returned`));
    await expect(tipped(quiz, 'Scored in points.')).toHaveText('10 Points');
    await expect(tipped(quiz, '1 student labelled Missing')).toHaveText('1 Missing');
    await expect(card(page, 'Light Refraction Lab')).toContainText(
      new RegExp(`Group${DAY} → ${DAY}4 To Grade2 To Return`),
    );
    await expect(tipped(card(page, 'Light Refraction Lab'), 'The rubric used to grade this work.')).toBeVisible();

    const add = page.getByRole('link', { name: 'New Assessment', exact: true });
    await expect(add).toHaveAttribute('href', '/assignments/new?course=sci8');
  });

  test('the student list says each one’s level here, and only beside Observations the days since', async ({ page }) => {
    const list = page.getByRole('complementary', { name: 'Student roster' });
    const names = list.getByRole('listitem');
    const notObserved = list.getByRole('button', { name: /^Not Observed in 3\+ Weeks/ });
    await expect(names).toHaveCount(27);
    await expect(names.filter({ hasText: /(EMG|DEV|PRF|EXT)$/ })).toHaveCount(27);
    await expect(notObserved).toHaveCount(0);
    await tab(page, 'Observations').click();
    await expect(notObserved).toBeVisible();
    await expect(names.filter({ hasText: /(EMG|DEV|PRF|EXT)$/ })).toHaveCount(0);
    await tab(page, 'Assignments').click();
    await expect(names.filter({ hasText: /(EMG|DEV|PRF|EXT)$/ })).toHaveCount(27);
    await expect(notObserved).toHaveCount(0);
  });

  test('opens a card from its header by mouse or keyboard, and an open Draft says what it is (D1 D23 D24)', async ({
    page,
  }) => {
    const title = 'Cell Structure Quiz';
    await expect(opener(page, title)).toHaveAttribute('aria-expanded', 'false');
    const { x, y, width, height } = await card(page, title).boundingBox();
    await page.mouse.click(x + width - 40, y + height / 2); // far from the title: the whole header opens it
    await expect(opener(page, title)).toHaveAttribute('aria-expanded', 'true');
    const score = card(page, title).getByRole('textbox', { name: /^Score for/ });
    await expect(score.first()).toBeVisible();
    await opener(page, title).focus();
    await page.keyboard.press('Enter');
    await expect(score).toHaveCount(0);

    const draft = card(page, 'Data Patterns Quick Check');
    await expect(tipped(draft, 'Only you see it until you assign it')).toHaveText('Draft');
    await opener(page, 'Data Patterns Quick Check').press('Space');
    await expect(draft).toContainText('Students can’t see this yet, and it isn’t in the gradebook.');
    await expect(draft.getByRole('link', { name: 'Edit Assessment' })).toBeVisible();
  });

  test('an open card says what its chips mean in one run of text, in their order, and a closed one doesn’t', async ({
    page,
  }) => {
    const title = 'Disease Research Poster';
    const means = card(page, title).getByRole('paragraph').filter({ hasText: 'CRT:' });
    await expect(opener(page, title)).toHaveAttribute('aria-expanded', 'false');
    await expect(means).toHaveCount(0);
    await opener(page, title).click();
    await expect(means).toHaveText(
      /^Category worth \d+% of the course grade\. COM:\u00a0Communicating\u00a0· CRT:\u00a0Critical & Reflective Thinking\u00a0· PAR:\u00a0Personal Awareness & Responsibility$/,
    );
    await opener(page, title).click();
    await expect(means).toHaveCount(0);
  });

  test('a chip’s tip shows by pointer and by keyboard, and Escape hides it (D22)', async ({ page, browserName }) => {
    const quiz = card(page, 'Cell Structure Quiz');
    const tip = page.getByRole('tooltip');
    const points = tipped(quiz, 'Scored in points.');
    await points.hover();
    await expect(tip).toHaveText('10 PointsScored in points.');
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    await page.mouse.move(0, 0);
    await opener(page, 'Cell Structure Quiz').focus();
    await page.keyboard.press(tabKey(browserName));
    await expect(tip).toContainText('Category worth');
    await page.keyboard.press(tabKey(browserName));
    await expect(points).toBeFocused();
    await expect(tip).toHaveText('10 PointsScored in points.');
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    // One with no tip is only words: a press on it opens the card.
    const { x, y, width, height } = await quiz.getByText('25 Returned').boundingBox();
    await page.mouse.click(x + width / 2, y + height / 2);
    await expect(opener(page, 'Cell Structure Quiz')).toHaveAttribute('aria-expanded', 'true');
    // So does a press on one with a tip, which goes.
    await points.click();
    await expect(opener(page, 'Cell Structure Quiz')).toHaveAttribute('aria-expanded', 'false');
    await expect(tip).toHaveCount(0);
  });

  test('closes and opens a folder, closing the cards in it, and keeps it closed on the next visit (F9 F10)', async ({
    page,
  }) => {
    const name = 'Cells & Body Systems';
    await opener(page, 'Cell Structure Quiz').click();
    await folderButton(page, name).click();
    await expect(folderButton(page, name)).toHaveAttribute('aria-expanded', 'false');
    await expect(folder(page, name).getByRole('article')).toHaveCount(0);
    await expect(folder(page, 'Chemistry & Matter').getByRole('article')).toHaveCount(8);

    await tab(page, 'Gradebook').click();
    await tab(page, 'Assignments').click();
    await expect(folderButton(page, name)).toHaveAttribute('aria-expanded', 'false');
    await page.reload();
    await expect(folderButton(page, name)).toHaveAttribute('aria-expanded', 'false');
    await expect(folder(page, 'Chemistry & Matter').getByRole('article')).toHaveCount(8);

    await folderButton(page, name).press('Enter');
    await expect(folder(page, name).getByRole('article')).toHaveCount(7);
    await expect(opener(page, 'Cell Structure Quiz')).toHaveAttribute('aria-expanded', 'false');
    // A card opened starts closed again on the next visit.
    await opener(page, 'Cell Structure Quiz').click();
    await tab(page, 'Gradebook').click();
    await tab(page, 'Assignments').click();
    await expect(opener(page, 'Cell Structure Quiz')).toHaveAttribute('aria-expanded', 'false');
  });

  test('says a module with no work has none yet (F1)', async ({ page }) => {
    await page.evaluate(() => {
      const modules = JSON.parse(localStorage.getItem('gb-modules-sci8'));
      localStorage.setItem(
        'gb-modules-sci8',
        JSON.stringify([...modules, { ...modules[0], id: 'none', name: 'Space' }]),
      );
    });
    await page.reload();
    await expect(folder(page, 'Space')).toContainText('0 Assignments');
    await expect(folder(page, 'Space')).toContainText('Drop assignments here or create a new one');
    await folderButton(page, 'Space').click();
    await expect(folder(page, 'Space')).not.toContainText('Drop assignments here or create a new one');
  });

  test('passes the accessibility check, and the page’s own colours have contrast enough', async ({ page }) => {
    await opener(page, 'Cell Structure Quiz').click();
    // The bars around the page have colours that wait on the owner (new-observations.spec.js).
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .disableRules('color-contrast')
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
    const colours = await new AxeBuilder({ page }).include('main').withRules(['color-contrast']).analyze();
    expect(colours.violations.flatMap(({ nodes }) => nodes.map(({ html }) => html))).toEqual([]);
  });
});

const two = n => String(n).padStart(2, '0');
const dayOf = at => `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
const work = (id, title, more) => ({ id, title, date: '2020-03-05', type: 'summative', tagIds: [], ...more });

/** Demo Mode with these classes in place of its own, the first one open on Assignments. */
async function openWith(page, made) {
  await openDemo(page);
  await page.evaluate(list => {
    const courses = list.map(({ id, name }) => [id, { id, name, gradingSystem: 'proficiency' }]);
    localStorage.setItem('gb-courses', JSON.stringify(Object.fromEntries(courses)));
    localStorage.setItem('gb-config', JSON.stringify({ activeCourse: list[0].id }));
    for (const { id, assessments, config } of list) {
      if (config) localStorage.setItem(`gb-courseconfig-${id}`, JSON.stringify(config));
      localStorage.setItem(`gb-assessments-${id}`, JSON.stringify(assessments));
      localStorage.setItem(`gb-students-${id}`, localStorage.getItem('gb-students-sci8'));
    }
  }, made);
  await page.goto(NEW_APP + '/assignments');
  await expect(classes(page)).toBeVisible();
}

test('a class’s page never shows another class’s work, and a class with none says so (D13 D26)', async ({ page }) => {
  const now = new Date();
  await openWith(page, [
    {
      id: 'first',
      name: 'First Class',
      assessments: [
        work('a1', 'Tide Pools', { date: dayOf(now) }),
        work('a2', 'Rock Cycle', { dueDate: '2020-03-09' }),
      ],
    },
    {
      id: 'second',
      name: 'Second Class',
      assessments: [work('b1', 'Sonnets', { display_order: 2 }), work('b2', 'Haiku')],
    },
    { id: 'third', name: 'Third Class', assessments: [] },
  ]);
  // A class with no modules has no folders: its cards are headings of the page itself.
  await expect(cards(page).getByRole('heading', { level: 2 })).toHaveText(['Tide Pools', 'Rock Cycle']);
  // Today's work has no year; work of another school year has.
  const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(now);
  await expect(card(page, 'Tide Pools')).toContainText(new RegExp(`Competencies${short}$`));
  await expect(card(page, 'Rock Cycle')).toContainText('Mar 5, 2020 → Mar 9, 2020');
  await opener(page, 'Tide Pools').click();

  await classes(page).selectOption('Second Class');
  await expect(cards(page).getByRole('heading')).toHaveText(['Haiku', 'Sonnets']); // never placed first, then by place
  await expect(page.getByText(/Tide Pools|Rock Cycle/)).toHaveCount(0);

  await classes(page).selectOption('Third Class');
  await expect(page.getByRole('heading', { level: 2, name: 'No Assessments Yet' })).toBeVisible();
  await expect(page.getByText('Create your first assessment to start grading.')).toBeVisible();
  await expect(cards(page)).toHaveCount(0);

  await classes(page).selectOption('First Class');
  await expect(cards(page).getByRole('heading')).toHaveText(['Tide Pools', 'Rock Cycle']);
  await expect(opener(page, 'Tide Pools')).toHaveAttribute('aria-expanded', 'false');
});

test('a class with none offers the first to make, and a quiz once its students have their page (D26)', async ({
  page,
}) => {
  await openWith(page, [
    { id: 'first', name: 'First Class', assessments: [], config: { student_page_enabled: true } },
    { id: 'second', name: 'Second Class', assessments: [] },
  ]);
  const quiz = page.getByRole('link', { name: '+ New Quiz' });
  const add = page.getByRole('link', { name: '+ New Assessment', exact: true });
  await expect(quiz).toHaveAttribute('href', '/assignments/new?course=first&quiz=1');
  await expect(add).toHaveAttribute('href', '/assignments/new?course=first');
  await classes(page).selectOption('Second Class');
  await expect(add).toHaveAttribute('href', '/assignments/new?course=second');
  await expect(quiz).toHaveCount(0);
});

test('an open card stays open, with the keyboard on it, when the server names new work', async ({ page }) => {
  const made = [work('amade1', 'Tide Pools', { description: 'Two pages.' }), work('a2', 'Rock Cycle')];
  await openWith(page, [{ id: 'first', name: 'First Class', assessments: made }]);
  await opener(page, 'Tide Pools').focus();
  await page.keyboard.press('Enter');
  await expect(card(page, 'Tide Pools')).toContainText('Two pages.');
  const named = 'e2e00000-0000-4000-8000-000000000009';
  await page.evaluate(id => window._rekey('first', 'assessment', 'amade1', id), named);
  await expect(card(page, 'Tide Pools')).toContainText('Two pages.');
  await expect(opener(page, 'Tide Pools')).toBeFocused();
});

const CID = 'e2e00000-0000-4000-8000-000000000001';

/** A signed-in teacher's class, as this device kept it. `server`: a script, and what it is given, that changes the stand-in server. */
async function openSignedIn(page, parts, failing = false, server = null) {
  await mockAuth(page);
  await page.addInitScript(
    ([cid, course, student, kept, isFailing]) => {
      window.__e2eFailReads = isFailing;
      localStorage.setItem('gb-courses', JSON.stringify({ [cid]: { ...course, id: cid } }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem('gb-students-' + cid, JSON.stringify([student]));
      for (const [part, value] of Object.entries(kept))
        localStorage.setItem(`gb-${part}-${cid}`, JSON.stringify(value));
    },
    [CID, TEST_COURSE, { ...TEST_STUDENTS[0], id: 'e2e00000-0000-4000-8000-000000000002' }, parts, failing],
  );
  if (server) await page.addInitScript(...server);
  await page.goto(NEW_APP + '/assignments');
}

test('counts work sent since the class was read once a card is pressed (D14)', async ({ page }) => {
  const LAB = 'e2e00000-0000-4000-8000-000000000004';
  const ALICE = 'e2e00000-0000-4000-8000-000000000002';
  const START = new Date('2026-10-16T19:00:00Z').getTime();
  // The server's list of sent work: none until the test sends one.
  const keepWork = lab => {
    const { rpc } = window._supabase;
    window.__sentWork = [];
    window.__workReads = 0;
    window._supabase.rpc = (name, params) => {
      // No grade returned yet. Without an answer the class's load counts as failed, and its retry reads the work too.
      if (name === 'list_course_grade_returns') return Promise.resolve({ data: {}, error: null });
      if (name !== 'list_course_submissions_since') return rpc(name, params);
      window.__workReads += 1;
      const assessments = [{ id: lab, students_send: 'photos', group_work: 'each' }];
      const data = { course: { send_work: true }, assessments, submissions: window.__sentWork, uploads: [] };
      return Promise.resolve({ data: structuredClone(data), error: null });
    };
  };
  const reads = () => page.evaluate(() => window.__workReads);
  await page.clock.install({ time: START });
  const kept = {
    assessments: [work(LAB, 'Lab')],
    courseconfig: { student_page_enabled: true, return_grades: 'on_return', send_work: true },
    'bundle-meta': { studentPage: true },
  };
  await openSignedIn(page, kept, false, [keepWork, LAB]);
  await expect(card(page, 'Lab')).toBeVisible();
  await expect.poll(reads).toBeGreaterThan(0);
  // What opening the class set going is over, and from here no timer fires by itself.
  await page.clock.pauseAt(START + 60_000);
  await page.clock.runFor(2000);
  const before = await reads();
  await page.evaluate(
    ([lab, alice]) => {
      const at = '2026-10-16T18:00:00Z';
      const sent = { id: 'e2e00000-0000-4000-8000-000000000007', assessment_id: lab, enrollment_id: alice, version: 1 };
      window.__sentWork = [
        { ...sent, state: 'sent', sent_by: 'student', on_paper: false, sent_at: at, created_at: at, files: [] },
      ];
    },
    [LAB, ALICE],
  );
  // Past the 30 seconds between reads, with no timer fired: only the press can ask.
  await page.clock.setSystemTime(START + 120_000);
  expect(await reads()).toBe(before);
  await expect(card(page, 'Lab')).not.toContainText('To Grade');
  await opener(page, 'Lab').click();
  await expect.poll(reads).toBe(before + 1);
  await page.clock.runFor(1000);
  await expect(card(page, 'Lab')).toContainText('1 To Grade');
});

test('asks for a quiz’s answers once its class has come, though the page was open before it (D14)', async ({
  page,
}) => {
  const [SECOND, QUIZ] = ['e2e00000-0000-4000-8000-000000000005', 'e2e00000-0000-4000-8000-000000000006'];
  // A second class with its student page on, whose load the server holds back.
  const addSecond = ([first, second, quiz]) => {
    const courses = JSON.parse(localStorage.getItem('gb-courses'));
    courses[second] = { ...courses[first], id: second, name: 'Second Class' };
    localStorage.setItem('gb-courses', JSON.stringify(courses));
    const parts = {
      assessments: [quiz],
      courseconfig: { student_page_enabled: true, return_grades: 'on_return', send_work: true },
      'bundle-meta': { studentPage: true },
    };
    for (const [part, value] of Object.entries(parts))
      localStorage.setItem(`gb-${part}-${second}`, JSON.stringify(value));
    for (const name of ['quizzes', 'quizCard']) localStorage.setItem('fv-build-' + name, '1');
    const { rpc } = window._supabase;
    const released = new Promise(resolve => (window.__release = resolve));
    window._supabase.rpc = (name, params) =>
      name === 'get_class_bundle' && params.p_course_id === second
        ? released.then(() => rpc(name, params))
        : rpc(name, params);
  };
  const askedFor = () =>
    page.evaluate(() =>
      window.__e2eRpcLog.filter(({ name }) => name === 'list_quiz').map(({ params }) => params.p_assessment_id),
    );
  await openSignedIn(page, {}, false, [addSecond, [CID, SECOND, work(QUIZ, 'Tide Quiz')]]);
  await expect(page.getByRole('heading', { level: 2, name: 'No Assessments Yet' })).toBeVisible();
  await classes(page).selectOption('Second Class');
  await expect(page.getByRole('heading', { level: 2, name: 'No Assessments Yet' })).toHaveCount(0);
  expect(await askedFor()).not.toContain(QUIZ);
  await page.evaluate(() => window.__release());
  await expect(card(page, 'Tide Quiz')).toBeVisible();
  await expect.poll(askedFor).toContain(QUIZ);
});

test('says aloud that the class is being checked, then what came, each once (D26)', async ({ page }) => {
  await openSignedIn(page, {});
  // The words alone: not the buttons under them, and in one place that is there before they change.
  const spoken = page.getByRole('main').getByRole('status');
  await expect(spoken).toHaveText(/^No Assessments Yet/);
  await spoken.evaluate(el => (el.dataset.same = 'yes'));
  // The check a saved copy gets as it opens, with a server slow to answer.
  await page.evaluate(cid => {
    const { rpc } = window._supabase;
    const released = new Promise(resolve => (window.__release = resolve));
    window._supabase.rpc = (name, params) =>
      name === 'get_class_bundle' ? released.then(() => rpc(name, params)) : rpc(name, params);
    void window._startClassCheck(cid);
  }, CID);
  await expect(spoken).toHaveText('Checking for updates…');
  await page.evaluate(() => window.__release());
  await expect(spoken).toHaveText(/^No Assessments Yet/);
  await expect(spoken).toHaveAttribute('data-same', 'yes');
});

test('a folder closed is saved with the teacher’s settings, for every device (F9)', async ({ page }) => {
  const UNIT = 'e2e00000-0000-4000-8000-000000000003';
  await openSignedIn(page, {
    modules: [{ id: UNIT, name: 'Unit 1', color: '#6366f1' }],
    assessments: [work('e2e00000-0000-4000-8000-000000000004', 'Tide Pools', { moduleId: UNIT })],
  });
  await expect(folder(page, 'Unit 1').getByRole('article')).toHaveCount(1);
  await folderButton(page, 'Unit 1').click();
  await expect(folder(page, 'Unit 1').getByRole('article')).toHaveCount(0);
  const sent = () =>
    page.evaluate(() =>
      window.__e2eRpcLog.filter(({ name }) => name === 'patch_teacher_preferences').map(c => c.params),
    );
  await expect.poll(async () => JSON.stringify(await sent())).toContain(`"closedModules":{"${CID}":["${UNIT}"]}`);
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
});

test('never calls work that did not load none, and Try Again finds out (D26)', async ({ page }) => {
  await openSignedIn(page, {}, true);
  await expect(page.getByRole('alert')).toContainText('Assignments Didn’t Load');
  await expect(page.getByText('No Assessments Yet')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '+ New Assessment' })).toHaveCount(0);
  await page.evaluate(() => (window.__e2eFailReads = false));
  await page.getByRole('button', { name: 'Try Again', exact: true }).click();
  await expect(page.getByText('No Assessments Yet')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
