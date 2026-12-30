/**
 * A mark typed on one who joined a graded group is theirs alone, and they are the one graded separately, not the others
 * (Colin, Dec 29, 2026: "Only Cal"; docs/decisions/2026-12-29-a-mark-on-one-who-joined-a-group.md).
 */
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const [ID, LAB] = ['newcomer', 'lab'];
const NAMES = ['ana', 'ben', 'cal', 'dee'];
const api = {};
let parts;
beforeAll(async () => {
  useDoor();
  for (const name of ['groupRows', 'marks', 'typed', 'undo']) api[name] = await import(`../data-api/${name}.ts`);
  api.changes = await import('../door/changes.ts');
});

const cell = studentId => ({ classId: ID, studentId, assessmentId: LAB });
/** The teacher's groups, saved. None: the work is Individual. */
function group(...groups) {
  parts.work.set(ID, LAB, groups.length ? { way: 'group', groups } : { way: 'alone', groups: [] });
  api.changes.noteChoice();
}
beforeEach(async () => {
  parts = await openOnDoor({
    id: ID,
    fields: { name: 'Science 8', grade: '8', gradingStyle: 'both', studentPage: true, returns: 'on_return' },
    things: [
      ['competency', 'plan', { name: 'Planning', code: 'PC1', heading: 'Planning' }],
      ['competency', 'ask', { name: 'Asking', code: 'QP1', heading: 'Asking' }],
      ...NAMES.flatMap(name => studentNamed(name, name, 'Birch')),
      ['assessment', LAB, { title: 'Lab', scoring: 'levels', assigned: '2026-10-05', competencies: ['plan', 'ask'] }],
    ],
  });
});
const level = (who, number, row = 'plan') => api.typed.typeRowLevel(cell(who), row, number);
/** Each one's level on Planning and Asking, with S for one graded separately. */
const all = () =>
  NAMES.map(who => {
    const held = parts.changes.read(ID, `${who}/${LAB}`).parts;
    const on = row => held[`level/${row}`]?.put.level ?? '-';
    return `${on('plan')}${on('ask')}${held['separate/'] ? 'S' : ''}`;
  }).join(' ');
const comments = () => NAMES.map(who => api.marks.readMark(cell(who)).comment);
/** Ana and Ben have a 3 on both, or on Planning only, and "Good group"; Cal comes in with his own, or with nothing. */
function calJoins(own, asking = 3) {
  group(['ana', 'ben']);
  level('ana', 3);
  if (asking) level('ana', asking, 'ask');
  api.typed.typeInBox(cell('ana'), 'Good group');
  if (own) level('cal', own);
  group(['ana', 'ben', 'cal']);
}

it('with nothing, or with a grade of his own, he is the one set apart; Undo, Redo and Back to Group Grade', () => {
  for (const [own, was] of [
    [null, '--'],
    [1, '1-'],
  ]) {
    group();
    for (const who of NAMES) api.typed.clearScore(cell(who));
    calJoins(own);
    expect(all()).toBe(`33 33 ${was} --`);
    level('cal', 4);
    expect([all(), comments().slice(0, 2)]).toEqual(['33 33 4-S --', ['Good group', 'Good group']]);
    api.undo.undoLast(ID);
    expect(all()).toBe(`33 33 ${was} --`);
    api.undo.redoLast(ID);
    expect(all()).toBe('33 33 4-S --');
    // The others are a group still, and he can come back to it.
    level('ben', 2);
    expect(all()).toBe('23 23 4-S --');
    api.groupRows.backToGroup(cell('cal'));
    expect(all()).toBe('23 23 23 --');
  }
});

it('so it is with a comment, and beside one who is separate on a row', () => {
  calJoins(null);
  api.typed.typeComment(cell('cal'), 'Welcome, Cal');
  expect([all(), comments()]).toEqual(['33 33 --S --', ['Good group', 'Good group', 'Welcome, Cal', '']]);
  api.undo.undoLast(ID);
  api.groupRows.gradeRowSeparately(cell('ana'), 'plan');
  level('ana', 1);
  level('cal', 4, 'ask');
  expect(all()).toBe('13 33 -4S --');
});

it('what is there already, typed again, changes nobody', () => {
  calJoins(1);
  level('cal', 1);
  expect(all()).toBe('33 33 1- --');
  level('cal', null, 'ask');
  expect(all()).toBe('33 33 1- --');
});

it('a mark on one of the others, and one against one or two against two, are as they were', () => {
  calJoins(null);
  level('ana', 4);
  expect(all()).toBe('43 43 43 --');
  group();
  for (const who of NAMES) api.typed.clearScore(cell(who));
  level('ana', 3);
  level('ben', 1);
  group(['ana', 'ben']);
  level('ben', 2);
  expect(all()).toBe('3-S 2- -- --');
  api.groupRows.backToGroup(cell('ana'));
  level('ana', 3);
  group(['ana', 'ben'], ['cal', 'dee']);
  level('cal', 2);
  group(NAMES);
  level('cal', 4);
  expect(all()).toBe('3-S 3-S 4- 4-');
});

it('given the very grade the others have, he is with the group: nobody is set apart, and he has their comment beside his own', () => {
  for (const own of [null, 1]) {
    group();
    for (const who of NAMES) {
      api.typed.clearScore(cell(who));
      api.typed.typeComment(cell(who), '');
    }
    if (own) api.typed.typeComment(cell('cal'), 'See me, Cal');
    calJoins(own, null);
    expect(all()).toBe(`3- 3- ${own ? '1-' : '--'} --`);
    const before = [all(), comments()];
    level('cal', 3);
    const words = ['Good group', 'Good group', own ? 'Good group\n\nSee me, Cal' : 'Good group', ''];
    expect([all(), comments()]).toEqual(['3- 3- 3- --', words]);
    api.undo.undoLast(ID);
    expect([all(), comments()]).toEqual(before);
    api.undo.redoLast(ID);
    level('ana', 4);
    expect([all(), comments()]).toEqual(['4- 4- 4- --', words]);
  }
});
