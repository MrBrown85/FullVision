// Making an assessment in the rebuilt web app (features/new-assessment/), from the Gradebook's + and back. Each test
// names the lines of docs/plans/assignments-parity.md it holds. What is stored is held to today's form by
// tests/new-assessment-same-as-today.test.js.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { FONTS, useFont } from './wide-font.js';

// The wide font is a style the page's own rules would refuse.
test.use({ bypassCSP: true, viewport: { width: 1440, height: 900 } });

const plus = page => page.getByRole('link', { name: '+ New Assessment' });
const heading = page => page.getByRole('heading', { name: 'New Assessment' });
const title = page => page.getByLabel('Assignment Title');
const part = (page, name) => page.getByLabel(name, { exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const create = page => button(page, 'Create Assessment');
const scoring = (page, name) => page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name });
const picker = page => page.getByRole('dialog', { name: 'Choose Competencies' });
const discard = page => page.getByRole('alertdialog', { name: 'Discard This Assessment?' });
const column = (page, work) => page.getByRole('columnheader').filter({ hasText: work });
/** The rubric chosen, whole. */
const rubricCard = page => page.getByRole('region', { name: 'Rubric', exact: true });
const start = (page, name) => page.getByRole('tab', { name });
/** The form's own, after the one of a rubric being written. */
const cancel = page => button(page, 'Cancel').last();
const works = page => page.evaluate(() => JSON.parse(localStorage.getItem('gb-assessments-sci8')));
const chips = page => page.getByRole('button', { name: /^Remove / });
const madeNow = async page => (await works(page)).at(-1);

async function openForm(page) {
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await plus(page).click();
  await expect(heading(page)).toBeVisible();
}

test('+ opens the form, Create makes it, and the Gradebook has its column (K5 K13)', async ({ page }) => {
  await openForm(page);
  await expect(title(page)).toBeFocused();
  await expect(page.getByRole('main').getByRole('heading')).toHaveText([
    'New Assessment',
    'Scoring',
    'Competencies',
    'Student Work',
  ]);
  await expect(page.getByText('Block A · Science 8')).toBeVisible();
  await expect(page.getByText('Students see this on their page.')).toBeVisible();
  await expect(page.getByText('Students see it as soon as you create it.')).toBeVisible();
  await page.keyboard.type('Pond Life Study');
  const height = () => part(page, 'Description').evaluate(box => box.offsetHeight);
  const short = await height();
  await part(page, 'Description').fill('A line.\n'.repeat(8));
  expect(await height()).toBeGreaterThan(short * 2);
  await part(page, 'Description').fill('Bring boots.\nAnd a jar.');
  await part(page, 'Category').selectOption('Labs & Investigations');
  await part(page, 'Module').selectOption('Earth Science');
  await create(page).click();
  await expect(page).toHaveURL(/\/gradebook$/);
  await expect(column(page, 'Pond Life Study')).toBeVisible();
  await expect(plus(page)).toBeFocused();
  expect(await madeNow(page)).toMatchObject({
    title: 'Pond Life Study',
    description: 'Bring boots.\nAnd a jar.',
    categoryId: 'sci8-cat-labs',
  });
  await page.reload();
  await expect(column(page, 'Pond Life Study')).toBeVisible();
});

test('says what is missing, one at a time, with the keyboard on it (K4 K6 K23)', async ({ page }) => {
  await openForm(page);
  const before = (await works(page)).length;
  const loose = page.getByText('Needs a category to count toward the grade.');
  await expect(loose).toBeInViewport();
  const stop = async (words, field) => {
    await create(page).click();
    await expect(page.getByText(words)).toBeVisible();
    await expect(field).toBeFocused();
    await expect(field).toHaveAccessibleDescription(words);
  };
  await stop('Title is required', title(page));
  await page.keyboard.type('L');
  await expect(page.getByText('Title is required')).toHaveCount(0);
  await stop(/^This class has categories/, part(page, 'Category'));
  await part(page, 'Category').selectOption('Quizzes & Checks');
  await expect(page.getByText(/^This class has categories/)).toHaveCount(0);
  await expect(loose).toHaveCount(0);
  await scoring(page, 'Points').click();
  await part(page, 'Max Points').fill('0');
  await stop(/^Max Points is a number above 0/, part(page, 'Max Points'));
  await scoring(page, 'Competencies').click();
  await stop('Choose at least one competency to score.', button(page, '+ Choose Competencies'));
  await page.emulateMedia({ colorScheme: 'dark' });
  // Colours half changed would be read as they are.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map(each => each.finished)));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  expect(await works(page)).toHaveLength(before);
});

test('the dates start today and a week on, and say when students first see it (K16)', async ({ page }) => {
  await openForm(page);
  const [assigned, due] = [part(page, 'Date Assigned'), part(page, 'Due Date (Optional)')];
  const today = await page.evaluate(() => new Date().toLocaleDateString('en-CA'));
  await expect(assigned).toHaveValue(today);
  await assigned.fill('2031-01-28');
  await expect(due).toHaveValue('2031-02-04');
  await expect(page.getByText('Students first see it on January 28, 2031.')).toBeVisible();
  await due.fill('2031-01-27');
  await expect(due).toHaveAccessibleDescription('The due date is before the date assigned.');
  await expect(page.getByRole('status').getByText('The due date is before the date assigned.')).toBeVisible();
  await assigned.fill('2031-01-20');
  await expect(due).toHaveValue('2031-01-27');
  await due.fill('2031-01-19');
  await title(page).fill('Early Work');
  await part(page, 'Category').selectOption('Labs & Investigations');
  await create(page).click();
  await expect(column(page, 'Early Work')).toBeVisible();
  expect(await madeNow(page)).toMatchObject({ dateAssigned: '2031-01-20', dueDate: '2031-01-19' });
});

test('each scoring shows only what it needs, and keeps it for a return (K18 K19 K20 K21 T20)', async ({ page }) => {
  await openForm(page);
  const last = page.getByText('The same as your last assessment.');
  await expect(last).toBeVisible();
  await start(page, /^Choose a Rubric/).click();
  await button(page, 'Use This Rubric').click();
  await expect(rubricCard(page)).toContainText('Experimental Design Rubric');
  await scoring(page, 'Points').click();
  await expect(last).toHaveCount(0);
  await expect(rubricCard(page)).toHaveCount(0);
  await expect(part(page, 'Max Points')).toHaveValue('100');
  await expect(button(page, '100')).toHaveAttribute('aria-pressed', 'true');
  await button(page, '25').click();
  await expect(part(page, 'Max Points')).toHaveValue('25');
  await scoring(page, 'Complete/Incomplete').click();
  await expect(part(page, 'Max Points')).toHaveCount(0);
  await scoring(page, 'Rubric').click();
  await expect(rubricCard(page)).toContainText('Experimental Design Rubric');
  await scoring(page, 'Points').click();

  await title(page).fill('Unit Quiz');
  await part(page, 'Category').selectOption('Quizzes & Checks');
  await create(page).click();
  await expect(column(page, 'Unit Quiz')).toBeVisible();
  const made = await madeNow(page);
  expect(made).toMatchObject({ scoreMode: 'points', maxPoints: 25 });
  expect(made).not.toHaveProperty('rubricId');
});

test('a rubric brings its own competencies, which only it can change (K37 T6 T19)', async ({ page }) => {
  await openForm(page);
  await expect(page.getByText(/None chosen yet/)).toBeVisible();
  await button(page, 'Use It Again').click();
  const fixed = page.getByText('From the rubric’s criteria. To change them, edit the rubric.');
  await expect(fixed).toBeVisible();
  await expect(rubricCard(page)).toContainText('Experimental Design Rubric');
  await expect(button(page, 'Use It Again')).toHaveCount(0);
  await expect(button(page, 'Pick Another Rubric')).toBeFocused();
  await expect(button(page, '+ Choose Competencies')).toHaveCount(0);
  await expect(chips(page)).toHaveCount(0);
  await button(page, 'Pick Another Rubric').click();
  await button(page, 'Use No Rubric').click();
  await expect(fixed).toHaveCount(0);
  await expect(chips(page)).not.toHaveCount(0);
});

test('competencies are chosen in a window, by folder, search or key (K31 K32 K38)', async ({ page }) => {
  await openForm(page);
  const open = button(page, '+ Choose Competencies');
  const box = name => picker(page).getByRole('checkbox', { name });
  const find = picker(page).getByLabel('Find a Competency');
  const count = picker(page).getByRole('status');
  await open.click();
  await expect(find).toBeFocused();
  await expect(count).toHaveText('None chosen');
  await box(/^QP1/).click();
  await expect(count).toHaveText('1 chosen');
  await expect(box('Questioning and Predicting')).toHaveJSProperty('indeterminate', true);
  await box('Questioning and Predicting').click();
  await expect(count).toHaveText('5 chosen');
  await find.fill('fair tests');
  await expect(picker(page).getByRole('checkbox')).toHaveCount(2); // the one it finds, and its folder
  await page.keyboard.press('Enter');
  await expect(count).toHaveText('6 chosen');
  await page.keyboard.press('Escape');
  await expect(find).toHaveValue('');
  await button(picker(page), 'Done').click();
  await expect(picker(page)).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(chips(page)).toHaveCount(6);
  await expect(page.getByText(/None chosen yet/)).toHaveCount(0);
  await page.getByRole('button', { name: /^Remove QP2/ }).click();
  await expect(chips(page)).toHaveCount(5);
  await open.click();
  await box('Planning and Conducting').click();
  await page.keyboard.press('Escape');
  await expect(picker(page)).toHaveCount(0);
  await expect(chips(page)).toHaveCount(5);
  await expect(heading(page)).toBeVisible();
});

test('nothing typed leaves at once; otherwise every way out asks first', async ({ page }) => {
  await openDemo(page);
  // The link to today's FullVision is on the new app's own site alone.
  await page.addInitScript(() => Object.defineProperty(window, '__ENV', { value: { TRIAL: true }, writable: false }));
  await page.goto(NEW_APP + '/gradebook');
  await plus(page).click();
  await cancel(page).click();
  await expect(page).toHaveURL(/\/gradebook$/);
  await expect(plus(page)).toBeFocused();
  await plus(page).click();
  await title(page).fill('Half a Quiz');
  const waysOut = [
    () => page.keyboard.press('Escape'),
    () => cancel(page).click(),
    () => page.goBack(),
    () => page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click(),
  ];
  for (const goes of waysOut) {
    await goes();
    await expect(discard(page)).toContainText('Half a Quiz hasn’t been created.');
    await button(discard(page), 'Keep Editing').click();
    await expect(discard(page)).toHaveCount(0);
    await expect(title(page)).toHaveValue('Half a Quiz');
  }
  await page.getByRole('link', { name: 'Go to Today’s' }).click();
  const leaving = page.getByRole('alertdialog', { name: 'Unsaved Changes' });
  await expect(leaving).toContainText('it will be lost');
  await button(leaving, 'Cancel').click();
  await expect(title(page)).toHaveValue('Half a Quiz');
  // Help stays on this page, so it asks nothing.
  await page.getByRole('navigation').getByRole('button', { name: 'Help' }).click();
  await expect(page.getByRole('complementary', { name: 'Help' })).toBeVisible();
  await expect(discard(page)).toHaveCount(0);
  await title(page).click();
  await page.keyboard.press('Escape');
  await button(discard(page), 'Discard').click();
  await expect(page).toHaveURL(/\/gradebook$/);
  await expect(column(page, 'Half a Quiz')).toHaveCount(0);
});

test('a double click on Create makes one, and its second click opens nothing in the Gradebook', async ({ page }) => {
  await openForm(page);
  // In a window this short, the second click lands on a score.
  await page.setViewportSize({ width: 1440, height: 690 });
  const before = (await works(page)).length;
  const twice = async (name, isSlow) => {
    await title(page).fill(name);
    await part(page, 'Category').selectOption('Labs & Investigations');
    await scoring(page, 'Complete/Incomplete').click();
    const { x, y, width, height } = await create(page).boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    for (const clickCount of [1, 2]) {
      await page.mouse.down({ clickCount });
      await page.mouse.up({ clickCount });
      if (isSlow) await expect(column(page, name)).toBeVisible();
    }
    await expect(column(page, name)).toBeVisible();
    await expect(page).toHaveURL(/\/gradebook$/);
    await expect(page.locator('[role=dialog], [role=menu], [role=listbox], [role=grid] input')).toHaveCount(0);
  };
  await twice('Pond Life Study', false);
  expect(await works(page)).toHaveLength(before + 1);
  await plus(page).click();
  await twice('Pond Life Report', true);
  expect(await works(page)).toHaveLength(before + 2);
  await expect(page.getByRole('gridcell', { selected: true })).toHaveCount(1); // where the second click landed
});

test('what leaves the class is taken off the form, by name, and the form still makes it', async ({ page }) => {
  await openForm(page);
  await title(page).fill('Pond Life Study');
  await part(page, 'Category').selectOption('Labs & Investigations');
  await button(page, '+ Choose Competencies').click();
  await picker(page).getByRole('checkbox', { name: /^QP1/ }).click();
  await picker(page).getByRole('checkbox', { name: /^QP2/ }).click();
  await button(picker(page), 'Done').click();
  await expect(chips(page)).toHaveCount(2);
  // As another tab, or another device, would.
  await page.evaluate(() => {
    const map = window.getLearningMap('sci8');
    const kept = map.sections.filter(section => section.tags[0].code !== 'QP1');
    window.saveLearningMap('sci8', { ...map, sections: kept });
    window.saveModules('sci8', []);
  });
  await expect(chips(page)).toHaveCount(1);
  await expect(page.getByText(/^No longer in this class, so taken off here: QP1 /)).toBeVisible();
  // With no modules there is only No Module to choose (K13).
  await expect(part(page, 'Module').locator('option')).toHaveText(['No Module']);
  await create(page).click();
  await expect(column(page, 'Pond Life Study')).toBeVisible();
  expect((await madeNow(page)).tagIds).toHaveLength(1);
});

test('Create stops once at a rubric deleted elsewhere, then goes on without one', async ({ page }) => {
  await openForm(page);
  const before = (await works(page)).length;
  await title(page).fill('Pond Life Study');
  await part(page, 'Category').selectOption('Labs & Investigations');
  await button(page, 'Use It Again').click();
  await page.evaluate(() => window.saveRubrics('sci8', []));
  await create(page).dblclick();
  const words = /^No longer in this class, so taken off here: Experimental Design Rubric/;
  await expect(start(page, /^Blank Rubric/)).toHaveAccessibleDescription(words);
  await expect(start(page, /^Blank Rubric/)).toBeFocused();
  await expect(title(page)).toHaveValue('Pond Life Study');
  expect(await works(page)).toHaveLength(before);
  await page.waitForTimeout(600); // a press sooner is part of the first (tests/new-assessment-loading.test.js)
  await create(page).click();
  await expect(column(page, 'Pond Life Study')).toBeVisible();
  expect(await madeNow(page)).not.toHaveProperty('rubricId');
});

test('Command+Enter pressed twice in a row stops at the deleted rubric too', async ({ page }) => {
  await page.clock.install();
  await openForm(page);
  const before = (await works(page)).length;
  await title(page).fill('Pond Life Study');
  await part(page, 'Category').selectOption('Labs & Investigations');
  await button(page, 'Use It Again').click();
  await page.evaluate(() => window.saveRubrics('sci8', []));
  await expect(page.getByText('taken off here: Experimental Design Rubric')).toBeVisible();
  // The page's clock is held, so the second press is soon after the first on any machine.
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(start(page, /^Blank Rubric/)).toBeFocused();
  await page.keyboard.press('ControlOrMeta+Enter');
  expect(await works(page)).toHaveLength(before);
  await page.clock.runFor(600);
  await page.keyboard.press('ControlOrMeta+Enter');
  await page.clock.resume();
  await expect(column(page, 'Pond Life Study')).toBeVisible();
});

test('stays on Competencies when the last of them leaves the class, and Create stops', async ({ page }) => {
  await openForm(page);
  await title(page).fill('Pond Life Study');
  await part(page, 'Category').selectOption('Labs & Investigations');
  await scoring(page, 'Competencies').click();
  await button(page, '+ Choose Competencies').click();
  await picker(page).getByRole('checkbox', { name: /^QP1/ }).click();
  await button(picker(page), 'Done').click();
  await page.evaluate(() => window.saveLearningMap('sci8', { ...window.getLearningMap('sci8'), sections: [] }));
  await expect(page.getByText(/^No longer in this class, so taken off here: QP1 /)).toBeVisible();
  await expect(scoring(page, 'Competencies')).toHaveAttribute('aria-pressed', 'true');
  await create(page).click();
  await expect(page.getByText('Choose at least one competency to score.')).toBeVisible();
  await expect(button(page, '+ Choose Competencies')).toBeFocused();
});

test('the Gradebook it goes back to starts fresh, with the new column in view wherever it is', async ({ page }) => {
  await openDemo(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(NEW_APP + '/gradebook');
  await button(page, 'Newest First').click(); // now the new column is the last of many
  await button(page, 'Filter').click();
  await page.getByRole('checkbox', { name: 'Labs & Investigations' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('textbox', { name: /search/i }).fill('a');
  await plus(page).click();
  await title(page).fill('Unit Quiz');
  await part(page, 'Category').selectOption('Quizzes & Checks');
  // Another arrives before the Gradebook has drawn: it is the last in the list, not the one just made.
  await create(page).evaluate(press => {
    press.click();
    const works = window.getAssessments('sci8');
    const other = {
      ...works.at(-1),
      id: 'other',
      title: 'From Another Tab',
      dateAssigned: '2020-01-01',
      date: '2020-01-01',
    };
    window.saveAssessments('sci8', [...works, other]);
  });
  await expect(column(page, 'Unit Quiz')).toBeInViewport({ ratio: 1 });
  await page.getByRole('tab', { name: 'Competencies' }).click();
  await page.getByRole('tab', { name: 'Scores' }).click();
  await expect(page.getByRole('columnheader').nth(1)).toBeInViewport();
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(column(page, 'Unit Quiz')).not.toBeInViewport();
  await expect(page.getByRole('textbox', { name: /search/i })).toHaveValue('');
  await expect(button(page, 'Remove Filter: Labs & Investigations')).toHaveCount(0);
  // Only the first time: after a Cancel it opens at its start.
  await plus(page).click();
  await cancel(page).click();
  await expect(page.getByRole('columnheader').nth(1)).toBeInViewport();
  await expect(column(page, 'Unit Quiz')).not.toBeInViewport();
});

/** A reload of a link to a class made on another device: this one's saved list hasn't got it, and the server answers
    when window.__list is called, with its list or an error. */
const [mine, theirs] = [1, 9].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
async function openMadeElsewhere(page) {
  await mockAuth(page);
  await page.addInitScript(
    ({ course, made }) => {
      const link = location.pathname.startsWith('/assignments');
      if (!link) {
        localStorage.setItem('gb-courses', JSON.stringify({ [course.id]: course }));
        localStorage.setItem('gb-config', JSON.stringify({ activeCourse: course.id }));
        return;
      }
      const client = window._supabase;
      const ask = client.rpc;
      let answer = null;
      const waiting = [];
      const now = name => (answer === 'fail' ? { data: null, error: { message: 'no answer' } } : ask(name).then(add));
      const add = ({ data }) => ({ data: [...data, { ...data[0], id: made, name: 'Made Elsewhere' }], error: null });
      client.rpc = (name, params) => {
        // The class made elsewhere holds what the other one does.
        if (params?.p_course_id === made && name === 'get_class_bundle')
          return ask(name, { ...params, p_course_id: course.id }).then(got =>
            JSON.parse(JSON.stringify(got).replaceAll(course.id, made)),
          );
        if (name !== 'list_teacher_courses') return ask(name, params);
        return answer ? Promise.resolve(now(name)) : new Promise(done => waiting.push(() => done(now(name))));
      };
      window.__list = what => {
        answer = what;
        waiting.splice(0).forEach(go => go());
      };
    },
    { course: { id: mine, name: 'English 9', gradingSystem: 'proficiency' }, made: theirs },
  );
  await page.goto(NEW_APP + '/gradebook');
  await expect(plus(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('gb-owner'))).toBeTruthy();
  await page.goto(`${NEW_APP}/assignments/new?course=${theirs}`);
  // The same words show while FullVision starts. With its top bar there, they are this page's, waiting for the list.
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByText('Opening your gradebook…')).toBeVisible();
}

test('a link to a class made on another device waits for the server’s list', async ({ page }) => {
  await openMadeElsewhere(page);
  await page.evaluate(() => window.__list('all'));
  await expect(page.getByText('Made Elsewhere', { exact: true }).first()).toBeVisible();
  await expect(title(page)).toBeFocused();
});

test('when that list can’t be read it says so, and opens the class once it is', async ({ page }) => {
  await openMadeElsewhere(page);
  await page.evaluate(() => window.__list('fail'));
  await expect(page.getByRole('heading', { name: 'This Class Didn’t Load' })).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByText('Check your internet connection, then try again. Nothing you saved is lost.'),
  ).toBeVisible();
  await page.evaluate(() => {
    window.__list('all');
    return window.retrySupabaseRecovery();
  });
  await expect(title(page)).toBeVisible();
});

test('a class that fails on its way is not said to be deleted, nor the internet to be out', async ({ page }) => {
  await openMadeElsewhere(page);
  await page.evaluate(() => {
    window.v2.saveTeacherPreferences = () => {
      throw new Error('broken');
    };
    window.__list('all');
  });
  await expect(page.getByText('Something went wrong. Nothing you saved is lost.')).toBeVisible();
  await expect(button(page, 'Try Again')).toBeVisible();
});

test('a class that didn’t load says so, with Try Again and no form', async ({ page }) => {
  await openMadeElsewhere(page);
  await page.evaluate(theirs => {
    const { rpc } = window._supabase;
    window._supabase.rpc = (name, params) =>
      name === 'get_class_bundle' && params.p_course_id === theirs
        ? Promise.resolve({ data: null, error: { message: 'boom' } })
        : rpc(name, params);
    window.__list('all');
  }, theirs);
  await expect(page.getByRole('heading', { name: 'This Class Didn’t Load' })).toBeVisible({ timeout: 15_000 });
  await expect(title(page)).toHaveCount(0);
  await expect(page.getByText('This class has no grading categories yet.')).toHaveCount(0);
  await expect(button(page, 'Try Again')).toBeVisible();
});

test('an address that comes to name another class opens a form for it, and asks before what is typed goes', async ({
  page,
}) => {
  await openMadeElsewhere(page);
  await page.evaluate(() => window.__list('all'));
  await expect(page.getByText('Made Elsewhere', { exact: true }).last()).toBeVisible();
  // The class it comes to name is open by then, so nothing shows between the two forms.
  await page.evaluate(async mine => {
    await window.switchActiveCourse(mine);
    history.pushState({}, '', `/assignments/new?course=${mine}`);
  }, mine);
  await expect(page.getByRole('main').getByText('English 9').first()).toBeVisible();
  await title(page).fill('Quiz');
  await page.goBack();
  await expect(discard(page)).toBeVisible();
  await button(discard(page), 'Discard').click();
  await expect(page.getByRole('main').getByText('Made Elsewhere').first()).toBeVisible();
  await expect(title(page)).toHaveValue('');
});

test('says another class was opened, when one is while this one is on its way', async ({ page }) => {
  await openMadeElsewhere(page);
  await page.evaluate(theirs => {
    const { rpc } = window._supabase;
    window._supabase.rpc = (name, params) =>
      name === 'get_class_bundle' && params.p_course_id === theirs
        ? new Promise(done => (window.__arrive = () => done(rpc(name, params))))
        : rpc(name, params);
    window.__list('all');
  }, theirs);
  await page.waitForFunction(() => window.__arrive);
  await page.evaluate(async mine => {
    await window.switchActiveCourse(mine);
    window.__arrive();
  }, mine);
  await expect(page.getByRole('heading', { name: 'This Page Didn’t Open' })).toBeVisible();
  await expect(page.getByText('Another class was opened while this one was on its way.')).toBeVisible();
  await expect(button(page, 'Try Again')).toBeVisible();
});

test('a link to a class that can’t be opened says so', async ({ page }) => {
  await openDemo(page);
  await page.goto(NEW_APP + '/assignments/new?course=nobodys');
  await expect(page.getByRole('heading', { name: 'This Class Can’t Be Opened' })).toBeVisible();
  await expect(page.getByText('It was deleted, or it isn’t one of your classes.')).toBeVisible();
  await expect(title(page)).toHaveCount(0);
  await page.evaluate(() =>
    window.saveCourses({ ...window.COURSES, old: { ...window.COURSES.sci8, id: 'old', archived: true } }),
  );
  await page.goto(NEW_APP + '/assignments/new?course=old');
  await expect(page.getByText(/^This class is archived/)).toBeVisible();
  await expect(title(page)).toHaveCount(0);
  await page.getByRole('link', { name: 'Open Gradebook' }).click();
  await expect(plus(page)).toBeVisible();
});

test('a link can open it with competencies ticked, and Create then goes to the Gradebook (A4)', async ({ page }) => {
  await openDemo(page);
  const ids = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('gb-learningmap-sci8'))
      .sections.slice(0, 2)
      .map(({ id }) => id),
  );
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&competencies=${ids.join(',')},gone`);
  await expect(chips(page)).toHaveCount(2);
  await title(page).fill('Linked Work');
  await part(page, 'Category').selectOption('Labs & Investigations');
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page).toHaveURL(/\/gradebook$/);
  await expect(column(page, 'Linked Work')).toBeVisible();
  expect((await madeNow(page)).tagIds).toHaveLength(2);
});

test('Add Categories opens the Grading tab, and the way back finds the form and its quiz as they were (K8)', async ({
  page,
}) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&quiz=1`);
  await page.evaluate(() => window.saveCategories('sci8', []));
  await title(page).fill('Leaf Quiz');
  const question = page.getByRole('group', { name: 'Question 1', exact: true });
  await question.getByRole('textbox', { name: 'Question', exact: true }).fill('What takes up water?');
  await page.getByRole('link', { name: 'Add Categories' }).click();
  await expect(page.getByRole('tab', { name: 'Grading', selected: true })).toBeVisible();
  await page.evaluate(() => window.saveCategories('sci8', [{ id: 'cat-labs', name: 'Labs', weight: 100 }]));
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'New Assessment' }).click();
  await expect(title(page)).toHaveValue('Leaf Quiz');
  await expect(question.getByRole('textbox', { name: 'Question', exact: true })).toHaveValue('What takes up water?');
  await part(page, 'Category').selectOption('Labs');
  // Leaving for good still asks.
  await cancel(page).click();
  await button(discard(page), 'Discard').click();
  await expect(heading(page)).toHaveCount(0);
  // A new form is a blank one.
  await page.goto(NEW_APP + '/gradebook');
  await plus(page).click();
  await expect(title(page)).toHaveValue('');
});

test('pressed twice with no internet it makes one, sent once and before its first score (K8)', async ({
  page,
  context,
}) => {
  const [id, ava, made] = [1, 2, 3].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
  await mockAuth(page);
  await page.addInitScript(
    ({ course, student, competencies, serverId }) => {
      const client = window._supabase;
      const ask = client.rpc;
      client.rpc = (name, params) => {
        if (!navigator.onLine) return Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
        const answer = ask(name, params);
        return name === 'create_assessment' ? answer.then(() => ({ data: serverId, error: null })) : answer;
      };
      localStorage.setItem('gb-courses', JSON.stringify({ [course.id]: course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: course.id }));
      localStorage.setItem(`gb-students-${course.id}`, JSON.stringify([student]));
      localStorage.setItem(`gb-learningmap-${course.id}`, JSON.stringify(competencies));
    },
    {
      course: { id, name: 'English 9', gradingSystem: 'proficiency' },
      student: { id: ava, firstName: 'Ava', lastName: 'Adams', sortName: 'Adams Ava' },
      competencies: { ...TEST_LEARNING_MAP, _customized: true },
      serverId: made,
    },
  );
  await page.goto(NEW_APP + '/gradebook');
  await plus(page).click();
  await expect(page.getByText('This class has no grading categories yet.')).toBeVisible();
  // The Student Page is off, so nothing is said of students.
  await expect(page.getByText(/^Students /)).toHaveCount(0);
  await title(page).fill('Offline Quiz');
  await page.getByRole('link', { name: 'Add Categories' }).click();
  await expect(page.getByRole('tab', { name: 'Grading', selected: true })).toBeVisible();
  await page.goBack();
  await expect(title(page)).toHaveValue('Offline Quiz');
  await scoring(page, 'Points').click();
  await context.setOffline(true);
  // Both presses land before the page can draw the first one's answer.
  await create(page).evaluate(press => [press.click(), press.click()]);
  await expect(column(page, 'Offline Quiz')).toHaveCount(1);
  await page.getByRole('gridcell', { name: 'Ava Adams, Offline Quiz:' }).click();
  await page.keyboard.type('80');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await context.setOffline(false);
  const sent = () =>
    page.evaluate(() =>
      window.__e2eRpcLog
        .filter(({ name, ok }) => ok && /^(create_assessment|upsert_score)$/.test(name))
        .map(({ name, params }) => [name, params.p_title ?? params.p_assessment_id, !!params.p_idempotency_key]),
    );
  await expect.poll(sent, { timeout: 15_000 }).toEqual([
    ['create_assessment', 'Offline Quiz', true],
    ['upsert_score', made, false],
  ]);
});

test('fits at every width, in a wide font too, with Create always in view', async ({ page }) => {
  await openForm(page);
  await button(page, 'Use It Again').click();
  for (const font of FONTS)
    for (const width of [1440, 1024, 768]) {
      await page.setViewportSize({ width, height: 700 });
      await useFont(page, font);
      const at = `${width} px, ${font} font`;
      const wide = await page
        .getByRole('main')
        .evaluate(main =>
          [main, ...main.querySelectorAll('*')]
            .filter(
              el =>
                el.scrollWidth > el.clientWidth + 1 &&
                el.clientWidth &&
                getComputedStyle(el).display !== 'inline' &&
                !el.matches('input, select, option'),
            )
            .map(el => el.className),
        );
      expect(wide, at).toEqual([]);
      await expect(create(page), at).toBeInViewport({ ratio: 1 });
    }
  // Narrower than the switch for Scoring, which takes a second row.
  await page.setViewportSize({ width: 400, height: 700 });
  const past = await page.getByRole('main').evaluate(main =>
    [...main.querySelectorAll('*')]
      .filter(el => !el.closest('table') && el.getBoundingClientRect().right > innerWidth + 1) // a rubric scrolls in its card
      .map(el => el.className),
  );
  expect(past).toEqual([]);
  await expect(cancel(page)).toBeInViewport({ ratio: 1 });
  const boxes = [cancel(page), create(page), title(page), rubricCard(page)];
  const [leave, make, name, rubric] = await Promise.all(boxes.map(each => each.boundingBox()));
  expect(leave.y).toBeLessThanOrEqual(make.y);
  expect(make.x + make.width).toBeCloseTo(400 - 16, 0); // at the right, less the page's edge
  expect(rubric.width).toBeLessThanOrEqual(name.width);
  await expect(create(page)).toBeInViewport({ ratio: 1 });
});

test('a rubric written on the form is saved with the assessment, and not before (M9 M11 T8)', async ({ page }) => {
  await openForm(page);
  const rubrics = () => page.evaluate(() => window.getRubrics('sci8').map(({ name }) => name));
  const before = await rubrics();
  await title(page).fill('Pond Life Study');
  await part(page, 'Category').selectOption('Labs & Investigations');
  await page.getByRole('textbox', { name: 'Criterion 1, Proficient' }).fill('Names each part.');
  await cancel(page).click();
  await button(discard(page), 'Keep Editing').click();
  expect(await rubrics()).toEqual(before);
  await create(page).click();
  await expect(column(page, 'Pond Life Study')).toBeVisible();
  expect(await rubrics()).toEqual([...before, 'Pond Life Study Rubric']);
  const { rubricId } = await madeNow(page);
  const made = await page.evaluate(id => window.getRubricById('sci8', id), rubricId);
  expect(made).toMatchObject({ name: 'Pond Life Study Rubric', criteria: [{ levels: { 3: 'Names each part.' } }] });
});

test('a change that moves grades asks first, and Undo puts them back (M7 M12)', async ({ page }) => {
  await openDemo(page);
  await page.goto(NEW_APP + '/gradebook');
  await expect(plus(page)).toBeVisible();
  const work = (await works(page)).find(({ title }) => title === 'Body Systems Quiz');
  const now = async () => (await works(page)).find(({ id }) => id === work.id);
  await page.goto(`${NEW_APP}/assignments/new?course=sci8&edit=${work.id}`);
  await expect(title(page)).toHaveValue('Body Systems Quiz');
  await button(page, 'Raise the factor').click();
  await button(page, 'Save Changes').click();
  const asked = page.getByRole('alertdialog', { name: 'Change the Factor?' });
  await button(asked, 'Cancel').click();
  expect(await now()).toEqual(work);
  await button(page, 'Save Changes').click();
  await button(asked, 'Save Changes').click();
  await expect(page.getByText('Changed the Factor of “Body Systems Quiz”.')).toBeVisible();
  expect((await now()).weight).toBe((work.weight ?? 1) + 0.5);
  await button(page, 'Undo').click();
  await expect.poll(now).toEqual(work);
});
