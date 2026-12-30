import { expect, it } from 'vitest';
import type { StudentRow } from '../../../data-api/classStudents.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import type { Answers } from '../model/importMatch.ts';
import { countPlan, planImport, wantedOf } from '../model/importPlan.ts';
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

const NAMES = 'Student Number,First Name,Last Name,Preferred Name';
const planOf = (saved: StudentRow, ...lines: readonly string[]) =>
  planImport(
    readColumns(rowsIn(`${NAMES}\n${lines.join('\n')}\n`)),
    new Map(),
    { roster: [saved], withdrawn: [] },
    new Map(),
    new Map(),
  );

it('adds a student whose only name is their last name once, though a preferred name came since', () => {
  const again = planOf(row('Okonkwo', '', ''), ',,Okonkwo,Tobi');
  expect([again.added, again.missing]).toEqual([[], []]);
});

it('never takes a row with only a last name for a classmate with a first name, who may be someone else', () => {
  const tobi = { ...row('Tobi', 'Adeyemi', ''), preferred: 'Tobi' };
  for (const saved of [tobi, { ...tobi, number: '12' }]) {
    const other = planOf(saved, `${saved.number ? '' : '40'},,Adeyemi,`);
    expect(wantedOf(other)).toMatchObject({
      added: [{ firstName: '', lastName: 'Adeyemi', number: saved.number ? '' : '40' }],
      changed: [],
    });
    expect(other.missing.map(each => [each.row.firstName, each.isOn])).toEqual([['Tobi', false]]);
  }
  // Each with a number of their own: asked about, as the same name with a different number is.
  const asked = planOf({ ...tobi, number: '12' }, '40,,Adeyemi,');
  expect(asked.asked.map(({ student }) => student.number)).toEqual(['40']);
  expect(wantedOf(asked)).toEqual(NOBODY);
  // Their own number says who they are.
  expect(planOf({ ...tobi, number: '12' }, '12,,Adeyemi,')).toMatchObject({ added: [], asked: [], missing: [] });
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
