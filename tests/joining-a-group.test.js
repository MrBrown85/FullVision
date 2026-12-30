/**
 * Whose grade is a group's is settled as the teacher saves the groups: one who comes in with a grade of their own is graded
 * separately from then on, and a mark on one who came in with nothing is the whole group's
 * (docs/decisions/2026-12-29-a-mark-on-one-who-joined-a-group.md).
 */
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const [ID, LAB] = ['joining', 'lab'];
const NAMES = ['ana', 'ben', 'cal', 'dee'];
const api = {};
let parts;
beforeAll(async () => {
  useDoor();
  for (const name of ['assessmentEdit', 'blanks', 'changeGroups', 'fills', 'groupRows', 'marks', 'typed', 'undo'])
    api[name] = await import(`../data-api/${name}.ts`);
  api.backup = await import('../layer/backup.ts');
  api.changes = await import('../door/changes.ts');
});

const cell = studentId => ({ classId: ID, studentId, assessmentId: LAB });
const PAIR = { way: 'group', groups: [['ana', 'ben']] };
const open = async fields => {
  parts = await openOnDoor({
    id: ID,
    fields: { name: 'Science 8', grade: '8', gradingStyle: 'both', studentPage: true, returns: 'on_return' },
    things: [
      ['competency', 'plan', { name: 'Planning', code: 'PC1', heading: 'Planning' }],
      ['competency', 'ask', { name: 'Asking', code: 'QP1', heading: 'Asking' }],
      ...NAMES.flatMap(name => studentNamed(name, name, 'Birch')),
      [
        'assessment',
        LAB,
        { title: 'Lab', scoring: 'levels', assigned: '2026-10-05', competencies: ['plan', 'ask'], ...fields },
      ],
    ],
  });
};
beforeEach(() => open(PAIR));

/** The teacher's groups, saved. None: the work is Individual. */
function group(...groups) {
  const change = parts.work.set(ID, LAB, groups.length ? { way: 'group', groups } : { way: 'alone', groups: [] });
  api.changes.noteChoice();
  return change;
}
const level = (who, number, row = 'plan') => api.typed.typeRowLevel(cell(who), row, number);
const status = (who, put) => api.typed.typeStatus(cell(who), put);
const partsOf = who => parts.changes.read(ID, `${who}/${LAB}`).parts;
/** Each one's level, with S for one graded separately. */
const all = (row = 'plan') =>
  NAMES.map(who => `${partsOf(who)[`level/${row}`]?.put.level ?? '-'}${partsOf(who)['separate/'] ? 'S' : ''}`).join(
    ' ',
  );
const comments = () => NAMES.map(who => api.marks.readMark(cell(who)).comment);
/** The pair has a 3, and Cal comes in with a 1 he was given alone. */
function calComesWithHis() {
  level('ana', 3);
  level('cal', 1);
  group(['ana', 'ben', 'cal']);
}

it('a mark on one who came in with nothing is the group’s: he has the rest of its grade, nobody is set apart, and Undo takes it off all', () => {
  level('ana', 3);
  level('ana', 3, 'ask');
  api.typed.typeInBox(cell('ana'), 'Good group');
  api.typed.typeComment(cell('cal'), 'See me, Cal');
  group(['ana', 'ben', 'cal']);
  const before = [all(), all('ask'), comments()];
  expect(before).toEqual(['3 3 - -', '3 3 - -', ['Good group', 'Good group', 'See me, Cal', '']]);
  // Emptying what is empty takes nothing off anyone.
  level('cal', null);
  api.typed.clearScore(cell('cal'));
  expect([all(), all('ask'), comments()]).toEqual(before);
  // Nor is a line for him alone a mark on the group.
  api.typed.typeOwnLine(cell('cal'), 'See me, Cal!');
  expect(all()).toBe('3 3 - -');
  api.undo.undoLast(ID);
  level('cal', 4);
  const after = ['4 4 4 -', '3 3 3 -', ['Good group', 'Good group', 'Good group\n\nSee me, Cal', '']];
  expect([all(), all('ask'), comments()]).toEqual(after);
  api.undo.undoLast(ID);
  expect([all(), all('ask'), comments()]).toEqual(before);
  api.undo.redoLast(ID);
  expect([all(), all('ask'), comments()]).toEqual(after);
});

it('it is so with Change Groups, a swapped partner, and one who joins those graded alike while the work was Individual', async () => {
  level('ana', 3);
  await api.changeGroups.saveTeams(ID, LAB, [['ana', 'ben', 'cal']]);
  level('cal', 4);
  expect(all()).toBe('4 4 4 -');
  await open(PAIR);
  level('ana', 3);
  group(['ana', 'dee']);
  level('dee', 4);
  expect(all()).toBe('4 3 - 4');
  await open(PAIR);
  level('ana', 3);
  group();
  group(['ana', 'ben', 'cal']);
  level('cal', 4);
  expect(all()).toBe('4 4 4 -');
});

it('one member is separate on a row, off the roster or Missing: a mark on the newcomer still reaches those with the group', async () => {
  for (const order of [
    ['ana', 'ben', 'cal'],
    ['ben', 'ana', 'cal'],
  ]) {
    await open(PAIR);
    level('ana', 3);
    level('ana', 3, 'ask');
    api.groupRows.gradeRowSeparately(cell('ana'), 'plan');
    level('ana', 1);
    group(order);
    level('cal', 4, 'ask');
    expect([all(), all('ask')]).toEqual(['1 3 3 -', '4 4 4 -']);
  }
  await open(PAIR);
  level('ana', 3);
  parts.things.set(ID, 'student', 'ben', { here: false });
  group(['cal', 'ana', 'ben']);
  level('cal', 4);
  expect(all()).toBe('4 3 4 -');
  await open(PAIR);
  level('ana', 3);
  group(['cal', 'ana', 'ben']);
  status('ana', 'missing');
  level('cal', 4);
  expect(all()).toBe('- 4 4 -');
  status('ana', null);
  expect(all()).toBe('4 4 4 -');
});

it('one who comes in with a grade of his own is graded separately then and there: marks on him are his, and the others keep theirs', () => {
  calComesWithHis();
  expect(all()).toBe('3 3 1S -');
  level('cal', 1);
  expect(all()).toBe('3 3 1S -');
  level('cal', 2);
  status('cal', 'late');
  level('ana', 4);
  expect(all()).toBe('4 4 2S -');
  api.typed.clearScore(cell('cal'));
  expect(all()).toBe('4 4 -S -');
  api.groupRows.backToGroup(cell('cal'));
  expect(all()).toBe('4 4 4 -');
});

it('beside him, Missing or Graded Separately and back gives the group’s grade, never his', async () => {
  calComesWithHis();
  status('ana', 'missing');
  status('ana', null);
  expect(all()).toBe('3 3 1S -');
  status('ana', 'missing');
  level('ben', 4);
  status('ana', null);
  expect(all()).toBe('4 4 1S -');
  api.groupRows.gradeSeparately(cell('ben'));
  api.groupRows.backToGroup(cell('ben'));
  expect(all()).toBe('4 4 1S -');
  for (const who of ['ben', 'ana']) status(who, 'missing');
  status('ben', null);
  status('ana', null);
  expect(all()).toBe('4 4 1S -');
});

it('nobody together before: grades that differ make each their own, and the same grade is still the group’s', async () => {
  group();
  level('ana', 3);
  level('ben', 1);
  group(['ana', 'ben']);
  expect(all()).toBe('3S 1S - -');
  level('ben', 2);
  expect(all()).toBe('3S 2S - -');
  await open(PAIR);
  level('ana', 3);
  group();
  group(['ana', 'ben']);
  level('ben', 4);
  expect(all()).toBe('4 4 - -');
  // Two graded pairs made one: no grade changes.
  await open({
    way: 'group',
    groups: [
      ['ana', 'ben'],
      ['cal', 'dee'],
    ],
  });
  level('ana', 3);
  level('cal', 2);
  group(NAMES);
  expect(all()).toBe('3 3 2S 2S');
});

it('Set Everyone To, Set Unmarked To and Mark Blank Cells change nobody’s grade beside a newcomer', async () => {
  level('ana', 3);
  group(['ana', 'ben', 'cal']);
  api.fills.setEveryone(ID, LAB, { level: 2, plusMinus: 0 });
  expect([all(), all('ask')]).toEqual(['3 3 3 2', '2 2 2 2']);
  await open(PAIR);
  level('ana', 3);
  level('ana', 3, 'ask');
  group(['ana', 'ben', 'cal']);
  api.fills.setEveryone(ID, LAB, { level: 2, plusMinus: 0 });
  expect([all(), all('ask')]).toEqual(['3 3 - 2', '3 3 - 2']);
  api.blanks.markBlankCells(ID, LAB, NAMES, 'missing');
  expect([all(), api.marks.readMark(cell('cal')).status]).toEqual(['3 3 - 2', 'missing']);
  await open({ ...PAIR, scoring: 'points', outOf: 10, competencies: [] });
  api.typed.typePoints(cell('ana'), 7);
  group(['ana', 'ben', 'cal']);
  api.fills.fillUnmarked(ID, LAB);
  expect(NAMES.map(who => api.marks.readMark(cell(who)).points)).toEqual([7, 7, null, 10]);
});

it('taking back the save of the groups gives back who was linked; saved again without him, nothing of it is left', () => {
  level('ana', 3);
  level('cal', 1);
  const change = group(['ana', 'ben', 'cal', 'dee']);
  expect([all(), partsOf('dee')['wrote/']?.put]).toEqual(['3 3 1S -', { joined: true }]);
  parts.changes.undo(change);
  api.changes.noteChoice();
  expect([all(), partsOf('dee')['wrote/']]).toEqual(['3 3 1 -', undefined]);
  group(['ana', 'ben', 'dee']);
  group();
  expect(partsOf('dee')['wrote/']).toBe(undefined);
});

it('a class backup keeps who joined', () => {
  level('ana', 3);
  group(['ana', 'ben', 'cal']);
  const { marks } = JSON.parse(JSON.stringify(api.backup.classFile(parts.changes, ID)));
  expect(marks.find(({ student }) => student === 'cal').parts).toEqual([{ part: 'wrote', put: { joined: true } }]);
});
