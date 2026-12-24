import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toMarkId, toPageId, toStudentId } from '../../../data-api/ids.ts';
import type { MarksSaved, PageMark } from '../../../data-api/pageMarks.ts';
import type { Stroke } from '../model/markSession.ts';
import {
  markRemoved,
  marksBegun,
  marksSaved,
  marksShown,
  marksStepped,
  noteKept,
  strokeDone,
} from '../model/markSession.ts';

const [CLASS, PAGE] = [toClassId('class'), toPageId('page')];
const cell = { classId: CLASS, assessmentId: toAssessmentId('work'), studentId: toStudentId('ana') };
const stroke = (tool: Stroke['tool'], ...points: Stroke['points']): Stroke => ({
  page: PAGE,
  tool,
  ink: 'red',
  points,
  tall: 1.3,
});

function doorOf(answer: MarksSaved = { result: 'saved', marks: [] }) {
  const saved: (readonly PageMark[])[] = [];
  const save = (marks: readonly PageMark[]) => {
    saved.push(marks);
    return Promise.resolve(answer);
  };
  return {
    saved,
    loadMarks: () => Promise.resolve(true),
    openPage: () => ({ marks: [], save }),
    readPageMarks: () => [],
  };
}

const shown = (door: ReturnType<typeof doorOf>) => marksShown(CLASS, [{ page: PAGE, turn: 0 }], null, door);
const kinds = (door: ReturnType<typeof doorOf>) => shown(door).pages[0]?.marks.map(({ kind }) => kind);

it('saves each mark, rub-out, Undo and Redo as it is made (H6, H10, H12)', async () => {
  const door = doorOf();
  await marksBegun(cell, true, door);
  strokeDone(CLASS, stroke('pen', { x: 0.1, y: 0.1 }, { x: 0.4, y: 0.1 }), toMarkId('line'), door);
  strokeDone(CLASS, stroke('tick', { x: 0.8, y: 0.8 }), toMarkId('tick'), door);
  expect(kinds(door)).toEqual(['pen', 'tick']);
  strokeDone(CLASS, stroke('eraser', { x: 0.2, y: 0.3 }, { x: 0.2, y: 0.1 }), toMarkId('none'), door);
  strokeDone(CLASS, stroke('eraser', { x: 0.5, y: 0.5 }), toMarkId('none'), door);
  expect(kinds(door)).toEqual(['tick']);
  marksStepped(CLASS, false, door);
  expect(kinds(door)).toEqual(['pen', 'tick']);
  marksStepped(CLASS, true, door);
  expect(door.saved.map(marks => marks.length)).toEqual([1, 2, 1, 2, 1]);
});

it('keeps a note with words, and none without (H7, H8)', async () => {
  const door = doorOf();
  await marksBegun(cell, true, door);
  const note = { page: PAGE, id: toMarkId('note'), at: { x: 0.9, y: 0.2 }, text: '  ' };
  noteKept(CLASS, note, door);
  noteKept(CLASS, { ...note, text: ' Why? ' }, door);
  expect(shown(door).pages[0]?.notes).toMatchObject([{ text: 'Why?', number: 1, isLeft: true }]);
  markRemoved(CLASS, PAGE, note.id, door);
  expect(door.saved.map(marks => marks.length)).toEqual([1, 0]);
});

it('shows another device’s marks when it saved first, and says so (H13)', async () => {
  const theirs = { id: toMarkId('theirs'), type: 'cross', color: 'blue', at: { x: 0.5, y: 0.5 } } as const;
  const door = doorOf({ result: 'changed', marks: [theirs] });
  await marksBegun(cell, true, door);
  strokeDone(CLASS, stroke('tick', { x: 0.1, y: 0.1 }), toMarkId('mine'), door);
  await marksSaved();
  expect(shown(door)).toMatchObject({ canUndo: false, pages: [{ marks: [{ id: 'theirs' }] }] });
  expect(shown(door).said).toContain('changed somewhere else');
});
