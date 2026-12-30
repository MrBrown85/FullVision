// Groups Asking on the phone app: students make groups with a code on their own phones, and the teacher answers them from
// the Grade tab. Each answer is on its group once, and the work's groups are the ones the teacher left. Read back from the
// database.
import { expect, test as base } from './saves.js';
import { ask, quoted } from './local-database.js';
import { answerPage, signOut } from './saves.js';
import { openStudent } from './student.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const PAIRS = [
  [
    { first: 'Ada', number: '9000001' },
    { first: 'Ben', number: '9000002' },
  ],
  [
    { first: 'Cleo', number: '9000003' },
    { first: 'Dev', number: '9000004' },
  ],
];
/** What the phone asks for a class with, on either layer. */
const CLASS_COMES = ['my_classes', 'exchange', 'list_teacher_courses', 'get_class_bundle'];
const button = (within, name) => within.getByRole('button', { name, exact: true });

/** The teacher makes work for groups that students make themselves, each with the teacher's yes. */
async function makeWork(page, database) {
  const title = `Bridge Project ${Date.now().toString(36)}`;
  const flip = async name => {
    const one = page.getByRole('switch', { name });
    await expect(one).toBeVisible();
    if (!(await one.isChecked())) await one.press('Space');
    await expect(one).toBeChecked();
  };
  await page.goto(`/class-settings?course=${database.course}`);
  await page.getByRole('tab', { name: 'Student Page' }).click();
  await flip('Send Work');
  await page.goto(`/assignments/new?course=${database.course}`);
  await page.getByLabel('Assignment Title').fill(title);
  await page.getByRole('combobox', { name: /Category/ }).selectOption({ label: 'Class Work' });
  await button(page, 'Points').click();
  await button(page, 'Group').click();
  await button(page.getByRole('group', { name: 'Do Students Send You Their Work?' }), 'Yes').click();
  await flip('Students Make Their Own Groups');
  await flip('With My Permission');
  await page.getByLabel('How Many in a Group?').fill('2');
  await button(page, 'Create Assessment').click();
  await expect.poll(() => database.rows('assessment', { title })).toHaveLength(1);
  return database.only('assessment', { title });
}

/** One student starts a group on their phone, and the other joins it with its code. */
async function makeGroup(browser, database, title, [one, other]) {
  const open = async who => {
    const phone = await openStudent(browser, database, who);
    await phone.locator('[data-segment="upcoming"]').click();
    const piece = phone.locator('.sp-piece').filter({ hasText: title }).locator('visible=true');
    await piece.locator('[data-act="send-open"]').first().click();
    return phone;
  };
  const starter = await open(one);
  await button(starter, 'Create Group').click();
  const said = await starter.getByRole('img', { name: /^Code / }).getAttribute('aria-label');
  const joiner = await open(other);
  await button(joiner, 'Join Group').click();
  await joiner.locator('#sp-tm-code').fill(said.replace('Code ', '').replaceAll(' ', ''));
  await joiner.locator('#sp-tm-join').click();
  await expect(joiner.getByRole('region', { name: 'In your group' })).toContainText(one.first);
  for (const phone of [starter, joiner]) await phone.context().close();
}

const test = base.extend({
  /** Work with two groups asking on it: Ada and Ben, then Cleo and Dev. */
  work: async ({ page, database, browser }, use) => {
    page.setDefaultTimeout(15_000);
    const work = await makeWork(page, database);
    for (const pair of PAIRS) await makeGroup(browser, database, work.title, pair);
    expect(await answers(work.id)).toEqual(['Ada, Ben: asking', 'Cleo, Dev: asking']);
    await use(work.id);
  },
  /** The teacher's phone, on what those groups ask. */
  sheet: async ({ browser, contextOptions, saves, work }, use, info) => {
    const context = await browser.newContext({ ...contextOptions, ...PHONE });
    const phone = await context.newPage();
    phone.setDefaultTimeout(15_000);
    await answerPage(phone, saves);
    await phone.goto(`${STUDENT_PAGE}/teacher-mobile/index.html`);
    await phone.locator('#m-si-email').fill(TEACHER);
    await phone.locator('#m-si-password').fill(SERVER.password);
    // The class comes only once Grade is tapped, as on a slow connection: the bar shows before it, and the tap counts.
    let isTapped = () => {};
    const tapped = new Promise(resolve => (isTapped = resolve));
    saves.onSave = async ({ name, land }) => {
      if (CLASS_COMES.includes(name)) await tapped;
      await (
        await land()
      )();
    };
    await phone.locator('#m-si-submit').click();
    await phone.locator('.m-tab-item[data-tab="grade"]').click();
    isTapped();
    saves.onSave = null;
    await phone.locator('.m-seg-btn[data-val="all"]').click();
    // The list is drawn again as each of the class's loads lands. So the button is waited for until it stays, in view and
    // with nothing over it, such as the tab bar. Then it is pressed once, where it is (`force`), as a finger does: a list
    // drawn again just then has its new button there. A press that opens nothing still fails here. Playwright's `trial`
    // can't do the looking: it presses too, and hides that only from what listens after it. The app hears it first.
    const asking = phone.locator(`.m-tg-team[data-aid="${work}"]`);
    await expect(async () => {
      const stays = await asking.evaluate(async one => {
        one.scrollIntoView({ block: 'center' });
        await new Promise(done => setTimeout(done, 300));
        const { x, y, width, height } = one.getBoundingClientRect();
        return one.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      });
      expect(stays).toBe(true);
    }).toPass({ timeout: 15_000 });
    await expect(phone.locator('.m-team-sheet')).toHaveCount(0);
    await asking.click({ force: true });
    await expect(phone.locator('.m-team-sheet')).toBeVisible();
    await use(phone.locator('.m-team-sheet'));
    await signOut(phone, info);
    await context.close();
  },
});
test.setTimeout(90_000);

const listOf = async query =>
  JSON.parse(await ask(`select coalesce(json_agg(line order by line), '[]') from (${query}) x`));

/** Every group students made on it, everyone who was in it and what it was answered: "Ada, Ben: ok". */
const answers = work =>
  listOf(
    IS_NEW
      ? `select string_agg(p.first_name, ', ' order by p.first_name) || ': ' || fv.team_state(t) as line
           from fv.team t, jsonb_array_elements(t.members) m join fv.student s on s.id::text = m->>'student'
           join fv.person p on p.id = s.person_id where t.assessment_id = ${quoted(work)} group by t.id, t`
      : `select string_agg(s.first_name, ', ' order by s.first_name) || ': ' || t.state as line
           from public.assessment_team t join public.assessment_team_member m on m.team_id = t.id
           join public.enrollment e on e.id = m.enrollment_id join public.student s on s.id = e.student_id
          where t.assessment_id = ${quoted(work)} group by t.id, t.state`,
  );

/** The groups the work has now: "Ada, Ben". */
const groups = work =>
  listOf(
    IS_NEW
      ? `select string_agg(p.first_name, ', ' order by p.first_name) as line
           from fv.assessment a, fv.groups_on(a) with ordinality g (team, members, is_together, n)
           join fv.student s on s.id = any (g.members) join fv.person p on p.id = s.person_id
          where a.id = ${quoted(work)} group by g.n`
      : `select string_agg(s.first_name, ', ' order by s.first_name) as line
           from public.assessment a, jsonb_array_elements(a.collab_config->'groups') with ordinality g (ids, n),
                jsonb_array_elements_text(g.ids) member (id)
           join public.enrollment e on e.id::text = member.id join public.student s on s.id = e.student_id
          where a.id = ${quoted(work)} group by g.n`,
  );

const group = (sheet, names) => sheet.locator('.m-team-group', { hasText: names });

test('OK keeps one group on the work, and Say No takes the other off it', async ({ sheet, work }) => {
  await button(group(sheet, 'Ada and Ben'), 'OK').click();
  await expect.poll(() => answers(work)).toEqual(['Ada, Ben: ok', 'Cleo, Dev: asking']);
  await expect(group(sheet, 'Ada and Ben')).toHaveCount(0);
  await button(group(sheet, 'Cleo and Dev'), 'Say No').click();
  await expect.poll(() => answers(work)).toEqual(['Ada, Ben: ok', 'Cleo, Dev: no']);
  expect(await groups(work)).toEqual(['Ada, Ben']);
});

test('OK All answers every group that asks', async ({ sheet, work }) => {
  await button(sheet, 'OK All 2').click();
  await expect.poll(() => answers(work)).toEqual(['Ada, Ben: ok', 'Cleo, Dev: ok']);
  expect(await groups(work)).toEqual(['Ada, Ben', 'Cleo, Dev']);
});

test('Change moves one student to another group, and nobody else', async ({ sheet, work }) => {
  await button(group(sheet, 'Ada and Ben'), 'Change').click();
  await sheet.locator('.m-team-pick', { hasText: 'Ben Cedar' }).click();
  await sheet.locator('.m-team-pick', { hasText: 'Cleo and Dev' }).click();
  await expect.poll(() => groups(work)).toEqual(['Ben, Cleo, Dev']);
});
