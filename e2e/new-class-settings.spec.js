// Class Settings in the new web app (features/class-settings/): its frame and Details. Each test names the lines of
// docs/plans/class-settings-parity.md it holds.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';
import { NEW_APP, ON_LIVE_LAYER } from './new-app.js';
import { changesMade } from './new-changes.js';
import { FONTS, useFont } from './wide-font.js';

// The wide font is a style the page's own rules would refuse.
test.use({ bypassCSP: true, viewport: { width: 1440, height: 900 } });

const PAGE = `${NEW_APP}/class-settings`;
const list = page => page.getByRole('complementary', { name: 'Classes' });
const row = (page, name) => list(page).getByRole('button', { name });
const heading = (page, name) => page.getByRole('heading', { level: 1, name, exact: true });
const tab = (page, name) => page.getByRole('tab', { name, exact: true });
const description = page => page.getByLabel('Description');
const name = page => page.getByLabel('Class Name');
const block = (page, choice) =>
  page.getByRole('group', { name: 'Block' }).getByRole('button', { name: choice, exact: true });
const other = page => page.getByLabel('Other block or group');
const calls = (page, name) =>
  page.evaluate(wanted => window.__e2eRpcLog.filter(each => each.name === wanted).map(each => each.params), name);

const id = n => `e2e00000-0000-4000-8000-00000000000${n}`;
const [SCIENCE, ART, CLUB, OLD] = [1, 2, 3, 4].map(id);
const pupil = n => ({ id: `s${n}`, firstName: `Ann${n}`, lastName: 'Adams', sortName: `Adams Ann${n}` });
const CLASSES = {
  [CLUB]: { name: 'Chess', block: 'Lunch club' },
  [ART]: { name: 'Art 9', block: 'B', description: 'Room 101\n' },
  [OLD]: { name: 'Science 8 Last Year', block: 'C', archived: true },
  [SCIENCE]: {
    name: 'Science 8',
    block: 'A',
    gradeLevel: '8',
    description: 'Room 204',
    lateWorkPolicy: 'Hand it in within a week.',
  },
};

/** A signed-in teacher with four classes, Science 8 open. `unread` can't be loaded until window.__e2eFailReads is let go. */
async function signIn(page, { unread = [], asks = '' } = {}) {
  await mockAuth(page);
  await page.addInitScript(
    ({ classes, open, map, pupils, failing }) => {
      window.__e2eFailReads = failing;
      if (localStorage.getItem('e2e-seeded')) return;
      localStorage.setItem('e2e-seeded', '1');
      const rows = Object.entries(classes).map(([cid, row]) => [
        cid,
        { id: cid, gradingSystem: 'proficiency', ...row },
      ]);
      localStorage.setItem('gb-courses', JSON.stringify(Object.fromEntries(rows)));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: open }));
      for (const [cid] of rows) {
        localStorage.setItem(`gb-students-${cid}`, JSON.stringify(pupils));
        localStorage.setItem(`gb-learningMaps-${cid}`, JSON.stringify(map));
      }
    },
    { classes: CLASSES, open: SCIENCE, map: TEST_LEARNING_MAP, pupils: [pupil(1), pupil(2)], failing: unread },
  );
  await page.goto(PAGE + asks);
  await expect(list(page)).toBeVisible();
}

test('lists every class in block order, archived ones apart, each with its students (B1-B5, B8, O11)', async ({
  page,
}) => {
  await signIn(page);
  await expect(list(page).getByRole('listitem').getByRole('button')).toHaveText([
    /^A\s*Science 8\s*Block A · 2 Students$/,
    /^B\s*Art 9\s*Block B · 2 Students$/,
    /^C\s*Chess\s*Lunch club · 2 Students$/,
    /^C\s*Science 8 Last Year\s*Archived$/,
  ]);
  await expect(list(page).getByRole('heading', { name: 'Archived' })).toBeVisible();
  await expect(list(page).getByRole('link')).toHaveCount(0);
});

test('opens on the open class and Details, and the address keeps the class and the tab (A1-A3, A7, B9)', async ({
  page,
}) => {
  await signIn(page);
  await expect(page).toHaveTitle('FullVision — Class Settings');
  const switcher = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(switcher.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  await expect(heading(page, 'Science 8')).toBeVisible();
  await expect(page.getByText(/^Block A · Grade 8 · 2 Students · 0 Assessments · \d+ Competenc(y|ies)$/)).toBeVisible();
  await expect(tab(page, 'Details')).toHaveAttribute('aria-selected', 'true');
  await tab(page, 'Grading').click();
  await row(page, 'Art 9').click();
  await expect(heading(page, 'Art 9')).toBeVisible();
  await expect(tab(page, 'Grading')).toHaveAttribute('aria-selected', 'true');
  await page.reload();
  await expect(heading(page, 'Art 9')).toBeVisible();
  await expect(tab(page, 'Grading')).toHaveAttribute('aria-selected', 'true');
  await page.goto(`${NEW_APP}/dashboard?manage=nothing&course=${CLUB}`);
  await expect(heading(page, 'Chess')).toBeVisible();
  await expect(tab(page, 'Details')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Dashboard' }).click();
  await expect(page).toHaveTitle('FullVision — Dashboard');
});

test('an old link to sentence starters goes to its new page, and one to New Class opens it here (A4)', async ({
  page,
}) => {
  await signIn(page);
  await page.goto(`${NEW_APP}/dashboard?manage=starters`);
  // Until My Sentence Starters was built here, this went to today's page. It changed on purpose.
  await expect(page).toHaveURL(`${NEW_APP}/observations/starters`);
  await page.goto(`${NEW_APP}/dashboard?manage=new`);
  await expect(page).toHaveURL(`${NEW_APP}/class-settings?manage=new`);
});

test('looking at a class, an archived one too, makes it the open one nowhere, and is noted once a day (A8, A10)', async ({
  page,
}) => {
  await signIn(page);
  await row(page, 'Science 8 Last Year').click();
  await expect(heading(page, 'Science 8 Last Year')).toBeVisible();
  await expect(page.locator('header').getByText('Archived', { exact: true })).toBeVisible();
  await expect(row(page, 'Science 8 Last Year')).toContainText('2 Students · Archived');
  await expect(description(page)).toBeEditable();
  await row(page, 'Art 9').click();
  await expect(heading(page, 'Art 9')).toBeVisible();
  // Picking a class here keeps its photos another year (DECISIONS, "Photos stay with the class", 5).
  await row(page, 'Science 8 Last Year').click();
  await expect(heading(page, 'Science 8 Last Year')).toBeVisible();
  const ids = await page.evaluate(() =>
    Object.fromEntries(Object.values(window.COURSES).map(({ id, name }) => [name, id])),
  );
  const noted = async () => (await calls(page, 'note_course_opened')).map(each => each.p_course_id);
  await expect
    .poll(async () => (await noted()).filter(cid => cid !== SCIENCE).sort())
    .toEqual([ids['Art 9'], ids['Science 8 Last Year']].sort());
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').click();
  await expect(page.getByLabel('Select course')).toHaveValue(SCIENCE);
});

test('Open Gradebook makes the class the open one (B11, P1)', async ({ page }) => {
  await signIn(page);
  await row(page, 'Art 9').click();
  await page.getByRole('button', { name: 'Open Gradebook' }).click();
  await expect(page).toHaveURL(`${NEW_APP}/gradebook`);
  await expect(page.getByLabel('Select course')).toHaveValue(ART);
});

test('a class the address names is read before the others, and one that arrives later is read too (B5, B7)', async ({
  page,
}) => {
  await signIn(page, { asks: `?class=${CLUB}` });
  await expect(row(page, 'Art 9')).toContainText('2 Students');
  const read = (await calls(page, 'get_class_bundle')).map(each => each.p_course_id);
  expect(read.indexOf(CLUB)).toBeGreaterThan(-1);
  expect(read.indexOf(CLUB)).toBeLessThan(read.indexOf(ART));
  await page.evaluate(late => window.saveCourses({ ...window.COURSES, [late]: { id: late, name: 'Drama' } }), id(5));
  // The pretend server has no such class, so what counts is that it was asked.
  await expect.poll(async () => (await calls(page, 'get_class_bundle')).map(each => each.p_course_id)).toContain(id(5));
});

test('a class made a moment ago keeps what is being typed as the server names it (A17)', async ({ page }) => {
  await signIn(page);
  await page.evaluate(serverId => {
    const { rpc } = window._supabase;
    const named = new Promise(resolve => (window.__name = resolve));
    window._supabase.rpc = async (name, asks) =>
      name === 'create_course' ? (await named, { data: serverId, error: null }) : rpc(name, asks);
    window.createCourse({ name: 'Drama', description: 'Stage' });
  }, id(5));
  await row(page, 'Drama').click();
  await expect(page).toHaveURL(/course=c/);
  await description(page).fill('Room 12, the stage');
  await description(page).evaluate(box => box.setSelectionRange(7, 7));
  await page.evaluate(() => window.__name());
  await expect(page).toHaveURL(new RegExp(`course=${id(5)}$`));
  await expect(description(page)).toBeFocused();
  await page.keyboard.type(' now');
  await expect(description(page)).toHaveValue('Room 12 now, the stage');
  await tab(page, 'Grading').click();
  await expect(heading(page, 'Drama')).toBeVisible();
  await expect
    .poll(async () => (await calls(page, 'update_course')).at(-1))
    .toMatchObject({ p_course_id: id(5), p_patch: { description: 'Room 12 now, the stage' } });
});

test('a class picked before it is read says it is loading, with nothing to edit (B5, B7)', async ({ page }) => {
  await signIn(page);
  await page.addInitScript(late => {
    const { rpc } = window._supabase;
    const answered = new Promise(resolve => (window.__answer = resolve));
    window._supabase.rpc = async (name, asks) => {
      if (asks?.p_course_id === late) await answered;
      return rpc(name, asks);
    };
  }, OLD);
  await page.reload();
  await row(page, 'Science 8 Last Year').click();
  await expect(heading(page, 'Science 8 Last Year')).toBeVisible();
  await expect(page.locator('main').getByRole('status')).toHaveText('Loading this class…');
  await expect(page.getByRole('tab')).toHaveCount(0);
  await page.evaluate(() => window.__answer());
  await expect(description(page)).toBeVisible();
});

test('a class that did not load says so, and Try Again reads it (B5)', async ({ page }) => {
  await signIn(page, { unread: [ART] });
  await row(page, 'Art 9').click();
  await expect(page.getByRole('alert').locator('p')).toHaveText([
    'This Class Didn’t Load',
    'Check your internet connection, then try again. Nothing you saved is lost.',
  ]);
  await expect(row(page, 'Art 9')).toContainText('Not Loaded');
  await expect(description(page)).toHaveCount(0);
  await page.evaluate(() => {
    window.__e2eFailReads = null;
    const { rpc } = window._supabase;
    const answered = new Promise(resolve => (window.__answer = resolve));
    window._supabase.rpc = async (name, asks) => (await answered, rpc(name, asks));
  });
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(page.getByRole('button', { name: 'Trying Again…' })).toBeFocused();
  await page.evaluate(() => window.__answer());
  await expect(description(page)).toBeVisible();
  await expect(row(page, 'Art 9')).toContainText('2 Students');
});

test('the name, block and late work policy save as they are left, and the list follows (O3, O7-O11)', async ({
  page,
}) => {
  await signIn(page);
  const late = page.getByLabel('Late Work Policy');
  await expect(late).toHaveValue('Hand it in within a week.');
  await expect(late).toHaveAttribute('placeholder', 'e.g. Late assignments lose 10% per day, up to 3 days.');
  await expect(late).toHaveAccessibleDescription('Optional. Printed reports with a Score Distribution block show it.');
  await name(page).fill(' Science 9 ');
  await late.fill('');
  await expect(heading(page, 'Science 9')).toBeVisible();
  await expect(block(page, 'A')).toHaveAttribute('aria-pressed', 'true');
  // Typing beside the choices lets the choice go; leaving saves it.
  await other(page).fill('lunch club');
  await expect(block(page, 'A')).toHaveAttribute('aria-pressed', 'false');
  await other(page).blur();
  await expect(row(page, 'Science 9')).toContainText('lunch club');
  await block(page, 'X').click();
  await expect(other(page)).toHaveValue('');
  await expect(row(page, 'Science 9')).toContainText('Block X');
  await block(page, 'None').click();
  await expect(block(page, 'None')).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(async () => Object.assign({}, ...(await calls(page, 'update_course')).map(each => each.p_patch)))
    .toMatchObject({ name: 'Science 9', block: null, late_work_policy: null });
  await page.reload();
  await expect(name(page)).toHaveValue('Science 9');
  await expect(late).toHaveValue('');
});

test('a class needs a name: a blank one is not saved and takes the cursor back (O2)', async ({ page }) => {
  await signIn(page);
  await name(page).fill('  ');
  await page.keyboard.press('Tab');
  await expect(name(page)).toHaveAccessibleDescription('A class needs a name.');
  await expect(name(page)).toBeFocused();
  const red = await page.getByText('A class needs a name.').evaluate(words => getComputedStyle(words).color);
  await expect(name(page)).toHaveCSS('border-color', red);
  await page.keyboard.press('Tab');
  await expect(name(page)).toBeFocused();
  expect(await changesMade(page, 'update_course')).toEqual([]);
  await name(page).fill('S');
  await expect(name(page)).toHaveAccessibleDescription('');
  await expect(name(page)).not.toHaveCSS('border-color', red);
});

test('the Dashboard opens this page (P1)', async ({ page }) => {
  await signIn(page);
  await page.goto(`${NEW_APP}/dashboard`);
  await page.locator('main').getByRole('link', { name: 'Class Settings', exact: true }).click();
  await expect(heading(page, 'Science 8')).toBeVisible();
});

test('looking and leaving writes nothing, whatever spaces are stored (O6)', async ({ page }) => {
  await signIn(page, { asks: `?class=${ART}` });
  await expect(description(page)).toHaveValue('Room 101\n');
  await description(page).focus();
  await row(page, 'Chess').click();
  await expect(heading(page, 'Chess')).toBeVisible();
  expect(await page.evaluate(cid => window.COURSES[cid].description, ART)).toBe('Room 101\n');
  expect(await changesMade(page, 'update_course')).toEqual([]);
});

test('changes the description on leaving it (O6)', async ({ page }) => {
  await signIn(page);
  await expect(description(page)).toHaveAttribute('placeholder', 'Optional course description…');
  await description(page).fill('  Room 310 ');
  expect(await calls(page, 'update_course')).toEqual([]);
  await description(page).blur();
  await expect(description(page)).toHaveValue('Room 310');
  await expect.poll(() => calls(page, 'update_course')).toHaveLength(1);
  const [sent] = await calls(page, 'update_course');
  expect(sent).toMatchObject({ p_course_id: SCIENCE, p_patch: { description: 'Room 310' } });
  expect(Object.keys(sent.p_patch).filter(key => !key.startsWith('_'))).toEqual(['description']);
  // Leaving it as it was sends nothing more.
  await description(page).focus();
  await description(page).blur();
  expect(await calls(page, 'update_course')).toHaveLength(1);
});

test('what is typed is saved by every way out, and stays while the list redraws (A16, A17, AB2)', async ({ page }) => {
  await signIn(page);
  await description(page).fill('Half a thought');
  await description(page).evaluate(box => box.setSelectionRange(4, 4));
  await page.evaluate(cid => window.updateCourse(cid, { name: 'Art 10' }), ART);
  await expect(row(page, 'Art 10')).toBeVisible();
  await expect(description(page)).toHaveValue('Half a thought');
  await expect(description(page)).toBeFocused();
  expect(await description(page).evaluate(box => box.selectionStart)).toBe(4);
  await row(page, 'Art 10').click();
  await expect(description(page)).toHaveValue('Room 101\n');
  await row(page, 'Science 8 Block A').click();
  await expect(description(page)).toHaveValue('Half a thought');
  // Back takes the box away with the cursor still in it.
  await page.getByRole('link', { name: 'Gradebook', exact: true }).click();
  await page.goBack();
  await description(page).fill('A whole one');
  await page.goForward();
  await expect(page).toHaveURL(`${NEW_APP}/gradebook`);
  await page.goBack();
  await expect(description(page)).toHaveValue('A whole one');
});

test('words saved on another device replace those being typed over, for good (A18)', async ({ page }) => {
  await signIn(page);
  await description(page).fill('Mine');
  await page.evaluate(cid => window.updateCourse(cid, { description: 'Theirs' }), SCIENCE);
  await expect(description(page)).toHaveValue('Theirs');
  await page.evaluate(cid => window.updateCourse(cid, { description: 'Room 204' }), SCIENCE);
  await expect(description(page)).toHaveValue('Room 204');
  await description(page).blur();
  await expect(description(page)).toHaveValue('Room 204');
  expect((await calls(page, 'update_course')).map(each => each.p_patch.description)).not.toContain('Mine');
});

test('offline, a change shows at once and is sent later (A23)', async ({ page, context }) => {
  await signIn(page);
  await expect(row(page, 'Chess')).toContainText('2 Students');
  await context.setOffline(true);
  await description(page).fill('Room 12');
  await description(page).blur();
  await expect(description(page)).toHaveValue('Room 12');
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await calls(page, 'update_course')).toEqual([]);
  await context.setOffline(false);
  await expect.poll(async () => (await calls(page, 'update_course'))[0]?.p_patch.description).toBe('Room 12');
});

test('one Tab stop for the tabs, and the arrows go round them (B13, B14, AB1, AB3)', async ({ page }) => {
  await signIn(page);
  await tab(page, 'Details').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tab(page, 'Competencies')).toBeFocused();
  await expect(tab(page, 'Competencies')).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/manage=competencies/);
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Details')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(name(page)).toBeFocused();
});

/** The server says no to a call by this name, or answers it once it is let to. The live app has no call that counts drafts: it
    asks for all the server has of the class, and counts (data-api/pageSwitches.ts). */
const NOW = ON_LIVE_LAYER ? { course_draft_count: 'exchange' } : {};
const answers = (page, call, how) =>
  page.evaluate(
    ([name, is]) => {
      const client = window._supabase;
      const ask = (window.askedFirst ??= client.rpc.bind(client)); // the last way asked for is the one that holds
      const held = [];
      window.answerNow = () => held.splice(0).forEach(go => go());
      client.rpc = (asked, params) => {
        if (asked !== name) return ask(asked, params);
        if (is === 'late')
          return new Promise(resolve =>
            held.push(() => resolve(name === 'exchange' ? ask(asked, params) : { data: 3, error: null })),
          );
        return Promise.resolve({ data: null, error: { code: '22023', message: 'no' } });
      };
    },
    [NOW[call] ?? call, how],
  );
const pageOn = page =>
  page.addInitScript(cid => {
    localStorage.setItem(`gb-courseconfig-${cid}`, '{"student_page_enabled":true,"return_grades":"on_return"}');
    localStorage.setItem(`gb-bundle-meta-${cid}`, '{"studentPage":true}');
  }, SCIENCE);
const studentPage = page => page.getByRole('switch', { name: 'Student Page' });

test('the Student Page stays off when the server says no, and the tab says so (H3)', async ({ page }) => {
  await signIn(page, { asks: '?manage=student-page' });
  await expect(studentPage(page)).not.toBeChecked();
  await page.evaluate(() => (window.__e2eFailWrites = true));
  await studentPage(page).click();
  await expect(page.getByText('Could not change this. Check the connection and try again.')).toBeVisible();
  await expect(studentPage(page)).not.toBeChecked();
  expect(await page.evaluate(cid => window.getReturnSettings(cid).student_page, SCIENCE)).toBe(false);
});

test('drafts the server can’t count change nothing, nor does a count that comes after the teacher has gone (H9, H10)', async ({
  page,
}) => {
  await pageOn(page);
  await signIn(page, { asks: '?manage=student-page' });
  await expect(studentPage(page)).toBeChecked();
  await answers(page, 'course_draft_count', 'no');
  await studentPage(page).click();
  await expect(page.getByText(/^Could not check for grades waiting to be returned/).first()).toBeVisible();
  await expect(studentPage(page)).toBeChecked();
  await answers(page, 'course_draft_count', 'late');
  await studentPage(page).click();
  await expect(page.getByText('Changing…').first()).toBeVisible();
  await tab(page, 'Details').click();
  await expect(name(page)).toBeVisible();
  await page.evaluate(() => window.answerNow());
  await page.waitForTimeout(300); // time for a question to be drawn, if one came
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(await page.evaluate(cid => window.getReturnSettings(cid).student_page, SCIENCE)).toBe(true);
});

test('a reflection that can’t be saved stays as it was typed (M20)', async ({ page }) => {
  await pageOn(page);
  await signIn(page, { asks: '?manage=questionnaires' });
  await page.getByRole('button', { name: 'New Reflection' }).click();
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Exit Reflection');
  await page.getByRole('textbox', { name: 'Question 1', exact: true }).fill('What helped?');
  await page.getByRole('textbox', { name: 'Option 1', exact: true }).fill('Labs');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Notes');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Quizzes');
  await answers(page, 'upsert_questionnaire', 'no');
  await page.getByRole('button', { name: 'Save, Keep Off' }).click();
  await expect(
    page.getByText('Could not save this reflection. Check the connection and try again.', { exact: true }),
  ).toBeVisible();
  const isAllThere = async () => {
    for (const [box, typed] of [
      ['Title', 'Exit Reflection'],
      ['Question 1', 'What helped?'],
      ['Option 1', 'Labs'],
      ['Option 2', 'Notes'],
      ['Option 3', 'Quizzes'],
    ])
      await expect(page.getByRole('textbox', { name: box, exact: true })).toHaveValue(typed);
  };
  await isAllThere();
  // And from what this device kept.
  await page.reload();
  await page.getByRole('button', { name: 'Edit question 1', exact: true }).click();
  await isAllThere();
});

const menu = async (page, item) => {
  await page.getByRole('button', { name: 'Class Actions' }).click();
  await page.getByRole('menuitem', { name: item }).click();
};

test('a class is archived and put back, and a copy opens in its block (P2, P5, P7, P9, P10, P14)', async ({ page }) => {
  await signIn(page);
  await expect(description(page)).toHaveValue('Room 204');
  await menu(page, 'Archive Class');
  await expect(row(page, 'Science 8 2 Students · Archived')).toBeVisible();
  await menu(page, 'Unarchive Class');
  await expect(row(page, 'Science 8 Block A')).toBeVisible();
  await page.evaluate(serverId => {
    const { rpc } = window._supabase;
    window._supabase.rpc = async (name, asks) =>
      name === 'create_course' || name.startsWith('upsert_')
        ? { data: name === 'create_course' ? serverId : crypto.randomUUID(), error: null }
        : rpc(name, asks);
  }, id(6));
  await menu(page, 'Duplicate Class');
  const box = page.getByRole('dialog', { name: 'Duplicate Block A · Science 8' });
  await box.getByRole('button', { name: 'D', exact: true }).click();
  await box.getByRole('button', { name: 'Duplicate' }).click();
  await expect(page.getByText(/^Block D · Grade 8 · 0 Students/)).toBeVisible();
  await expect(description(page)).toHaveValue('Room 204');
});

test('a backup makes a new class, and a wrong file says so (Q1, Q5, Q7, Q8, Q11, Q18)', async ({ page }) => {
  await signIn(page);
  await expect(description(page)).toHaveValue('Room 204');
  const saving = page.waitForEvent('download');
  await menu(page, 'Download Class Backup');
  const file = await saving;
  expect(file.suggestedFilename()).toMatch(new RegExp(`^gradebook-${SCIENCE}-\\d{4}-\\d\\d-\\d\\d\\.json$`));
  await list(page).getByRole('button', { name: 'Restore from Backup' }).click();
  const box = page.getByRole('dialog', { name: 'Restore Class from Backup' });
  await box
    .getByLabel('Backup File')
    .setInputFiles({ name: 'a.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(box.getByRole('status')).toHaveText(
    "This file isn't a class backup. Choose the .json file Download Class Backup saved.",
  );
  await box.getByLabel('Backup File').setInputFiles(await file.path());
  await expect(box.getByRole('status')).toContainText('2 Students · 0 Assessments · Saved');
  await box.getByLabel('Class Name').fill('Science 8 Again');
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Science 8 Again')).toBeVisible();
  await expect(row(page, 'Science 8 Block A')).toBeVisible();
  await expect.poll(async () => (await calls(page, 'import_json_restore')).length).toBe(1);
});

test('terms are typed, checked and saved to another class too (X9, X11, X12, X16, X18, X22)', async ({ page }) => {
  await signIn(page, { asks: '?manage=terms' });
  await page.getByRole('button', { name: 'Create New' }).click();
  await expect(page.getByLabel('Term name')).toHaveCount(4);
  const save = page.getByRole('button', { name: 'Save Terms' });
  await page.getByRole('button', { name: '2 Semesters' }).click();
  await page.getByLabel('End date').first().fill('2030-01-01');
  await expect(save).toBeDisabled();
  await page.getByRole('button', { name: '2 Semesters' }).click();
  // What is typed is there after another tab.
  await tab(page, 'Details').click();
  await tab(page, 'Reporting Terms').click();
  await expect(page.getByLabel('Term name')).toHaveCount(2);
  await page.getByRole('button', { name: 'B · Art 9' }).click();
  await save.click();
  await expect(page.getByRole('button', { name: 'Edit Dates' })).toBeVisible();
  await row(page, 'Art 9').click();
  await expect(page.getByRole('button', { name: 'Edit Dates' })).toBeVisible();
});

test('terms typed and not saved ask before the page is left, and are lost only on a yes (Dec 24, 20)', async ({
  page,
}) => {
  await signIn(page, { asks: '?manage=terms' });
  const stored = () => page.evaluate(cid => window.getReportingTerms(cid).length, SCIENCE);
  const leave = () => page.getByRole('navigation').getByRole('link', { name: 'Assignments', exact: true }).click();
  await page.getByRole('button', { name: 'Create New' }).click();
  await page.getByLabel('Term name').first().fill('Fall');
  await tab(page, 'Details').click(); // another tab keeps them, and asks nothing
  await expect(name(page)).toBeVisible();
  await leave();
  const asked = page.getByRole('alertdialog', { name: 'Unsaved Changes' });
  await asked.getByRole('button', { name: 'Cancel' }).click();
  await tab(page, 'Reporting Terms').click();
  await expect(page.getByLabel('Term name').first()).toHaveValue('Fall');
  await leave();
  await asked.getByRole('button', { name: 'Leave Anyway' }).click();
  await expect(page).toHaveURL(/assignments/);
  expect(await stored()).toBe(0);
  await page.goBack();
  await tab(page, 'Reporting Terms').click();
  await expect(page.getByRole('button', { name: 'Create New' })).toBeVisible();
  await expect(page.getByLabel('Term name')).toHaveCount(0);
});

test.describe('in Demo Mode', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(NEW_APP + '/login.html?demo=1');
    await expect(page.getByRole('complementary').getByRole('listitem')).toHaveCount(27);
    await page.goto(PAGE);
    await expect(description(page)).toBeVisible();
  });

  test('keeps a change on this device, with nothing sent (A12, AB10)', async ({ page }) => {
    const sent = [];
    page.on('request', request => /^http(?!:..localhost)/.test(request.url()) && sent.push(request.url()));
    await description(page).fill('Room 204');
    await description(page).blur();
    await page.reload();
    await expect(description(page)).toHaveValue('Room 204');
    expect(sent).toEqual([]);
  });

  for (const colorScheme of ['light', 'dark'])
    test(`has no accessibility fault, ${colorScheme} (A13, AB8)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      // Loaded in its theme: words are still fading between the two just after a switch.
      await page.reload();
      await expect(description(page)).toBeVisible();
      const found = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(found.violations.flatMap(({ id: rule, nodes }) => nodes.map(n => `${rule}: ${n.target}`))).toEqual([]);
    });

  for (const font of FONTS)
    test(`fits from a phone to a wide screen in the ${font} font (A14, A15, B17)`, async ({ page }) => {
      await useFont(page, font);
      for (const width of [375, 768, 1024, 1280, 1440, 1680]) {
        await page.setViewportSize({ width, height: 800 });
        const over = await page
          .locator('main')
          .evaluate(main =>
            [main, ...main.querySelectorAll('section, header, aside, [role=tablist]')]
              .filter(each => each.scrollWidth > each.clientWidth + 1)
              .map(each => each.className),
          );
        expect(over, `${width} px`).toEqual([]);
        await expect(list(page).getByRole('button', { name: '+ New Class' })).toBeInViewport({ ratio: 1 });
      }
    });
});
