// Write Comments: what two devices save of one student's comment, and what one saves twice, each read from the database.
// The rules are docs/plans/reporting-parity.md's, named by their lines. The class has no reporting terms, so it has six
// reports, and each test here has one to itself.
import { foot, grader, level, openGrader } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const box = (page, name) => page.getByRole('region', { name, exact: true });
const student = page => page.getByRole('heading', { level: 1 });
const words = page => page.getByRole('textbox', { name: 'Teacher comment. Click to type.' });
const fresh = () => Date.now().toString(36);

async function openComment(page, database, first, report) {
  const id = await database.student(first);
  await page.goto(`/reports?course=${database.course}&tab=questionnaire&student=${id}`);
  await page.getByLabel('Report', { exact: true }).and(page.locator('select')).selectOption(String(report));
  await expect(student(page)).toContainText(first);
  return { p_enrollment_id: id, p_term: report };
}

/** What the database has of the student's comment in the report. */
const ratingOf = (database, { p_enrollment_id, p_term }) =>
  database.rows('term_rating', { enrollment_id: p_enrollment_id, term: String(p_term) }).then(([row]) => row);

/** The device loses its connection as it sends this save, until `back` is called. */
function losing(saves, lost) {
  const state = { tries: 0 };
  saves.onSave = async ({ name, route, land }) => {
    if (name !== lost) return (await land())();
    state.tries += 1;
    await route.abort('connectionreset');
  };
  return { state, back: () => (saves.onSave = null) };
}

const open = async (page, name) => {
  const head = box(page, name).getByRole('heading', { level: 2 }).getByRole('button');
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
};

const HABITS = { 'Completes Work': 'completes', 'Works With Others': 'others', 'Takes Part': 'part' };
/** The habits rated on the page, as the teacher sees them. */
const ratedOn = async page => {
  const all = await page
    .getByRole('slider')
    .evaluateAll(sliders => sliders.map(slider => ['aria-label', 'aria-valuenow'].map(at => slider.getAttribute(at))));
  return Object.fromEntries(all.flatMap(([name, now]) => (now ? [[HABITS[name] ?? name, Number(now)]] : [])));
};

test('habits rated on two devices: the set changed last wins whole, and a comment typed meanwhile stays (H28)', async ({
  page,
  database,
  saves,
}) => {
  await page.clock.install();
  const place = await openComment(page, database, 'Ben', 2);
  const read = () => ratingOf(database, place);
  const text = `Ben asks good questions, ${fresh()}.`;
  await page.getByRole('button', { name: /^No comment yet/ }).click();
  await page.keyboard.type(text);
  await expect.poll(async () => (await read())?.narrative_html ?? '').toContain(text);
  // Rated here first, but the connection drops; rated on the other device after that.
  const { state, back } = losing(saves, 'save_term_rating');
  await page.getByRole('slider', { name: 'Completes Work', exact: true }).press('4');
  await expect.poll(() => state.tries).toBeGreaterThan(0);
  await page.clock.fastForward('01:00'); // later there: how long a save takes to arrive is never that
  await database.call('save_term_rating', { ...place, p_payload: { habits: { part: 2 } } });
  const sent = saves.sent.length;
  back();
  const landed = () => saves.sent.slice(sent).filter(({ name }) => name === 'save_term_rating').length;
  await expect.poll(landed, { timeout: 45_000 }).toBeGreaterThan(0);
  await expect(button(page, 'All changes saved')).toBeAttached({ timeout: 45_000 });
  expect((await read()).habits).toEqual({ part: 2 });
  expect((await read()).narrative_html).toContain(text);
  // Rated here last: the whole set this page shows, with the one habit changed. It may show its own set still, or the
  // other device's that won, but no mix of them; and nothing stays of a set it has not heard of.
  await database.call('save_term_rating', { ...place, p_payload: { habits: { others: 1 } } });
  const shown = await ratedOn(page);
  expect([{ completes: 4 }, { part: 2 }]).toContainEqual(shown);
  await page.getByRole('slider', { name: 'Takes Part', exact: true }).press('3');
  await expect.poll(async () => (await read()).habits).toEqual({ ...shown, part: 3 });
});

test('absences and lates typed on two devices: the pair changed last wins (H29)', async ({ page, database, saves }) => {
  await page.clock.install();
  const place = await openComment(page, database, 'Cleo', 2);
  const read = async () => {
    const { absences, lates } = (await ratingOf(database, place)) ?? {};
    return [absences, lates];
  };
  await open(page, 'Attendance');
  const total = name => box(page, 'Attendance').getByLabel(name);
  const { state, back } = losing(saves, 'save_term_attendance');
  await total('Classes Absent').fill('7');
  await page.keyboard.press('Enter');
  await expect.poll(() => state.tries).toBeGreaterThan(0);
  await page.clock.fastForward('01:00'); // later there: how long a save takes to arrive is never that
  await database.call('save_term_attendance', { ...place, p_absences: 3, p_lates: 1 });
  back();
  await expect(button(page, 'All changes saved')).toBeAttached({ timeout: 45_000 });
  expect(await read()).toEqual([3, 1]);
  // Typed here last: the pair this page shows, its own or the one that won, and nothing of one it has not heard of.
  await database.call('save_term_attendance', { ...place, p_absences: 2, p_lates: 8 });
  const shown = [await total('Classes Absent').inputValue(), await total('Times Late').inputValue()];
  expect([
    ['7', ''],
    ['3', '1'],
  ]).toContainEqual(shown);
  await total('Times Late').fill('5');
  await page.keyboard.press('Enter');
  await expect.poll(read).toEqual([Number(shown[0]), 5]);
});

test('approving the same words again keeps the first approval’s time, and new words take a new one (M31)', async ({
  page,
  database,
}) => {
  const place = await openComment(page, database, 'Ada', 3);
  const read = () => ratingOf(database, place);
  const approve = () => button(page, 'Approve and Next ›').click();
  await page.getByRole('button', { name: /^No comment yet/ }).click();
  await page.keyboard.type(`Ada plans with care, ${fresh()}.`);
  await approve();
  await expect.poll(async () => (await read())?.approved_at ?? null).not.toBeNull();
  const first = await read();

  await openComment(page, database, 'Ada', 3);
  await approve();
  await expect.poll(async () => (await read()).draft_meta.approved_at).not.toBe(first.draft_meta.approved_at);
  expect((await read()).approved_at).toBe(first.approved_at);

  await openComment(page, database, 'Ada', 3);
  await words(page).press('Enter');
  await page.keyboard.type(' She checks her work.');
  await approve();
  await expect.poll(async () => (await read()).narrative_html).toContain('She checks her work.');
  await expect.poll(async () => (await read()).approved_at ?? first.approved_at).not.toBe(first.approved_at);
});

test('while a returned grade is regraded, the comment uses the note it was returned with (G30)', async ({
  page,
  database,
}) => {
  const [enrollment_id, assessment_id] = [await database.student('Cleo'), await database.work('Rubric Lab')];
  const holds = { enrollment_id, assessment_id };
  const [before, after] = [`Planned each step ${fresh()}`, `Changed the plan ${fresh()}`];
  const note = async text => {
    const line = grader(page).getByLabel('Note for the Report', { exact: true });
    if (!(await line.isVisible())) await grader(page).getByText('Note for the Report').first().click();
    await line.fill(text);
    await line.press('Enter');
    await expect.poll(async () => (await database.rows('score', holds))[0]?.report_note).toBe(text);
  };
  const giveBack = async () => {
    await foot(page).getByRole('button', { name: 'More Ways to Return' }).click();
    await page.getByRole('menuitem', { name: 'Return', exact: true }).click();
    await expect.poll(async () => (await database.rows('grade_return', holds))[0]?.is_draft).toBe(false);
  };
  const said = async () => {
    await openComment(page, database, 'Cleo', 1);
    await open(page, 'Best Piece');
    return box(page, 'Best Piece').getByText(/Note for the report: /);
  };
  const toGrader = async () => {
    await page.goto(`/gradebook?course=${database.course}`);
    await openGrader(page, 'Cleo Dale', 'Rubric Lab');
  };
  await openGrader(page, 'Cleo Dale', 'Rubric Lab');
  for (const criterion of ['Method', 'Question']) await level(page, criterion, 'Extending').click();
  await note(before);
  await giveBack();
  await expect(await said()).toContainText(before);

  await toGrader();
  await level(page, 'Method', 'Proficient').click();
  await expect.poll(async () => (await database.rows('grade_return', holds))[0]?.is_draft).toBe(true);
  await note(after);
  expect((await database.rows('grade_return', holds))[0].held_note).toBe(before);
  await expect(await said()).toContainText(before);

  await toGrader();
  await giveBack();
  await expect(await said()).toContainText(after);
});

// Two limits, both 300: the box's own (`maxLength`, features/grader/web/ReportNote.tsx) and the save's, which cuts what is
// longer and says nothing (REPORT_NOTE_MAX, shared/data-report-notes.ts). The box has to stop first.
test('the note for the report’s box stops at 300 characters, and all it holds is saved (G28)', async ({
  page,
  database,
}) => {
  const holds = { enrollment_id: await database.student('Ben'), assessment_id: await database.work('Delete Me Quiz') };
  const text = `Planned ${fresh()} `.padEnd(300, 'steps ').slice(0, 299) + 's';
  await openGrader(page, 'Ben Cedar', 'Delete Me Quiz');
  const line = grader(page).getByLabel('Note for the Report', { exact: true });
  if (!(await line.isVisible())) await grader(page).getByText('Note for the Report').first().click();
  await line.press('ControlOrMeta+A');
  await line.pressSequentially(`${text} and more`);
  await expect(line).toHaveValue(text);
  await line.press('Enter');
  await expect.poll(async () => (await database.rows('score', holds))[0].report_note).toBe(text);
});

for (const { line, first, stored } of [
  {
    line: 'Closing Sentence',
    first: 'Come by at lunch.',
    stored: async database => (await database.rows('report_config', { course_id: database.course }))[0],
  },
  {
    line: 'Late Work Line',
    first: 'Late work is fine.',
    stored: async database => (await database.rows('course', { id: database.course }))[0],
  },
])
  test(`the class’s ${line} opened and saved with nothing typed leaves the other device’s newer one (J14 A18)`, async ({
    page,
    database,
    otherDevice,
  }) => {
    const newer = `Newer words ${fresh()}.`;
    const read = async () => JSON.stringify(await stored(database));
    const editor = async on => {
      await openComment(on, database, 'Dev', 5);
      await open(on, 'For the Class');
      const fact = box(on, 'For the Class').locator('[data-fact]', { hasText: line });
      await fact.getByRole('button', { name: /^(Change|\+ .+ for the Class)$/ }).click();
      return fact;
    };
    const mine = await editor(page);
    await mine.getByRole('textbox').fill(first);
    await page.keyboard.press('Enter');
    await expect.poll(read).toContain(first);
    // Open here, with the words as they are, while the other device changes them.
    await button(mine, 'Change').click();
    await expect(mine.getByRole('textbox')).toHaveValue(first);
    const other = await otherDevice();
    await (await editor(other)).getByRole('textbox').fill(newer);
    await other.keyboard.press('Enter');
    await expect.poll(read).toContain(newer);
    await button(mine, 'Save for Class').click();
    await expect(mine.getByRole('textbox')).toHaveCount(0);
    await button(mine, 'Change').click();
    await page.keyboard.press('Enter');
    // A save of this page's that comes after: whatever the line sent has landed by then.
    await page.getByRole('slider', { name: 'Takes Part', exact: true }).press('3');
    const rating = { p_enrollment_id: await database.student('Dev'), p_term: 5 };
    await expect.poll(async () => (await ratingOf(database, rating))?.habits).toMatchObject({ part: 3 });
    expect(await read()).toContain(newer);
  });

/** Keeps a sentence of the teacher's own, from the Comment Bank's sheet. */
async function keepSentence(page, text) {
  await open(page, 'Next Step');
  await box(page, 'Next Step')
    .getByRole('button', { name: /^All \d+ Next Step Sentences/ })
    .click();
  const sheet = page.getByRole('dialog', { name: /^Comment Bank for / });
  await button(sheet, '+ Write Your Own').click();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await expect(sheet.getByRole('listitem').filter({ hasText: text })).toContainText('Yours');
  return sheet;
}
const bankOf = async database => (await database.call('list_comment_templates', {})).map(({ text }) => text);

test('an own sentence is on the teacher’s other device (L24)', async ({ page, database, otherDevice }) => {
  const mark = fresh().replace(/\d/g, 'a');
  const text = `The ${mark} map was drawn with care.`;
  await openComment(page, database, 'Ada', 2);
  await keepSentence(page, text);
  await expect.poll(() => bankOf(database)).toContain(text);
  const other = await otherDevice();
  await openComment(other, database, 'Ben', 2);
  await open(other, 'Next Step');
  await box(other, 'Next Step')
    .getByRole('button', { name: /^All \d+ Next Step Sentences/ })
    .click();
  await expect(other.getByRole('dialog').getByRole('listitem').filter({ hasText: text })).toContainText('Yours');
});

test('an own sentence taken out before it was saved is taken off the account once it lands (L62)', async ({
  page,
  database,
  saves,
}) => {
  const text = `The ${fresh().replace(/\d/g, 'a')} graph was drawn with care.`;
  await openComment(page, database, 'Ada', 2);
  const held = [];
  saves.onSave = async ({ name, land }) => {
    if (name === 'save_comment_template') await new Promise(resolve => held.push(resolve));
    await (
      await land()
    )();
  };
  const sheet = await keepSentence(page, text);
  await expect.poll(() => held.length).toBe(1);
  await sheet
    .getByRole('listitem')
    .filter({ hasText: text })
    .getByRole('button', { name: 'Delete this sentence from your bank' })
    .click();
  await expect(page.getByText('Removed from your bank.')).toHaveCount(0, { timeout: 20_000 });
  const wasDeleted = () => saves.sent.some(({ name }) => name === 'delete_comment_template');
  expect(wasDeleted()).toBe(false);
  held[0]();
  await expect.poll(wasDeleted).toBe(true);
  await expect.poll(() => bankOf(database)).not.toContain(text);
  await page.reload();
  await expect(student(page)).toContainText('Ada');
  expect(await bankOf(database)).not.toContain(text);
});

test('an answer in Suggested for Your Bank, and Done, hold on the other device (L29)', async ({
  page,
  database,
  otherDevice,
}) => {
  const report = 4;
  const said = [
    'Ada explains clearly why each source can be trusted.',
    'Ada reads each question twice before answering.',
  ];
  const save = async (first, narrative, sentences, approved) =>
    database.call('save_term_rating', {
      p_enrollment_id: await database.student(first),
      p_term: report,
      p_payload: {
        narrative_html: narrative,
        approved,
        draft_meta: {
          v: 1,
          sentences: sentences.map((text, i) => ({ id: `text:${i}`, part: null, step: 'overall', text, edited: true })),
          teacher_text: sentences.length ? sentences : [narrative],
        },
      },
    });
  await save('Ada', said.join(' '), said, true);
  for (const first of ['Ben', 'Cleo']) await save(first, 'Hi.', [], true);
  await save('Dev', 'Hi.', [], false);
  const review = () =>
    database.call('list_bank_review', { p_course_id: database.course, p_term_key: `term-${report}` });

  await openComment(page, database, 'Dev', report);
  await button(page, 'Approve and Next ›').click();
  const sheet = on => on.getByRole('dialog', { name: 'Suggested for Your Bank' });
  const cards = on => sheet(on).getByRole('article');
  await expect(cards(page)).toHaveCount(2);
  await cards(page).nth(0).getByRole('button', { name: 'Skip' }).click();
  await expect(cards(page)).toHaveCount(1);
  await sheet(page).getByRole('button', { name: 'Later' }).click();
  await expect.poll(async () => JSON.stringify(await review())).toMatch(/skipped.*later|later.*skipped/);

  const other = await otherDevice();
  await openComment(other, database, 'Ada', report);
  await expect(cards(other)).toHaveCount(1);
  await expect(cards(other)).toContainText(said[1]);
  await sheet(other).getByRole('button', { name: 'Done' }).click();
  await expect.poll(async () => JSON.stringify(await review())).toMatch(/"done":true/);

  await page.reload();
  await openComment(page, database, 'Ada', report);
  await expect(words(page)).toContainText(said[0]);
  await expect(sheet(page)).toHaveCount(0);
});
