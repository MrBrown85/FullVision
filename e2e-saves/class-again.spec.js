// A class made from another: Duplicate Class, and Restore Class from Backup. Each is read from the database and from the
// teacher's other device, and the first class is as it was, to the letter. The rules are docs/plans/
// class-settings-parity.md's, named by their lines.
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ask, quoted } from './local-database.js';
import { askAs, teacherId } from './new/database.js';
import { daysAgo } from './new/device.js';
import { leavesNothing, ownClass } from './own-class.js';
import { expect, test } from './saves.js';

leavesNothing(test);

const SETTINGS = {
  ...{
    block: 'C',
    description: 'Room 204',
    lateWork: 'Hand it in by Friday.',
    method: 'mostRecent',
    returns: 'on_return',
  },
  studentPage: true,
};
const SASKIA = { firstName: 'Saskia', lastName: 'Kemp', schoolNumber: '9100001' };
const THADDEUS = { firstName: 'Thaddeus', lastName: 'Lund', schoolNumber: '9100002' };

/** A class with settings, a category, two students and marked work. */
async function markedClass(name) {
  const made = await ownClass(name, [SASKIA, THADDEUS], SETTINGS);
  const { id, students, competencies, device } = made;
  const { things, work, marks, send } = device;
  const category = randomUUID();
  things.make(id, [{ thing: 'category', id: category, fields: { name: 'Labs', weight: 100, position: 0 } }]);
  const about = { category, assigned: daysAgo(3) };
  const quiz = work.make(id, { ...about, title: 'Map Quiz', scoring: 'points', outOf: 20 }).id;
  const lab = work.make(id, { ...about, title: 'Pond Lab', scoring: 'levels', competencies }).id;
  const [saskia, thaddeus] = students;
  marks.give(id, [
    { student: saskia, work: quiz, part: 'score', put: { points: 12, outOf: null } },
    { student: saskia, work: quiz, part: 'comment', put: 'Read the legend first.' },
    { student: saskia, work: lab, part: 'level', competency: competencies[0], put: { level: 3, sign: 1 } },
    { student: thaddeus, work: quiz, part: 'score', put: { points: 18, outOf: null } },
    { student: thaddeus, work: lab, part: 'status', put: 'missing' },
  ]);
  await send();
  return made;
}

/** Everything the server gives a device that has nothing of the class yet. It promises no order of rows, so they are sorted. */
async function whole(id) {
  const said = `public.exchange('${randomUUID()}', '${id}', null, '[]')`;
  const { things, marks, returns } = JSON.parse(await askAs(await teacherId(), `select ${said}`));
  const sorted = rows => rows?.toSorted((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
  return { things: sorted(things), marks: sorted(marks), returns: sorted(returns) };
}

const list = async statement => JSON.parse(await ask(`select coalesce(jsonb_agg(x), '[]') from (${statement}) x`));
/** What a class has, by name. */
async function held(id) {
  const of = `class_id = ${quoted(id)} and t.gone_at is null`;
  const [settings] =
    await list(`select name, block, grade_level, description, late_work, method, returns, grading_style,
    student_page, is_archived from fv.class where id = ${quoted(id)}`);
  return {
    settings,
    categories: await list(`select name, weight from fv.category t where ${of} order by position`),
    competencies: await list(`select name, code, words from fv.competency t where ${of} order by position`),
    work: await list(`select title, scoring, max_points, assigned from fv.assessment t where t.${of} order by title`),
    students: await list(`select p.first_name, p.last_name, p.school_number from fv.student t
      join fv.person p on p.id = t.person_id where t.${of} order by p.first_name`),
    marks:
      await list(`select p.first_name as who, a.title as work, m.part, c.name as competency, m.points, m.level, m.sign,
      m.status, m.words from fv.mark_part m join fv.student s on s.id = m.student_id join fv.person p on p.id = s.person_id
      join fv.assessment a on a.id = m.assessment_id left join fv.competency c on c.id = m.competency_id
      where m.class_id = ${quoted(id)} order by 1, 2, 3, 4`),
  };
}

const actions = async (page, item) => {
  await page.getByRole('button', { name: 'Class Actions' }).click();
  await page.getByRole('menuitem', { name: item }).click();
};
const idOf = (name, block, not) =>
  ask(`select coalesce(max(id::text), '') from fv.class where name = ${quoted(name)} and block = ${quoted(block)}
    and id <> ${quoted(not)}`);

/** The rows of the Gradebook, as a device shows them. */
async function gradebook(page, id) {
  await page.goto(`/gradebook?course=${id}`);
  await expect(page.getByRole('combobox', { name: 'Select course' })).toHaveValue(id);
  await expect(page.getByRole('row', { name: /Saskia Kemp/ })).toBeVisible();
  const rows = page.getByRole('row').filter({ hasText: /Kemp|Lund/ });
  return (await rows.allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim());
}

test('Duplicate Class makes a class with the first one’s settings, categories and competencies and nobody in it, and leaves the first alone (P11 P12)', async ({
  page,
  otherDevice,
}) => {
  const name = `Copied ${Date.now().toString(36)}`;
  const { id } = await markedClass(name);
  const [before, first] = [await whole(id), await held(id)];
  await page.goto(`/class-settings?course=${id}`);
  await actions(page, 'Duplicate Class');
  const box = page.getByRole('dialog', { name: `Duplicate Block C · ${name}` });
  await box.getByRole('button', { name: 'D', exact: true }).click();
  await box.getByRole('button', { name: 'Duplicate' }).click();
  await expect.poll(() => idOf(name, 'D', id)).not.toBe('');
  const copy = await idOf(name, 'D', id);
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeAttached();
  expect(await held(copy)).toEqual({
    settings: { ...first.settings, block: 'D', student_page: false },
    categories: [{ name: 'Labs', weight: 100 }],
    competencies: first.competencies,
    ...{ work: [], students: [], marks: [] },
  });
  expect(first.competencies.map(each => each.name)).toEqual(['Measure With Care', 'Draw a Graph']);
  expect(await whole(id)).toEqual(before);

  const other = await otherDevice();
  await other.goto(`/class-settings?course=${copy}`);
  await expect(other.getByText(/^Block D · Grade 8 · 0 Students/)).toBeVisible();
  await expect(other.getByLabel('Description')).toHaveValue('Room 204');
});

test('Restore Class from Backup makes a class with the same students, marks and grades, and leaves the first alone', async ({
  page,
  otherDevice,
}) => {
  const name = `Backed Up ${Date.now().toString(36)}`;
  const { id } = await markedClass(name);
  await page.goto(`/class-settings?course=${id}`);
  const saving = page.waitForEvent('download');
  await actions(page, 'Download Class Backup');
  const file = await (await saving).path();
  const [before, first] = [await whole(id), await held(id)];
  await page.getByRole('button', { name: 'Restore from Backup' }).click();
  const box = page.getByRole('dialog', { name: 'Restore Class from Backup' });
  await box.getByLabel('Backup File').setInputFiles(file);
  await expect(box.getByRole('status')).toContainText('2 Students · 2 Assessments · Saved');
  await box.getByLabel('Class Name').fill(`${name} Again`);
  await page.keyboard.press('Enter');
  await expect.poll(() => idOf(`${name} Again`, 'C', id)).not.toBe('');
  const restored = await idOf(`${name} Again`, 'C', id);
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeAttached();
  const again = await held(restored);
  expect(again).toEqual({ ...first, settings: { ...first.settings, name: `${name} Again`, student_page: false } });
  const mark = { competency: null, points: null, level: null, sign: null, status: null, words: null };
  expect(again.marks).toEqual([
    { ...mark, who: 'Saskia', work: 'Map Quiz', part: 'comment', words: 'Read the legend first.' },
    { ...mark, who: 'Saskia', work: 'Map Quiz', part: 'score', points: 12 },
    { ...mark, who: 'Saskia', work: 'Pond Lab', part: 'level', competency: 'Measure With Care', level: 3, sign: 1 },
    { ...mark, who: 'Thaddeus', work: 'Map Quiz', part: 'score', points: 18 },
    { ...mark, who: 'Thaddeus', work: 'Pond Lab', part: 'status', status: 'missing' },
  ]);
  expect(await whole(id)).toEqual(before);

  // The grades, worked out afresh on the other device from each class.
  const other = await otherDevice();
  const grades = await gradebook(other, id);
  expect(grades.join()).toMatch(/Saskia Kemp.*12.*Thaddeus Lund.*18/);
  expect(await gradebook(other, restored)).toEqual(grades);
});

test('restored with no internet, the class has its students’ names at once, in a backup of it too, and theirs are never written over', async ({
  page,
}) => {
  const name = `Offline Again ${Date.now().toString(36)}`;
  const { id, students, device } = await markedClass(name);
  await page.goto(`/class-settings?course=${id}`);
  const backup = async () => {
    const saving = page.waitForEvent('download');
    await actions(page, 'Download Class Backup');
    return (await saving).path();
  };
  const file = await backup();
  await page.getByRole('button', { name: 'Restore from Backup' }).click();
  const box = page.getByRole('dialog', { name: 'Restore Class from Backup' });
  await box.getByLabel('Backup File').setInputFiles(file);
  await expect(box.getByRole('status')).toContainText('2 Students · 2 Assessments · Saved');
  await box.getByLabel('Class Name').fill(`${name} Again`);
  await page.context().setOffline(true);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: `${name} Again` })).toBeVisible();

  // A backup of it, saved meanwhile, is all there will be of them if both classes are ever deleted.
  const { things } = JSON.parse(await readFile(await backup(), 'utf8'));
  const people = new Map(things.filter(({ thing }) => thing === 'person').map(each => [each.id, each.fields]));
  const named = things.filter(({ thing }) => thing === 'student').map(({ fields }) => people.get(fields.person));
  expect(named).toEqual([expect.objectContaining(SASKIA), expect.objectContaining(THADDEUS)]);

  // Put right on another device before this one is back: the older name here doesn't take its place.
  device.students.set(id, students[0], { lastName: 'Kempe' });
  await device.send();
  await page.context().setOffline(false);
  await expect.poll(() => idOf(`${name} Again`, 'C', id), { timeout: 45_000 }).not.toBe('');
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeAttached();
  const again = await idOf(`${name} Again`, 'C', id);
  const both = [await held(id), await held(again)];
  const theirs = [
    { first_name: 'Saskia', last_name: 'Kempe', school_number: SASKIA.schoolNumber },
    { first_name: 'Thaddeus', last_name: 'Lund', school_number: THADDEUS.schoolNumber },
  ];
  expect(both.map(each => each.students)).toEqual([theirs, theirs]);
  await page.goto(`/gradebook?course=${again}`);
  await expect(page.getByRole('row', { name: /Saskia Kempe/ })).toBeVisible();
});
