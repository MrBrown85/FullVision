import { expect, it } from 'vitest';
import type { StudentRow } from '../../../data-api/classStudents.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import type { Answers } from '../model/importMatch.ts';
import { countPlan, planImport, wantedOf } from '../model/importPlan.ts';
import { footAgain } from '../model/importWords.ts';
import { rowsIn } from '../model/listCells.ts';
import { readColumns } from '../model/listColumns.ts';

const row = (firstName: string, lastName: string, number: string): StudentRow => ({
  id: toStudentId(firstName),
  key: firstName,
  fullName: `${firstName} ${lastName}`,
  lastName,
  firstName,
  preferred: '',
  pronouns: '',
  number,
  born: '',
  designations: [],
  ell: false,
});
const roster = [row('Kit', 'Marsh', '12'), row('Amara', 'Osei', '')];
const withdrawn = [{ id: toStudentId('Rowan'), name: 'Rowan Fairweather', number: '11', when: '2026-10-14T20:00:00Z' }];
const plan = (file: string, answers: Answers = new Map(), ticks = new Map<string, boolean>()) =>
  planImport(readColumns(rowsIn(file)), new Map(), { roster, withdrawn }, ticks, answers);
const NOBODY = { added: [], changed: [], returned: [], withdrawn: [] };

it.each([
  ['by number, under another name', '11,Ro,Fairweather'],
  ['by name', ',Rowan,Fairweather'],
])('never adds a withdrawn student as a new one: found %s (decision 1)', (_, line) => {
  const file = `Student Number,First Name,Last Name\n${line}\n`;
  expect(plan(file).returning.map(({ student, isOn }) => [student.name, isOn])).toEqual([['Rowan Fairweather', false]]);
  expect(wantedOf(plan(file))).toEqual(NOBODY);
  const ticked = plan(file, new Map(), new Map([['returning-Rowan', true]]));
  expect(wantedOf(ticked)).toEqual({ ...NOBODY, returned: ['Rowan'] });
  expect(countPlan(ticked)).toMatchObject({ added: 0, returned: 1 });
});

it('asks about the same name with a different number, and does nothing until it is told (decision 3)', () => {
  const file = 'Student Number,Name\n99,Kit Marsh\n';
  const unanswered = plan(file);
  expect(unanswered.asked.map(({ known, student }) => [known.number, student.number])).toEqual([['12', '99']]);
  expect(wantedOf(unanswered)).toEqual(NOBODY);
  // Nor are they offered to withdraw: they may be in the file.
  expect(unanswered.missing.map(({ row: { firstName } }) => firstName)).toEqual(['Amara']);
  expect(wantedOf(plan(file, new Map([[2, 'same']])))).toEqual({
    ...NOBODY,
    changed: [{ id: 'Kit', details: { number: '99' }, codes: [] }],
  });
  const asNew = wantedOf(plan(file, new Map([[2, 'new']])));
  expect(asNew).toMatchObject({ added: [{ firstName: 'Kit', number: '99' }], changed: [] });
});

it('asks the same of a withdrawn student: Same Student offers Re-enrol, New Student adds', () => {
  const file = 'Student Number,Name\n77,Rowan Fairweather\n';
  expect(plan(file)).toMatchObject({ returning: [], added: [] });
  expect(plan(file, new Map([[2, 'same']]))).toMatchObject({ returning: [{ student: { id: 'Rowan' } }], added: [] });
  expect(plan(file, new Map([[2, 'new']]))).toMatchObject({ returning: [], added: [{ student: { number: '77' } }] });
});

it('asks nothing when a number is missing on either side, or when both numbers are known', () => {
  const file = 'Student Number,Name\n,Kit Marsh\n13,Amara Osei\n';
  expect(plan(file).asked).toEqual([]);
  expect(wantedOf(plan(file)).changed).toEqual([{ id: 'Amara', details: { number: '13' }, codes: [] }]);
  // Two students with one name, each by their own number, in either order.
  for (const lines of ['12,Kit Marsh\n99,Kit Marsh', '99,Kit Marsh\n12,Kit Marsh']) {
    const both = plan(`Student Number,Name\n${lines}\n`);
    expect(both.asked).toEqual([]);
    expect(wantedOf(both)).toMatchObject({ added: [{ number: '99' }], changed: [] });
  }
});

it('knows a student with only a last name again, by the name they were saved under', () => {
  const file = 'First Name,Last Name,Preferred Name\n,Okonkwo,\n,Adeyemi,Tobi\n';
  const saved = [row('Okonkwo', '', ''), { ...row('Tobi', 'Adeyemi', ''), preferred: 'Tobi' }];
  const again = planImport(
    readColumns(rowsIn(file)),
    new Map(),
    { roster: saved, withdrawn: [] },
    new Map(),
    new Map(),
  );
  expect(wantedOf(again)).toEqual(NOBODY);
  expect(again.missing).toEqual([]);
});

const planOf = (saved: readonly StudentRow[], lines: readonly string[], answers: Answers = new Map()) =>
  planImport(
    readColumns(rowsIn(`Student Number,First Name,Last Name,Preferred Name,Date of Birth\n${lines.join('\n')}\n`)),
    new Map(),
    { roster: saved, withdrawn: [] },
    new Map(),
    answers,
  );

it.each([
  ['came', row('Okonkwo', '', ''), ',,Okonkwo,Tobi'],
  ['went', { ...row('Tobi', 'Okonkwo', ''), preferred: 'Tobi' }, ',,Okonkwo,'],
])('adds a student with only a last name once, though a preferred name %s since', (_, saved, line) => {
  const again = planOf([saved], [line]);
  expect([again.added, again.missing]).toEqual([[], []]);
});

it('never takes a row with only a last name for a classmate with a first name: it asks', () => {
  const tobi = { ...row('Tobi', 'Adeyemi', ''), preferred: 'Tobi' };
  const answered = (saved: StudentRow, line: string, answer?: 'same' | 'new') =>
    planOf([saved], [line], new Map(answer ? [[2, answer]] : []));
  for (const [saved, line, number] of [
    [tobi, ',,Adeyemi,', ''],
    [tobi, '40,,Adeyemi,', '40'],
    [{ ...tobi, number: '12' }, ',,Adeyemi,', ''],
    [{ ...tobi, number: '12' }, '40,,Adeyemi,', '40'],
  ] as const) {
    // Until it is answered nobody is added, and nothing of the row is on Tobi.
    const now = answered(saved, line);
    expect([wantedOf(now), now.missing, footAgain(now).mayGo]).toEqual([NOBODY, [], false]);
    expect(footAgain(now).more).toContain('Row 2 is left out until you choose.');
    const changed = number ? [{ id: 'Tobi', details: { number }, codes: [] }] : [];
    expect(wantedOf(answered(saved, line, 'same'))).toEqual({ ...NOBODY, changed });
    const asNew = answered(saved, line, 'new');
    expect(wantedOf(asNew)).toMatchObject({ added: [{ firstName: '', lastName: 'Adeyemi', number }], changed: [] });
    expect(asNew.missing.map(each => [each.row.firstName, each.isOn])).toEqual([['Tobi', false]]);
  }
});

it.each([
  ['goes by another name', ',,Adeyemi,Tunde,'],
  ['has another birthday', ',,Adeyemi,,2012-03-04'],
])('adds one with only a last name who %s than a classmate with it, and asks nothing', (_, line) => {
  const tobi = { ...row('Tobi', 'Adeyemi', ''), preferred: 'Tobi', born: '2012-09-30' };
  const now = planOf([tobi], [line]);
  expect([now.asked, wantedOf(now).added.length, wantedOf(now).changed]).toEqual([[], 1, []]);
});

it('knows them by their own number, whatever else the row leaves out', () => {
  const tobi = { ...row('Tobi', 'Adeyemi', '12'), preferred: 'Tobi' };
  expect(planOf([tobi], ['12,,Adeyemi,'])).toMatchObject({ added: [], asked: [], missing: [] });
});

it('still adds one with only a last name beside a classmate who has it too and is in the list', () => {
  const grace = { ...row('Grace', 'Okonkwo', ''), preferred: 'Grace' };
  const file = 'First Name,Last Name,Preferred Name\n,Okonkwo,\nGrace,Okonkwo,Grace\n';
  const both = planImport(
    readColumns(rowsIn(file)),
    new Map(),
    { roster: [grace], withdrawn: [] },
    new Map(),
    new Map(),
  );
  expect(wantedOf(both).added.map(({ firstName, lastName }) => [firstName, lastName])).toEqual([['', 'Okonkwo']]);
});
