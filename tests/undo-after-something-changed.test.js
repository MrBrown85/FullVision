/**
 * What the pages' Undo does when something else has happened to the marks since: nothing at all, or only what is still to be
 * taken back (docs/decisions/2026-12-29-undo-after-something-changed.md). And a press that changed nothing has no Undo of
 * its own, which would take back the press before it.
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, openOnServer, studentNamed, useDoor } from './helpers/class-on-door.js';

const [ID, LAB, QUIZ] = ['pairs', 'lab', 'quiz'];
const api = {};
beforeAll(async () => {
  useDoor();
  for (const name of [
    'typed',
    'marks',
    'groupRows',
    'undo',
    'returns',
    'blanks',
    'fills',
    'deletes',
    'recentlyDeleted',
  ])
    api[name] = await import(`../data-api/${name}.ts`);
  api.grader = await import('../features/grader/model/group.ts');
  api.block = await import('../features/assignments/model/act.ts');
});

const cell = (studentId, assessmentId = LAB) => ({ classId: ID, studentId, assessmentId });
const [ANA, BEN] = [cell('ana'), cell('ben')];
const open = (returns = 'on_return', opened = openOnDoor) =>
  opened({
    id: ID,
    fields: { name: 'Science 8', grade: '8', gradingStyle: 'both', studentPage: true, returns },
    things: [
      ...studentNamed('ana', 'Ana', 'Birch'),
      ...studentNamed('ben', 'Ben', 'Cedar'),
      ...studentNamed('cal', 'Cal', 'Dogwood'),
      [
        'assessment',
        LAB,
        { title: 'Lab', scoring: 'points', outOf: 20, assigned: '2026-10-05', way: 'pair', groups: [['ana', 'ben']] },
      ],
      ['assessment', QUIZ, { title: 'Quiz', scoring: 'points', outOf: 20, assigned: '2026-10-05' }],
    ],
  });
const points = (work = LAB) => ['ana', 'ben', 'cal'].map(id => api.marks.readMark(cell(id, work)).points);
const undo = () => api.undo.undoLast(ID);
const twice = () => [5, 7].forEach(each => api.typed.typePoints(ANA, each));

it.each([
  ['the one it was typed on', 'ana', [7, 5, null]],
  ['the other', 'ben', [5, 7, null]],
])('a pair’s score undone after %s is graded separately: they keep it', async (_, apart, left) => {
  await open();
  twice();
  api.groupRows.gradeSeparately(cell(apart));
  undo();
  expect(points()).toEqual(left);
  api.undo.redoLast(ID);
  expect(points()).toEqual([7, 7, null]);
});

it('a score returned since, to either of the pair, is not undone, and nothing says it was', async () => {
  for (const one of ['ana', 'ben']) {
    await open();
    twice();
    const change = api.undo.lastChange(ID);
    expect(api.undo.canUndo(change)).toBe(true);
    expect(api.returns.returnGrade(cell(one))).toBe(true);
    expect(api.undo.canUndo(change)).toBe(false);
    expect(undo()).toBeNull();
    expect(points()).toEqual([7, 7, null]);
  }
});

it('Missing set in the Grader, the pair graded since: Undo gives the pair’s grade as it is now', async () => {
  await open();
  twice();
  api.typed.typeStatus(ANA, 'missing');
  const change = api.undo.lastChange(ID);
  api.typed.typePoints(BEN, 9);
  api.undo.undoChange(change);
  expect(points()).toEqual([9, 9, null]);
  expect(api.marks.readMark(ANA).status).toBeNull();
});

it('blank cells marked Missing, one graded since: Undo takes the rest back and leaves that one', async () => {
  await open();
  api.blanks.markBlankCells(ID, QUIZ, ['ana', 'ben', 'cal'], 'missing');
  api.marks.setStatus(cell('ben', QUIZ), null);
  api.marks.setPoints(cell('ben', QUIZ), 12);
  expect(undo()).not.toBeNull();
  const seen = ['ana', 'ben', 'cal'].map(id => api.marks.readMark(cell(id, QUIZ)));
  expect(seen.map(({ status, points: each }) => [status, each])).toEqual([
    [null, null],
    [null, 12],
    [null, null],
  ]);
});

it('a pair marked Missing while blank, graded since: Undo gives each the pair’s grade', async () => {
  await open();
  api.blanks.markBlankCells(ID, LAB, ['ana'], 'missing');
  const change = api.undo.lastChange(ID);
  api.typed.typePoints(BEN, 9);
  api.undo.undoChange(change);
  expect(points()).toEqual([9, 9, null]);
});

it('after Undo Last Marking gave a student the pair’s grade, Undo of that grade takes it off both', async () => {
  await open();
  api.blanks.markBlankCells(ID, LAB, ['ben'], 'missing');
  api.typed.typePoints(ANA, 9);
  api.blanks.unmarkBlankCells(ID, LAB);
  expect(points()).toEqual([9, 9, null]);
  expect(undo()).not.toBeNull();
  expect(points()).toEqual([null, null, null]);
});

it('Back to Group Grade that changes nothing offers no Undo', async () => {
  for (const goBack of [api.grader.rejoined, api.block.wentBackToGroup]) {
    await open();
    twice();
    expect(goBack(ANA)?.change ?? null).toBeNull();
    api.groupRows.gradeSeparately(ANA);
    api.typed.typePoints(ANA, 3);
    const { change } = goBack(ANA);
    expect(points()).toEqual([7, 7, null]);
    api.undo.undoChange(change);
    expect(points()).toEqual([3, 7, null]);
  }
});

it.each([
  ['the one it was typed on', 'ana', 'ben'],
  ['the other', 'ben', 'ana'],
])('Undo says whose mark changed, for the page to show, after %s is graded separately', async (_, apart, shown) => {
  await open();
  twice();
  api.groupRows.gradeSeparately(cell(apart));
  expect(undo().cell).toEqual({ ...cell(shown), rowId: null });
  expect(api.undo.redoLast(ID).cell).toEqual({ ...cell(shown), rowId: null });
});

it('a cleared level, Set To and one row back with the group that change nothing offer no Undo', async () => {
  await openOnDoor({
    id: ID,
    fields: { name: 'Science 8', grade: '8', gradingStyle: 'both', studentPage: true },
    things: [
      ['competency', 'plan', { name: 'Planning', code: 'P1', heading: 'Planning' }],
      ...studentNamed('ana', 'Ana', 'Birch'),
      ...studentNamed('ben', 'Ben', 'Cedar'),
      [
        'assessment',
        LAB,
        {
          title: 'Lab',
          scoring: 'levels',
          assigned: '2026-10-05',
          competencies: ['plan'],
          way: 'pair',
          groups: [['ana', 'ben']],
        },
      ],
    ],
  });
  api.typed.typeRowLevel(ANA, 'plan', 3);
  const last = api.undo.lastChange(ID);
  const levelsNow = () => [ANA, BEN].map(at => api.marks.readMark(at).levels.plan?.level ?? null);
  api.fills.setEveryone(ID, LAB, { level: 3, plusMinus: 0 });
  api.groupRows.backToGroupOnRow(ANA, 'plan');
  expect([api.undo.lastChange(ID), levelsNow()]).toEqual([last, [3, 3]]);
  api.typed.typeRowLevel(ANA, 'plan', null);
  const cleared = api.undo.lastChange(ID);
  api.typed.typeRowLevel(BEN, 'plan', null);
  api.typed.clearScore(ANA);
  api.groupRows.backToGroupOnRow(BEN, 'plan');
  expect([api.undo.lastChange(ID), levelsNow()]).toEqual([cleared, [null, null]]);
  undo();
  expect(levelsNow()).toEqual([3, 3]);
});

it.each([
  ['gives grades as they are saved', null],
  ['gives them once they are returned', 'on_return'],
])('Set Unmarked in a class that %s: Undo and Redo still work once the server has answered', async (_, returns) => {
  const parts = await open(returns, openOnServer);
  const send = () => parts.changes.send([ID]);
  api.fills.fillUnmarked(ID, LAB);
  await send();
  expect(undo()).not.toBeNull();
  expect(points()).toEqual([null, null, null]);
  await send();
  expect(api.undo.redoLast(ID)).not.toBeNull();
  expect(points()).toEqual([20, 20, 20]);
});
