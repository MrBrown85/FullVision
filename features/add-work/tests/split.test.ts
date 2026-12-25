import { expect, it, vi } from 'vitest';
import { NO_STICKERS } from '../model/pieces.ts';
import { newScan, perStudentSet, pieceNamed } from '../model/scan.ts';
import { pagesWords, readSplit } from '../model/split.ts';
import { maple, STUDENTS } from './made.ts';

vi.mock('../../../data-api/addWork.ts', () => ({ MOST_PAGES: 30, plainName: (name: string) => name.toLowerCase() }));

const scan = (count: number) =>
  newScan(
    Array.from({ length: count }, () => false),
    3,
  );
const read = (of: ReturnType<typeof scan>) => readSplit({ scan: of, students: STUDENTS, stickers: NO_STICKERS });

it('says how the scan is cut, and who is on two pieces (J2 L12 L13)', () => {
  expect(read(scan(6)).line).toBe('6 pages make 3 pieces of 2.');
  expect(read(perStudentSet(scan(5), 2)).line).toBe('5 pages make 3 pieces: 2 of 2 and 1 of 1.');
  const twice = read(pieceNamed(pieceNamed(scan(6), 0, maple), 2, maple));
  expect([twice.named, twice.toName, twice.onTwo, twice.mayMatch]).toEqual([2, 1, 1, false]);
  expect(twice.pieces[0]).toMatchObject({ title: 'Piece 1 · Pages 1–2', note: 'Maple is on pieces 1 and 3' });
});

it('writes pages that sit apart as they sit', () => {
  expect(
    pagesWords(
      [
        [7, 8],
        [21, 21],
      ],
      true,
    ),
  ).toBe('Pages 7–8, 21');
  expect(pagesWords([[12, 12]], false)).toBe('page 12');
});

it('says which pieces their stickers named (N3)', () => {
  const codes = [{ code: 'M', studentId: maple, isRetired: false }];
  const found = new Map([1, 2, 3, 4].map(no => [no, no === 1 ? { code: 'M', isUpsideDown: false } : null]));
  const { pieces, stickers } = readSplit({ scan: scan(4), students: STUDENTS, stickers: { codes, found } });
  expect(pieces[0]).toMatchObject({ studentId: maple, isBySticker: true });
  expect(stickers).toMatch(/^1 piece named by sticker/);
});
