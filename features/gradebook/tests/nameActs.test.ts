import { expect, it, vi } from 'vitest';
import { toCategoryId, toChangeId, toClassId } from '../../../data-api/ids.ts';
import type { NameActs } from '../model/nameActs.ts';
import { nameChose, nameMenuAt } from '../model/nameActs.ts';
import { madeAssessment, madeStudent } from './made.ts';

const classId = toClassId('c1');
const labs = toCategoryId('labs');
const mateo = madeStudent('mateo', { name: 'Mateo Cruz' });
const lab = madeAssessment('lab', { title: 'Lab', categoryId: labs, assigned: '2026-10-05', assignedShort: 'Oct 5' });
const quiz = madeAssessment('quiz', {
  title: 'Quiz',
  categoryId: labs,
  assigned: '2026-09-20',
  assignedShort: 'Sep 20',
});
const essay = madeAssessment('essay', { title: 'Essay', categoryId: labs, assigned: '2026-10-09' });
const row = { classId, studentId: mateo.id, shown: [lab.id, quiz.id, essay.id], only: [] };

/** Mateo's row: the lab and the quiz missing, the essay blank. */
function door(more: Partial<NameActs> = {}): NameActs {
  return {
    readAssessment: (_, id) => [lab, quiz, essay].find(piece => piece.id === id) ?? null,
    readCategories: () => [{ id: labs, name: 'Labs', colour: '', pill: { fill: '', words: '' }, weight: 100 }],
    readClass: () => null,
    readRowCells: (_, __, ids, kinds) =>
      ids.filter(id => (id === essay.id ? kinds.includes('blank') : kinds.includes('missing'))),
    markRowCells: vi.fn(() => 2),
    unmarkRowCells: vi.fn(),
    hasMarkedRow: () => true,
    readStudents: () => [mateo],
    lastChange: () => toChangeId('change-7'),
    ...more,
  };
}

it('gives the lines of a name’s menu for the row as it is, counting the work on screen (D7 D8 D9 D12)', () => {
  const [first = [], rows = []] = nameMenuAt(row, door());
  expect(first.map(({ id, name, count }) => `${id}: ${name} ${count ?? ''}`.trim())).toEqual([
    'page: Open Student Page',
    'only: Show Only This Student',
    'observe: Add Observation',
    'copy: Copy Missing Work List 2',
  ]);
  expect(rows.map(({ name }) => name)).toEqual(['Mark Missing', 'Excuse', 'Clear', 'Undo Last Marking']);
  expect(rows[0]?.list[0]).toEqual([{ id: 'missing All Blank Cells', name: 'All Blank Cells', count: 1 }]);
  expect(first[0]).toMatchObject({ off: '', list: [] });
  // Work that is not on screen is not counted, and the only row shown offers everyone back.
  const narrowed = { ...row, shown: [essay.id], only: [mateo.id] };
  const [again = []] = nameMenuAt(narrowed, door());
  expect(again[1]?.name).toBe('Show All Students');
  expect(again[3]).toMatchObject({ count: null, off: 'This student has no missing work.' });
});

it('leaves opening, observing and narrowing to the screen (D7)', () => {
  const acts = door();
  expect(nameChose(row, 'page', acts)).toMatchObject({ opensPage: true, told: null });
  expect(nameChose(row, 'observe', acts).observes).toBe(true);
  expect(nameChose(row, 'only', acts).only).toEqual([mateo.id]);
  expect(nameChose({ ...row, only: [mateo.id] }, 'only', acts).only).toEqual([]);
  expect(acts.markRowCells).not.toHaveBeenCalled();
});

it('gives the missing work to copy, oldest first, and what to say after (D8)', () => {
  const science = { id: classId, name: 'Science 8', gradingStyle: 'proficiency', archived: false } as const;
  expect(nameChose(row, 'copy', door({ readClass: () => science })).copies).toEqual({
    text: 'Mateo Cruz: missing work in Science 8\nQuiz (Sep 20)\nLab (Oct 5)',
    done: 'Missing work list copied',
    failed: 'The list could not be copied',
  });
  expect(nameChose(row, 'copy', door()).copies?.text.startsWith('Mateo Cruz: missing work in this class')).toBe(true);
});

it('marks the cells a list’s line names, and offers them back (D9 D10 D11 D14)', () => {
  const acts = door();
  const chose = nameChose(row, 'excused Blank and Missing Cells', acts);
  expect(acts.markRowCells).toHaveBeenCalledWith(
    classId,
    mateo.id,
    [essay.id, lab.id, quiz.id],
    ['blank', 'missing'],
    'excused',
  );
  expect(chose.told).toEqual({ words: '2 cells marked Excused for Mateo Cruz', change: 'change-7', takingBack: null });
  // Nothing changed: nothing to offer back. A line that is not the menu's does nothing.
  const none = door({ markRowCells: vi.fn(() => 0) });
  expect(nameChose(row, 'missing All Blank Cells', none).told).toBeNull();
  expect(nameChose(row, 'nothing', none)).toMatchObject({ told: null, copies: null, only: null });
  expect(none.markRowCells).toHaveBeenCalledTimes(1);
  // Undo Last Marking takes the last one back.
  nameChose(row, 'undo', acts);
  expect(acts.unmarkRowCells).toHaveBeenCalledWith(classId, mateo.id);
});
