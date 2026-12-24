import { expect, it } from 'vitest';
import { printSheet } from '../model/sheet.ts';
import { printWords } from '../model/words.ts';
import { choicesOf, madeClass, NOW } from './made.ts';

const print = (more: Parameters<typeof choicesOf>[0] = {}, given = madeClass()) =>
  printSheet(given, choicesOf(more), null, NOW);
const fact = (sheet: ReturnType<typeof print>, name: string) => sheet.facts.find(f => f.name === name)?.value;

it('says what the pages hold (M1 M10 M15)', () => {
  expect(print().summary).toBe('3 Students · 3 Columns');
  expect(print({ sheet: 'blank' }).summary).toBe('3 Students · Blank Gradebook · 3 Columns');
  expect(print({ sheet: 'attendance' }).summary).toBe('3 Students · 16 School Days');
  expect(print({}, madeClass({ work: [] })).summary).toBe('3 Students · Blank Grid · 11 Columns');
  expect(print({}, madeClass({ students: [] })).summary).toBe('No students to print.');
});

it('counts the pages on its button (M1)', () => {
  expect(printWords(print())).toBe('Print 1 Page');
  expect(printWords(print({ paper: 'legal' }))).toBe('Print 1 Page on Legal');
  expect(printWords(print({}, madeClass({ students: [] })))).toBe('Print');
});

it('heads the sheet with its class, term and scores', () => {
  expect(print().facts.map(({ value }) => value)).toEqual([
    'Science 8',
    'Ms. Lee',
    'A',
    'All Time',
    '3',
    'Proficiency',
  ]);
  expect(fact(print({ term: '1' }), 'Term')).toBe('Term 1 Year to Date · Up to Oct 31, 2026');
  expect(fact(print({ sheet: 'attendance' }), 'Dates')).toBe('Dec 21, 2026 – Jan 11, 2027');
  expect(print().printed).toBe('Dec 22, 2026, 3:04 p.m.');
});

it('names the file for the sheet, the class and the term (M12)', () => {
  expect(print().fileName).toBe('Grades – Science 8 Block A');
  expect(print({ term: '1' }).fileName).toBe('Grades – Science 8 Block A – Term 1 Year to Date');
  expect(print({ sheet: 'blank' }, madeClass({ className: 'Art: 8/9 Block A' })).fileName).toBe(
    'Blank Gradebook – Art 8 9 Block A',
  );
  expect(print({ sheet: 'attendance' }).fileName).toBe('Attendance – Science 8 Block A – Dec 21, 2026 – Jan 11, 2027');
});
