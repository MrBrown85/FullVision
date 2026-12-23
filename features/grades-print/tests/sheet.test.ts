import { expect, it } from 'vitest';
import { printSheet } from '../model/sheet.ts';
import { choicesOf, LABS, madeClass, madeWork, NOW } from './made.ts';

const print = (more: Parameters<typeof choicesOf>[0] = {}, given = madeClass()) =>
  printSheet(given, choicesOf(more), null, NOW);
const names = (more: Parameters<typeof choicesOf>[0]) =>
  print(more)
    .pages[0]?.rows.filter(({ kind }) => kind === 'student')
    .map(({ name }) => name);
const cells = (sheet: ReturnType<typeof print>, row: number) =>
  sheet.pages[0]?.rows[row]?.cells.map(({ lines, isLate }) => lines.join('/') + (isLate ? ' L' : ''));

it('sorts and names the students as chosen (M6)', () => {
  expect(names({ sortBy: 'last' })).toEqual(['Ade, Cy', 'Bo, Ann', 'Cole, Bea']);
  expect(names({ sortBy: 'first' })).toEqual(['Ann Bo', 'Bea Cole', 'Cy Ade']);
  expect(names({ sortBy: 'number' })).toEqual(['Ann Bo', 'Cy Ade', 'Bea Cole']);
});

it('prints each score, the final grade last, and the marks it used in the key', () => {
  const sheet = print();
  expect(cells(sheet, 0)?.filter(Boolean)).toEqual(['8 L', 'M', '3.0']);
  expect(sheet.pages[0]?.heads.at(-1)).toMatchObject({ title: ['Final Grade'], isFinal: true });
  expect(sheet.pages[0]?.rows.at(-1)?.kind).toBe('average');
  expect(sheet.key).toBe('Key: M Missing · L Late · — No Score');
});

it('leaves out what is switched off (M8)', () => {
  const sheet = print({ finalGrade: false, average: false, late: false });
  expect(cells(sheet, 0)?.filter(Boolean)).toEqual(['8', 'M']);
  expect(sheet.pages[0]?.rows.some(({ kind }) => kind === 'average')).toBe(false);
  expect(sheet.key).toBe('Key: M Missing · — No Score');
});

it('says when a category goes on from the page before', () => {
  const work = Array.from({ length: 40 }, (_, i) => madeWork(`w${i}`, { categoryId: LABS }));
  const { pages } = print({}, madeClass({ work }));
  expect(pages.map(({ bands }) => bands[0]?.name)).toEqual(['Labs', 'Labs (cont.)', 'Labs (cont.)']);
});

it('prints a level over its percent in a class that shows both, in taller rows', () => {
  const given = madeClass({ gradingStyle: 'both', final: '3.0 · 75%' });
  const sheet = print({}, given);
  expect(sheet.pages[0]?.rows.at(-1)?.cells.at(-1)?.lines).toEqual(['3.0', '75%']);
  expect(sheet.pages[0]?.rowHeight).toBeGreaterThan(print().pages[0]?.rowHeight ?? 1);
});

it('is empty to write in on both blank sheets, and with no work to print (M2 M10)', () => {
  for (const sheet of [print({ sheet: 'blank' }), print({ sheet: 'attendance' }), print({}, madeClass({ work: [] }))]) {
    expect(sheet.key).toBe('');
    for (const page of sheet.pages) {
      expect(page.rows.flatMap(row => row.cells).every(({ lines }) => !lines.length)).toBe(true);
      expect(page.heads.some(({ isFinal }) => isFinal)).toBe(false);
    }
  }
});
