import { expect, it, vi } from 'vitest';
import { toChangeId, toClassId } from '../../../data-api/ids.ts';
import type { MenuActs } from '../model/menuActs.ts';
import {
  cellChose,
  cellMenuAt,
  returnAsked,
  returnConfirmed,
  titleChose,
  titleConfirmed,
  titleMenuAt,
} from '../model/menuActs.ts';
import { madeAssessment, madeStudent } from './made.ts';

const classId = toClassId('c1');
const [mateo, noor] = [madeStudent('mateo', { name: 'Mateo Cruz' }), madeStudent('noor')];
const lab = madeAssessment('lab');
const cell = { classId, studentId: mateo.id, assessmentId: lab.id };
const work = { classId, assessmentId: lab.id, shown: [mateo.id, noor.id] };
const SAVED = { saved: true } as const;
const MISSING = { levels: {}, points: null, complete: null, status: 'missing', locked: true, comment: '' } as const;

function door(more: Partial<MenuActs> = {}): MenuActs {
  return {
    readMark: () => MISSING,
    setStatus: vi.fn(() => SAVED),
    hasScore: () => true,
    clearScore: vi.fn(() => SAVED),
    readStudents: () => [mateo, noor],
    readAssessment: () => lab,
    readGivenTo: () => [mateo.id, noor.id],
    readReturned: () => ({ students: [mateo.id], names: ['Mateo'] }),
    readToReturn: () => ({ students: [noor.id], who: '1 draft: Noor can’t see it yet.', leftOut: '' }),
    returnGrades: vi.fn(() => true),
    takeBackGrades: vi.fn(),
    takeBackSoon: vi.fn(),
    hasMarkedBlanks: () => true,
    markBlankCells: vi.fn(() => 2),
    unmarkBlankCells: vi.fn(),
    readClassFigure: () => ({ text: '3.1', level: 3, word: '', fill: 0 }),
    lastChange: vi.fn(() => toChangeId('change-3')).mockReturnValueOnce(toChangeId('change-2')),
    readDeleteWords: () => null,
    deleteWork: vi.fn(() => null),
    ...more,
  };
}

const names = (groups: readonly (readonly { name: string }[])[]) => groups.map(group => group.map(({ name }) => name));

it('gives the lines of a score’s menu for the cell as it is (F1 F2 F3 F5)', () => {
  expect(names(cellMenuAt(cell, door()))).toEqual([
    ['Edit Score', 'Clear Score'],
    ['Undo Missing', 'Excuse', 'Mark Late'],
    ['Add Observation', 'Take Back'],
  ]);
  const empty = cellMenuAt(cell, door({ hasScore: () => false }));
  expect(empty[0]?.[1]).toMatchObject({ id: 'clear', off: 'There is no score to clear.' });
});

it('does what a line of a score’s menu says (F2 F3 F5)', () => {
  const acts = door();
  expect(cellChose(cell, 'edit', acts)).toMatchObject({ opensBox: true, told: null });
  expect(cellChose(cell, 'observe', acts).observes).toBe(true);
  // Missing is on, so Missing takes it off and Excuse puts Excused on.
  cellChose(cell, 'missing', acts);
  cellChose(cell, 'excused', acts);
  expect(vi.mocked(acts.setStatus).mock.calls.map(([, status]) => status)).toEqual([null, 'excused']);
  expect(cellChose(cell, 'clear', acts).told).toMatchObject({
    words: 'Score cleared for Mateo Cruz',
    undoes: { change: 'change-3' },
  });
  expect(cellChose(cell, 'takeBack', acts).told).toEqual({
    words: 'Taking back from Mateo',
    undoes: { takingBack: cell },
  });
  expect(acts.takeBackSoon).toHaveBeenCalledWith(classId, lab.id, mateo.id);
});

it('gives the lines of a title’s menu, with the class’s average (G3 G5 G7 G8 G9 G10)', () => {
  const menu = titleMenuAt(work, door());
  expect(names(menu.groups)).toEqual([
    ['Return 1 Graded'],
    ['Grade This Assessment', 'View Class Results', 'Edit Assessment Details', 'Print Rubrics'],
    ['Mark Blank Cells Missing', 'Mark Blank Cells Excused', 'Undo Marking Blank Cells', 'Take Back Returned Work…'],
    ['Delete Assessment'],
  ]);
  expect(menu.average).toBe('3.1');
  expect(menu.note).toBe('1 draft: Noor can’t see it yet.');
});

it('returns in one click, offers marked blanks back, and asks before taking back (G3 G8 G9 G10)', () => {
  const acts = door();
  titleChose(work, 'return', acts);
  expect(acts.returnGrades).toHaveBeenCalledWith(classId, lab.id, work.shown);
  expect(titleChose(work, 'missing', acts).told).toMatchObject({ words: '2 blank cells marked Missing' });
  expect(acts.markBlankCells).toHaveBeenCalledWith(classId, lab.id, work.shown, 'missing');
  titleChose(work, 'undoBlanks', acts);
  expect(acts.unmarkBlankCells).toHaveBeenCalledWith(classId, lab.id);
  expect(titleChose(work, 'grade', acts).opens).toBe('grade');
  expect(titleChose(work, 'results', acts).opens).toBe('results');
  expect(titleChose(work, 'print', acts).opens).toBe('print');
  expect(titleChose(work, 'takeBack', acts).question).toMatchObject({ title: 'Take Back 1 Grade?', isDanger: true });
  expect(acts.takeBackGrades).not.toHaveBeenCalled();
  titleConfirmed(work, 'takeBack', acts);
  expect(acts.takeBackGrades).toHaveBeenCalledWith(classId, lab.id, [mateo.id]);
});

it('asks before the Return button under a title returns, naming who (H8)', () => {
  const acts = door();
  expect(returnAsked(work, acts)).toEqual({
    title: 'Return 1 Grade Now?',
    message: '1 draft: Noor can’t see it yet.',
    yes: 'Return 1 Graded',
    isDanger: false,
  });
  expect(returnAsked(work, door({ readToReturn: () => null }))).toBe(null);
  expect(returnConfirmed(work, acts)).toBe(true);
});
