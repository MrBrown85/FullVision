/**
 * Words written for one student never reach another (docs/decisions/2026-12-29-a-comment-for-one-student-stays-theirs.md).
 * A thousand made-up classes: a trio graded, commented on and set apart in any order, with one out and back, blank cells
 * marked, grades returned, the group taken apart and made again, and any of it undone and done again. After every press, on
 * every student's mark and in what was returned to them, there is no word written for a classmate alone.
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';
import { dice } from './helpers/odd-graded-class.js';

const [ID, LAB, ROW] = ['trio', 'lab', 'plan'];
const TRIO = ['ana', 'ben', 'cal'];
const RUNS = 1000;
const PRESSES = 30;
const api = {};
beforeAll(async () => {
  useDoor();
  for (const name of ['assessmentEdit', 'blanks', 'groupRows', 'marking', 'marks', 'typed', 'undo'])
    api[name] = await import(`../data-api/${name}.ts`);
});

const cell = studentId => ({ classId: ID, studentId, assessmentId: LAB });
const open = () =>
  openOnDoor({
    id: ID,
    fields: { name: 'Science 8', grade: '8', gradingStyle: 'both', studentPage: true, returns: 'on_return' },
    things: [
      ['competency', ROW, { name: 'Planning', code: 'P1', heading: 'Planning' }],
      ...TRIO.flatMap(id => studentNamed(id, id, 'Birch')),
      [
        'assessment',
        LAB,
        { title: 'Lab', scoring: 'levels', assigned: '2026-10-05', competencies: [ROW], way: 'group', groups: [TRIO] },
      ],
    ],
  });
const saveTogether = together => {
  const { work } = api.assessmentEdit.readOpened(ID, LAB);
  const now = { ...work, together: { ...work.together, ...together } };
  api.assessmentEdit.saveEdit(ID, { id: LAB, was: work, now });
};

/** Who is graded with the group now, on the whole work or this row. */
const isWith = (who, isRow) => {
  const group = api.groupRows.readGroupOf(ID, who, LAB);
  if (!group || group.separate.includes(who)) return false;
  return !isRow || !api.groupRows.readGroupOf(ID, who, LAB, ROW)?.separate.includes(who);
};

/** The presses. A comment ends in who it is for: @ana, or @all. */
const PRESS = {
  level: ({ who, roll }) => api.typed.typeRowLevel(cell(who), ROW, roll.of([1, 2, 3, null])),
  box: ({ who, say }) => api.typed.typeInBox(cell(who), say(isWith(who) ? 'all' : who)),
  line: ({ who, say }) => isWith(who) && api.typed.typeOwnLine(cell(who), say(who)),
  row: ({ who, say, parts }) => {
    const isApart = Object.values(parts.changes.read(ID, `${who}/${LAB}`).parts).some(
      held => held.part === 'separate' && held.competency === ROW,
    );
    api.marking.giveRowComment(cell(who), ROW, 'comment', say(isWith(who) && !isApart ? 'all' : who));
  },
  out: ({ who, roll }) => api.typed.typeStatus(cell(who), roll.of(['missing', 'excused'])),
  back: ({ who }) => api.marks.setStatus(cell(who), null),
  separate: ({ who }) => api.groupRows.gradeSeparately(cell(who)),
  together: ({ who }) => api.groupRows.backToGroup(cell(who)),
  separateRow: ({ who }) => api.groupRows.gradeRowSeparately(cell(who), ROW),
  togetherRow: ({ who }) => api.groupRows.backToGroupOnRow(cell(who), ROW),
  blanks: () => api.blanks.markBlankCells(ID, LAB, TRIO, 'missing'),
  unmark: () => api.blanks.unmarkBlankCells(ID, LAB),
  clear: ({ who }) => api.typed.clearScore(cell(who)),
  returned: ({ parts }) =>
    parts.changes.add(
      ID,
      TRIO.map(student => ({ student, work: LAB, part: 'return', put: true })),
    ),
  individual: () => saveTogether({ way: 'individual' }),
  group: () => saveTogether({ way: 'group', groups: [TRIO] }),
  undo: () => api.undo.undoLast(ID),
  redo: () => api.undo.redoLast(ID),
};
// Mostly what a comment can cross on: written, one out and back, undone and done again.
const OFTEN = ['box', 'box', 'line', 'row', 'out', 'back', 'back', 'level', 'undo', 'undo', 'redo'];
const NAMES = [...Object.keys(PRESS), ...OFTEN, ...OFTEN];

const wordsOf = (parts, who) => {
  const { parts: now, returned } = parts.changes.read(ID, `${who}/${LAB}`);
  return [...Object.values(now), ...(returned.given ?? [])]
    .filter(({ part }) => ['comment', 'line', 'beyond', 'own', 'wrote'].includes(part))
    .map(({ put }) => JSON.stringify(put));
};

it('no student holds words written for a classmate, whatever is pressed', { timeout: 120_000 }, async () => {
  const crossed = [];
  let kept = 0;
  for (let run = 1; run <= RUNS && !crossed.length; run++) {
    const parts = await open();
    const roll = dice(run * 7919);
    const log = [];
    for (let i = 0; i < PRESSES; i++) {
      const [who, name] = [roll.of(TRIO), roll.of(NAMES)];
      const say = audience => (roll.chance(20) ? '' : `w${i}@${audience}`);
      PRESS[name]({ who, roll, say, parts });
      log.push(`${name} ${who}`);
      for (const one of TRIO) {
        const words = wordsOf(parts, one).join(' ');
        if (words.includes(`@${one}`)) kept++;
        if (TRIO.some(other => other !== one && words.includes(`@${other}`)))
          crossed.push({ run, one, words, log: [...log] });
      }
    }
  }
  expect(crossed).toEqual([]);
  // The students did have words of their own to lose.
  expect(kept).toBeGreaterThan(RUNS);
});
