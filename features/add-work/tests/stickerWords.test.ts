import { expect, it, vi } from 'vitest';
import { piecesOf } from '../model/pieces.ts';
import { newScan, pieceNamed } from '../model/scan.ts';
import { stickerWords } from '../model/stickerWords.ts';
import { ash, IDS, maple, STUDENTS } from './made.ts';

vi.mock('../../../data-api/addWork.ts', () => ({ MOST_PAGES: 30, plainName: (name: string) => name.toLowerCase() }));

it('says when a sticker disagrees with the name typed, or with where the piece ends (N4 N5)', () => {
  const codes = [ash, maple].map(studentId => ({ code: studentId, studentId, isRetired: false }));
  const on = (code: string) => ({ code, isUpsideDown: false });
  const said = (found: ReadonlyMap<number, ReturnType<typeof on> | null>) =>
    piecesOf(pieceNamed(newScan([false, false], 1), 0, ash), IDS, { codes, found }).map(piece =>
      stickerWords(piece, STUDENTS),
    );
  expect(
    said(
      new Map([
        [1, on(maple)],
        [2, null],
      ]),
    ),
  ).toEqual(['The sticker says Maple.']);
  expect(
    said(
      new Map([
        [1, null],
        [2, on(maple)],
      ]),
    ),
  ).toEqual(['Page 2 of this piece has Maple’s sticker. Check where this piece ends.']);
});
