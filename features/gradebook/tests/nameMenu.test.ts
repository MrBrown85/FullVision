import { describe, expect, it } from 'vitest';
import { toCategoryId } from '../../../data-api/ids.ts';
import type { Marking } from '../model/nameMenu.ts';
import { markedWords, missingList, nameMenu } from '../model/nameMenu.ts';
import { madeAssessment } from './made.ts';

const [labs, tests] = [toCategoryId('labs'), toCategoryId('tests')];
const categories = [
  { id: tests, name: 'Tests' },
  { id: labs, name: 'Labs' },
];
const lab = madeAssessment('lab', { title: 'Lab', categoryId: labs, assigned: '2026-10-05', assignedShort: 'Oct 5' });
const quiz = madeAssessment('quiz', { title: 'Quiz', categoryId: tests, due: '2026-09-20', dueShort: 'Sep 20' });
const essay = madeAssessment('essay', { title: 'Essay', categoryId: labs, assigned: '2026-10-09' });
const none = { blank: [], missing: [], excused: [], late: [] };
const menu = (about: Partial<Parameters<typeof nameMenu>[0]>) =>
  nameMenu({ cells: none, categories, isOnly: false, hasMarkedRow: false, ...about });
const listOf = (lines: ReturnType<typeof nameMenu>, id: string) =>
  lines
    .flat()
    .find(line => line.id === id)
    ?.lines?.map(group => group.map(({ name, count }) => `${name} ${count}`));

describe('the menu on a name', () => {
  it('names its lines, and greys the list there is nothing to copy for (D7 D8 D14)', () => {
    const [first = [], rows = []] = menu({});
    expect(first.map(({ name }) => name)).toEqual([
      'Open Student Page',
      'Show Only This Student',
      'Add Observation',
      'Copy Missing Work List',
    ]);
    expect(first.at(-1)?.off).toBe('This student has no missing work.');
    expect(rows.map(({ name }) => name)).toEqual(['Mark Missing', 'Excuse', 'Clear']);
    const [again = [], more = []] = menu({ isOnly: true, hasMarkedRow: true, cells: { ...none, missing: [lab] } });
    expect(again[1]?.name).toBe('Show All Students');
    expect(again[3]).toMatchObject({ count: 1 });
    expect(more.at(-1)?.name).toBe('Undo Last Marking');
  });

  it('counts the cells of each line, by category in the class’s order, then by month (D9 D10 D11)', () => {
    const lines = menu({ cells: { blank: [lab, quiz], missing: [essay], excused: [], late: [lab] } });
    expect(listOf(lines, 'missing')).toEqual([
      ['All Blank Cells 2'],
      ['In Tests 1', 'In Labs 1'],
      ['From September 1', 'From October 1'],
    ]);
    expect(listOf(lines, 'excuse')).toEqual([
      ['Blank Cells 2', 'Missing Cells 1', 'Blank and Missing Cells 3'],
      ['In Tests 1', 'In Labs 2'],
      ['From September 1', 'From October 2'],
    ]);
    expect(listOf(lines, 'clear')).toEqual([['All Missing 1', 'All Excused 0', 'All Late 1']]);
  });

  it('tells apart the lines of two categories with one name', () => {
    const twins = [labs, tests].map(id => ({ id, name: 'Labs' }));
    const lines = menu({ categories: twins, cells: { ...none, blank: [lab, quiz] } }).flat();
    const ids = lines.flatMap(({ lines: list = [] }) => list.flat().map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('leaves out the months when there is only one', () => {
    const lines = menu({ cells: { ...none, blank: [lab, essay] } });
    expect(listOf(lines, 'missing')).toEqual([['All Blank Cells 2'], ['In Labs 2']]);
  });
});

it('says what a marking did', () => {
  const words = (marking: Partial<Marking>, count: number) =>
    markedWords({ pieces: [], kinds: ['blank'], status: 'missing', ...marking }, count, 'Ana Li');
  expect(words({}, 1)).toBe('1 blank cell marked Missing for Ana Li');
  expect(words({ status: 'excused' }, 2)).toBe('2 cells marked Excused for Ana Li');
  expect(words({ status: null, kinds: ['late'] }, 3)).toBe('Late cleared from 3 cells for Ana Li');
});

it('lists missing work with its days, to paste (D8)', () => {
  expect(missingList('Ana Li', 'Science 8', [lab, quiz, essay])).toBe(
    'Ana Li: missing work in Science 8\nLab (Oct 5)\nQuiz (Sep 20)\nEssay',
  );
});
