import { expect, it, vi } from 'vitest';
import { NO_STICKERS } from '../model/pieces.ts';
import { newScan, pieceNamed } from '../model/scan.ts';
import { matchedPieces, movedPage } from '../model/scanMoves.ts';
import { ash, maple, STUDENTS } from './made.ts';

vi.mock('../../../data-api/addWork.ts', () => ({ MOST_PAGES: 30, plainName: (name: string) => name.toLowerCase() }));

const scan = pieceNamed(pieceNamed(newScan([false, false, false, false, false, false], 3), 0, maple), 1, ash);
const asked = { scan, students: STUDENTS, stickers: NO_STICKERS };

it('gives each named piece’s own pages to its student, and keeps the rest (O1 O2)', () => {
  const { matched, left, said } = matchedPieces(asked);
  expect(matched).toEqual([
    { studentId: maple, nos: [1, 2], name: 'Scan, pages 1–2' },
    { studentId: ash, nos: [3, 4], name: 'Scan, pages 3–4' },
  ]);
  expect([left, said]).toEqual([1, '2 pieces went to the class page. 1 piece has no name yet.']);
});

it('says where a moved page went, and whose name came off (M4)', () => {
  expect(movedPage(asked, 3, 0).said).toBe(
    'Page 3 is now Maple’s Page 3. The piece it came from starts on another page now, so Ash Stone came off it.',
  );
});
