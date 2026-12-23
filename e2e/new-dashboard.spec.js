// The rebuilt Dashboard (features/dashboard/), its first step: the three cards. Each test names the lines of
// docs/plans/dashboard-parity.md it holds.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth } from './helpers.js';
import { NEW_APP, NO_PAGE_OFFLINE } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { comment, grader, nameShown } from './new-grader.js';
import { WIDE_CSS } from './wide-font.js';
import { CID, server, workSeed } from './work-stand-in.js';

const cards = page => page.getByRole('region', { name: 'Class at a Glance' });
const card = (page, title) => cards(page).getByRole('link').filter({ hasText: title });
const picker = page => page.locator('main').getByLabel('Select course');
const roster = page => page.getByRole('complementary', { name: 'Student roster' });
const names = page => page.getByRole('rowheader').filter({ hasNotText: 'Class Average' });
const TODAY = 'https://fullvision.ca';

const pupil = (id, firstName, lastName) => ({ id, firstName, lastName, sortName: `${lastName} ${firstName}` });
const quiz = (id, title) => ({
  id,
  title,
  date: '2026-10-11',
  type: 'summative',
  scoreMode: 'points',
  maxPoints: 10,
  categoryId: 'tests',
});
const mark = (assessmentId, score) => ({ assessmentId, tagId: assessmentId, score, date: '2026-10-11' });
const ENGLISH = {
  id: 'eng',
  name: 'English 12',
  gradingSystem: 'letter',
  parts: {
    students: [pupil('ava', 'Ava', 'Adams'), pupil('ben', 'Ben', 'Brown'), pupil('cal', 'Cal', 'Chen')],
    assessments: [
      quiz('one', 'Quiz One'),
      quiz('two', 'Quiz Two'),
      { ...quiz('due', 'Overdue'), dueDate: '2026-10-12' },
    ],
    scores: { ava: [mark('one', 5), mark('two', 10)], ben: [mark('one', 8)] },
    categories: [{ id: 'tests', name: 'Tests', weight: 100, displayOrder: 0 }],
    statuses: { 'ben:two': 'LATE' },
  },
};
const NEW = { id: 'new', name: 'New Class', gradingSystem: 'proficiency' };
const OLD = { id: 'old', name: 'Old Class', gradingSystem: 'proficiency', archived: true };

/** Demo Mode with these classes in place of its own, the first one open. */
async function openWith(page, made, path = '/dashboard') {
  await openDemo(page);
  await page.evaluate(list => {
    const courses = Object.fromEntries(list.map(({ parts, ...course }) => [course.id, course]));
    localStorage.setItem('gb-courses', JSON.stringify(courses));
    localStorage.setItem('gb-config', JSON.stringify({ activeCourse: list[0].id }));
    for (const { id, parts = {} } of list)
      for (const [part, value] of Object.entries(parts))
        localStorage.setItem(`gb-${part}-${id}`, JSON.stringify(value));
  }, made);
  await page.goto(NEW_APP + path);
}

/** What GraderWork counts, and the newest stack of work waiting: where grading starts. */
const waiting = page =>
  page.evaluate(() => {
    const { GraderWork: work, GraderQuiz: quizzes } = window;
    const ids = window.getStudents('sci8').map(({ id }) => id);
    const { tograde, pieces } = work.classWorkCounts('sci8', ids);
    const [first] = pieces
      .filter(({ aid, tograde: n }) => n && !quizzes.work('sci8', aid))
      .map(({ aid }) => ({ aid, at: work.workCounts('sci8', aid, ids).oldest }))
      .sort((a, b) => (a.at > b.at ? -1 : 1));
    return { tograde, title: window.getAssessments('sci8').find(({ id }) => id === first.aid).title };
  });

test('shows the class’s real numbers, each a link, one To Grade everywhere (A13 A18 C1 C2 C7)', async ({ page }) => {
  await openDemo(page);
  await expect(page).toHaveTitle('FullVision — Dashboard');
  const { tograde } = await waiting(page);
  await expect(card(page, 'To Grade')).toHaveText(new RegExp(`^To Grade${tograde}\\d+ Not Returned`));
  await expect(card(page, 'To Grade')).toHaveAccessibleName(new RegExp(`^${tograde} to grade, .*: start grading$`));
  await expect(card(page, 'Class Average')).toHaveText(
    /^Class Average\d\.\d(Emerging|Developing|Proficient|Extending)$/,
  );
  await expect(card(page, 'Missing and Late')).toHaveText(/^Missing and Late\d+\d+ Missing · \d+ Late$/);
  // Every box is 12 px from the next, and in line with the bar's first button.
  const boxes = await cards(page)
    .locator('> *')
    .evaluateAll(all => all.map(el => el.getBoundingClientRect().toJSON()));
  expect(boxes.slice(1).map((box, i) => Math.round(box.left - boxes[i].right))).toEqual([12, 12]);
  const settings = page.getByRole('link', { name: 'Class Settings' });
  expect((await settings.boundingBox()).x).toBe(boxes[0].left);
  await expect(settings).toHaveAttribute('href', '/class-settings?manage=details&class=sci8'); // A10

  await card(page, 'Class Average').click();
  await expect(page).toHaveURL(NEW_APP + '/gradebook');
  await expect(page.getByRole('group', { name: 'Show' }).getByRole('button', { name: /^To Grade/ })).toContainText(
    String(tograde),
  );
});

test('To Grade opens the Grader on the newest stack, and comes back to its card with one less to grade (C10)', async ({
  page,
}) => {
  await openDemo(page);
  const { title, tograde } = await waiting(page);
  const link = card(page, 'To Grade');
  await expect(link).toHaveAttribute('href', `${TODAY}/assignments?course=sci8&show=tograde`);
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(nameShown(page)).toBeVisible();
  await expect(grader(page)).toContainText(title);
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await comment(page).fill('Seen.');
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await expect(grader(page)).toHaveCount(0);
  await expect(link).toBeFocused();
  await expect(link).toHaveText(new RegExp(`^To Grade${tograde - 1}\\d`));
});

test('Missing and Late opens the Gradebook on only what is marked so (C11 C12 C13)', async ({ page }) => {
  const { assessments, statuses } = ENGLISH.parts;
  const draft = {
    assessments: [...assessments, { ...quiz('draft', 'Draft'), isDraft: true }],
    statuses: { ...statuses, 'ava:draft': 'NS' },
  };
  await openWith(page, [{ ...ENGLISH, parts: { ...ENGLISH.parts, ...draft } }]);
  const link = page.getByRole('link', { name: '1 missing or late, all late: open the Gradebook' });
  // An empty cell past its due day is not Missing, and neither is a draft.
  await expect(link).toHaveText('Missing and Late1All Late');
  const isNarrowed = async () => {
    await expect(names(page)).toHaveText([/^Ben/]);
    await expect(page.getByRole('columnheader').filter({ hasText: /Quiz|Overdue/ })).toHaveText(/Quiz Two/);
  };
  await link.click();
  await isNarrowed();
  await page.goBack();
  await expect(link).toBeFocused();
  // Once: a reload starts afresh.
  await page.reload();
  await expect(link).toBeVisible();
  await expect(link).not.toBeFocused();
  await link.focus();
  await page.keyboard.press('Enter');
  await isNarrowed();
  // Clear Filters unticks the panel, and leaves what the link asked for.
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  const panel = page.getByRole('group', { name: 'Filter', exact: true });
  await panel.getByRole('checkbox', { name: 'Tests' }).click();
  await panel.getByRole('button', { name: 'Clear Filters' }).click();
  await isNarrowed();
  await page.reload();
  await isNarrowed();
  await page.getByRole('button', { name: 'Remove Filter: Showing 1 Assessment' }).click();
  await expect(page.getByRole('columnheader').filter({ hasText: 'Quiz One' })).toHaveCount(1);
  await expect(page).toHaveURL(NEW_APP + '/gradebook');
});

test('every figure is the year so far, and changes when a mark does (A6 A14 C2)', async ({ page }) => {
  await openWith(page, [ENGLISH]);
  await expect(card(page, 'Class Average')).toContainText('B 77.5%');
  await page.getByRole('navigation').getByRole('link', { name: 'Reporting' }).click();
  await page.evaluate(() => {
    const terms = [{ ordinal: 1, label: 'Term 1', starts_on: '2026-09-01', ends_on: '2026-10-01' }];
    window.saveCourseConfig('eng', { ...window.getCourseConfig('eng'), reportingTerms: terms });
    window.setActiveTerm('eng', 1);
  });
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
  await expect(card(page, 'Class Average')).toContainText('B 77.5%');
  await page.evaluate(() => window.setAssignmentStatus('eng', 'cal', 'one', 'NS'));
  await expect(card(page, 'Missing and Late')).toHaveText('Missing and Late21 Missing · 1 Late');
});

test('the class menu is there only while the student list is shut, and an archived class gives way (A5 A7 A8)', async ({
  page,
}) => {
  await openWith(page, [OLD, { ...ENGLISH, block: 'D' }, NEW, { ...NEW, id: 'first', name: 'Zoology', block: 'A' }]);
  await expect(card(page, 'Class Average')).toContainText('B 77.5%');
  await expect(picker(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await expect(picker(page).getByRole('option')).toHaveText(['A · Zoology', 'D · English 12', 'New Class']);
  const [menu, settings] = [picker(page), page.getByRole('link', { name: 'Class Settings' })];
  expect((await menu.boundingBox()).y).toBe((await settings.boundingBox()).y);
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  // The class that was open stays whole, in the list too, until the other has loaded.
  await page.evaluate(() => {
    window.__seen = [];
    new MutationObserver(() => {
      const main = document.querySelector('main');
      const list = document.querySelector('aside');
      const hasOld = main.textContent.includes('77.5%') && main.textContent.includes('All Late');
      window.__seen.push([main.inert, hasOld && list.textContent.includes('Ava'), list.querySelector('select').value]);
    }).observe(document.body, { attributes: true, childList: true, subtree: true });
  });
  await roster(page).getByLabel('Select course').selectOption('New Class');
  await expect(page.getByText('No students yet')).toBeVisible();
  const seen = await page.evaluate(() => window.__seen);
  const waits = seen.filter(([isWaiting]) => isWaiting);
  expect(waits.length).toBeGreaterThan(0);
  expect(waits.every(([, hasOld, chosen]) => hasOld && chosen === 'eng')).toBe(true);
  await expect(roster(page).getByLabel('Select course')).toHaveValue('new');
});

test('a class with nothing to show stays as it was until the next has loaded (A8)', async ({ page }) => {
  await openWith(page, [NEW, ENGLISH]);
  await expect(page.getByText('No students yet')).toBeVisible();
  const was = await page.locator('main').innerText();
  await page.evaluate(() => {
    window.v2Queue.ready = () => new Promise(done => (window.__arrive = done));
  });
  await roster(page).getByLabel('Select course').selectOption('English 12');
  await expect(page.locator('main')).toHaveAttribute('inert');
  // Longer than the page waits to count again after a change (data-api/useDoor.ts, useRest).
  await page.evaluate(() => new Promise(done => setTimeout(done, 400)));
  expect(await page.locator('main').innerText()).toBe(was);
  await page.evaluate(() => window.__arrive());
  await expect(card(page, 'Class Average')).toContainText('B 77.5%');
});

test('a class with no students says so in every part, and how to add some (A17)', async ({ page }) => {
  await openWith(page, [NEW]);
  await expect(page.getByRole('heading', { name: 'No students yet' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add Students' })).toHaveAttribute(
    'href',
    `${TODAY}/dashboard?course=new&manage=students`,
  );
  await expect(card(page, 'Class Average')).toHaveText('Class Average—No scores yet.');
  await expect(card(page, 'Missing and Late')).toHaveText('Missing and Late0Nothing is missing or late.');
  await expect(card(page, 'To Grade')).toHaveCount(0); // C1
});

test('an address opens its class, or its part of Class Settings (A1 A3)', async ({ page }) => {
  await openWith(page, [ENGLISH, NEW], '/no-such-page');
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await expect(card(page, 'Class Average')).toContainText('B 77.5%');
  await page.goto(NEW_APP + '/dashboard?course=new');
  await expect(page.getByText('No students yet')).toBeVisible();
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await page.route(TODAY + '/**', route => route.fulfill({ contentType: 'text/html', body: 'Today' }));
  await page.goto(NEW_APP + '/dashboard?course=eng&manage=grading');
  await expect(page).toHaveURL(NEW_APP + '/class-settings?manage=grading&class=eng');
  await page.goto(NEW_APP + '/dashboard?manage=starters');
  await expect(page).toHaveURL(TODAY + '/observations/starters');
});

test('a page left while its class loads is not pulled back, and says it is loading (A3)', async ({ page }) => {
  await openWith(page, [ENGLISH, NEW]);
  await expect(card(page, 'Class Average')).toContainText('B 77.5%');
  await page.evaluate(() => {
    window.v2Queue.ready = () => new Promise(done => (window.__arrive = done));
    history.pushState(null, '', '/dashboard?course=new');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.locator('main')).toHaveText('Opening your gradebook…');
  await page.getByRole('navigation').getByRole('link', { name: 'Reporting' }).click();
  await expect(page).toHaveURL(NEW_APP + '/reports');
  await page.evaluate(() => window.__arrive());
  await expect.poll(() => page.evaluate(() => document.querySelector('main').inert)).toBe(false);
  expect(await page.evaluate(() => window.getActiveCourse())).toBe('new');
  await expect(page).toHaveURL(NEW_APP + '/reports');
});

test('a teacher with no classes can make one, or open Demo Mode (A4)', async ({ page }) => {
  await mockAuth(page);
  await page.goto(NEW_APP + '/dashboard');
  await expect(page.getByRole('heading', { name: 'No Classes Yet' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Today’s FullVision' })).toHaveAttribute(
    'href',
    TODAY + '/dashboard',
  );
  await expect(cards(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Open Demo Mode' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Open Demo Mode' }).click();
  await expect(card(page, 'To Grade')).toBeVisible();
});

test('signed in: says the work didn’t load, never All Caught Up, and tries again (A11 A12 C9)', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
  await server(page, workSeed(2), 0);
  await page.addInitScript(() => {
    const ask = window._supabase.rpc;
    window._supabase.rpc = (name, ...rest) => {
      if (name === 'list_course_feedback')
        return Promise.resolve({ data: { markup: [], reflections: [] }, error: null });
      const isWork = name === 'list_course_submissions_since' && !sessionStorage.getItem('e2e-works');
      if (isWork || !navigator.onLine) return Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
      const wait = name === 'list_course_submissions_since' && window.__wait;
      return Promise.resolve(wait).then(() => ask(name, ...rest));
    };
  });
  await page.goto(NEW_APP + '/dashboard');
  await expect(cards(page).getByText('Work Didn’t Load')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('All Caught Up');
  await page.evaluate(() => {
    sessionStorage.setItem('e2e-works', '1');
    window.__wait = new Promise(done => (window.__answer = done));
  });
  const again = page.getByRole('button', { name: 'Try Again' });
  await again.focus();
  await page.keyboard.press('Enter');
  // It stays under the teacher's finger while it reads, and the card takes its place.
  await expect(cards(page).getByText('Loading the work…')).toBeVisible();
  await expect(again).toBeFocused();
  await page.evaluate(() => window.__answer());
  await expect(card(page, 'To Grade')).toHaveText(/^To Grade40 Not Returned/);
  await expect(card(page, 'To Grade')).toBeFocused();

  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(roster(page).getByRole('listitem')).toHaveCount(2);
  await expect(card(page, 'Class Average')).toContainText('No scores yet.');
  await expect(page.locator('main')).not.toContainText('All Caught Up');
  await context.setOffline(false);
  await expect(card(page, 'To Grade')).toHaveText(/^To Grade40 Not Returned/);
  expect(await page.evaluate(id => window.getActiveCourse() === id, CID)).toBe(true);
});

test('one quiz that never loads leaves the count so far, says so, and can be tried again (C9)', async ({ page }) => {
  const seed = workSeed(2);
  const piece = { ...seed.assessments[0], id: 'cccccccc-0000-4000-8000-0000000000aa', title: 'Exit Quiz' };
  await server(page, { ...seed, assessments: [...seed.assessments, piece] }, 0);
  await page.addInitScript(id => {
    const ask = window._supabase.rpc;
    window._supabase.rpc = async (name, params) => {
      if (name === 'list_course_feedback') return { data: { markup: [], reflections: [] }, error: null };
      if (name === 'list_quiz') await window.__wait;
      if (name === 'list_quiz')
        return params.p_assessment_id === id && !window.__works
          ? { data: null, error: { message: 'Failed to fetch' } }
          : { data: { quiz: null, questions: [] }, error: null };
      const answer = await ask(name, params);
      if (name === 'list_course_submissions_since')
        answer.data.assessments.find(each => each.id === id).students_send = 'nothing';
      return answer;
    };
  }, piece.id);
  await page.goto(NEW_APP + '/dashboard');
  await expect(card(page, 'To Grade')).toHaveText(/^To Grade40 Not Returned · Oldest \d+ Days$/);
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade so far, /);
  await expect(cards(page).getByRole('status')).toHaveText('Some quiz answers didn’t load. Try Again');
  // Failing again, it stays under the teacher's finger, while it reads and after.
  const again = page.getByRole('button', { name: 'Try Again' });
  await page.evaluate(() => {
    window.__wait = new Promise(done => (window.__answer = done));
  });
  await again.focus();
  await page.keyboard.press('Enter');
  await expect(cards(page).getByText('Loading the work…')).toBeVisible();
  await expect(again).toBeFocused();
  await page.evaluate(() => window.__answer());
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade so far, /);
  await expect(again).toBeFocused();
  await page.evaluate(() => (window.__works = true));
  await again.click();
  await expect(cards(page).getByRole('status')).toHaveCount(0);
  await expect(card(page, 'To Grade')).toHaveAccessibleName(/^4 to grade, /);
  await expect(card(page, 'To Grade')).toBeFocused();
});

for (const scheme of ['light', 'dark'])
  test(`every word can be read and fits, ${scheme} (A19 A20)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openDemo(page);
    await expect(card(page, 'To Grade')).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(violations.flatMap(({ id, nodes }) => nodes.map(node => `${id} ${node.failureSummary}`))).toEqual([]);
    await page.addStyleTag({ content: WIDE_CSS });
    for (const width of [1440, 1024, 800]) {
      await page.setViewportSize({ width, height: 800 });
      const bad = await page.locator('main').evaluate(main =>
        [main, ...main.querySelectorAll('*')]
          .filter(el => el.clientWidth > 1) // not the heading only a screen reader reads
          .filter(el => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline')
          .concat([...main.querySelectorAll('*')].filter(el => parseFloat(getComputedStyle(el).fontSize) < 12))
          .map(el => el.className),
      );
      expect(bad, String(width)).toEqual([]);
    }
  });
