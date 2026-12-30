import { expect, it, vi } from 'vitest';
import { toChangeId } from '../../../data-api/ids.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { rowBackQuestion, rowRejoined, rowSeparated } from '../model/rowBack.ts';
import { ana, ben, BOX, cell, group, madeDoor, madeMark, madeMarked, ROW } from './made.ts';

const theirs = { ...cell, studentId: ben.id };
const door = (isDone = true) => ({
  ...madeDoor({
    readGradeUnits: () => [group('Group 1', ana, ben)],
    readMark: ({ studentId }) => madeMark({ levels: { [ROW]: { level: studentId === ben.id ? 2 : 3, plusMinus: 0 } } }),
    readMarked: (_class, id) =>
      madeMarked({
        keys: { [ROW]: id === ben.id ? 2 : 3 },
        ticked: id === ben.id ? [BOX] : [],
        comments: { [ROW]: { comment: id === ben.id ? '' : 'Clear.', wentBeyond: '', own: '' } },
      }),
  }),
  backToGroupOnRow: () => isDone,
  gradeRowSeparately: () => isDone,
  readRowSource: (): StudentId | null => ana.id,
  lastChange: vi.fn(() => toChangeId('change-3')).mockReturnValueOnce(toChangeId('change-2')),
});

it('asks before Back to Group Grade on a row, naming each thing that changes, and not when nothing does (P25)', () => {
  expect(rowBackQuestion(theirs, ROW, 'Essay', door())).toMatchObject({
    title: 'Back to Group Grade on Ideas in Essay?',
    message:
      'Ben’s Developing on Ideas becomes Group 1’s Proficient. Ben takes Group 1’s comment there. Ben’s ticked boxes there are cleared, as Group 1 has none.',
  });
  expect(rowBackQuestion(theirs, ROW, 'Essay', { ...door(), readRowSource: () => null })).toBe(null);
});

it('has an Undo, and says so when either can’t be done (P26, P27)', () => {
  expect(rowRejoined(theirs, ROW, door())).toMatchObject({
    words: 'Ben Bo Back to Group Grade on Ideas',
    change: 'change-3',
  });
  expect(rowRejoined(theirs, ROW, door(false))?.words).toMatch('Close the grader and try again.');
  expect(rowSeparated(theirs, ROW, door())).toBe(null);
  expect(rowSeparated(theirs, ROW, door(false))?.words).toMatch('could not be graded separately on Ideas.');
});
