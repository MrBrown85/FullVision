// Whose each piece is. When there is any doubt it is nobody's.
import { expect, it, vi } from 'vitest';
import type { StickerCode, StickerFound } from '../../../data-api/stickers.ts';
import type { Stickers } from '../model/pieces.ts';
import { mayMatch, NO_STICKERS, onTwo, piecesOf } from '../model/pieces.ts';
import type { Scan } from '../model/scan.ts';
import { newScan, onePageMore, pieceNamed } from '../model/scan.ts';
import { ash, IDS, maple, river } from './made.ts';

vi.mock('../../../data-api/addWork.ts', () => ({ MOST_PAGES: 30 }));

const SCAN = newScan([false, false, false, false, false, false], 3);
const codes: readonly StickerCode[] = [river, ash, maple].map(studentId => ({
  code: studentId,
  studentId,
  isRetired: false,
}));
const on = (code: string): StickerFound => ({ code, isUpsideDown: false });
/** Every page read, with these on them. */
const stickers = (at: Readonly<Record<number, string>>, more: Partial<Stickers> = {}): Stickers => ({
  codes,
  found: new Map([1, 2, 3, 4, 5, 6].map(no => [no, at[no] ? on(at[no]) : null])),
  ...more,
});
const who = (scan: Scan, read = NO_STICKERS) => piecesOf(scan, IDS, read).map(({ studentId }) => studentId);

it('names from the class list only with one piece for each student, and a typed name wins (L3 L5)', () => {
  const listed = { ...SCAN, isInListOrder: true };
  expect(who(listed)).toEqual([river, ash, maple]);
  expect(who(onePageMore(listed, 2))).toEqual([river, ash, maple]);
  expect(who({ ...newScan([false, false], 2), isInListOrder: true })).toEqual([null, null]);
  expect(who(pieceNamed(listed, 0, null))).toEqual([null, ash, maple]);
});

it('holds a name to the first page it was read from (L11)', () => {
  const named = pieceNamed(SCAN, 1, maple);
  expect(who(named)).toEqual([null, maple, null]);
  expect(who(onePageMore(named, 0))).toEqual([null, null, null]);
});

it('matches nothing while a student is on two pieces (L12)', () => {
  const twice = piecesOf(pieceNamed(pieceNamed(SCAN, 0, maple), 2, maple), IDS, NO_STICKERS);
  expect([onTwo(twice).get(maple), mayMatch(twice)]).toEqual([[0, 2], false]);
});

it('takes a sticker once all the piece’s pages are read, and never over a typed name (N3 N4 N9)', () => {
  expect(who(SCAN, stickers({ 1: maple }))).toEqual([maple, null, null]);
  const some = { codes, found: new Map([[1, on(maple)]]) };
  expect(who(SCAN, some)).toEqual([null, null, null]);
  expect(who(pieceNamed(SCAN, 0, ash), stickers({ 1: maple }))).toEqual([ash, null, null]);
  const clash = piecesOf(pieceNamed(SCAN, 2, maple), IDS, stickers({ 1: maple }));
  expect([clash[0]?.studentId, clash[0]?.clashesWith, clash[2]?.clashedBy]).toEqual([null, 2, [0]]);
});

it('names nobody by a sticker that is on two pieces, replaced, another class’s, or doubted by a later page (N5 N6 N7)', () => {
  expect(who(SCAN, stickers({ 1: maple, 3: maple }))).toEqual([null, null, null]);
  expect(who(SCAN, stickers({ 1: 'other' }))).toEqual([null, null, null]);
  const gone = piecesOf(SCAN, [river, ash], stickers({ 1: maple }));
  expect([gone[0]?.studentId, gone[0]?.sticker?.why]).toEqual([null, 'left the class']);
  const retired = codes.map(code => ({ ...code, isRetired: true }));
  expect(who(SCAN, stickers({ 1: maple }, { codes: retired }))).toEqual([null, null, null]);
  const cutWrong = piecesOf(SCAN, IDS, stickers({ 1: maple, 2: ash }));
  expect([cutWrong[0]?.studentId, cutWrong[0]?.wrong]).toEqual([null, { place: 2, studentId: ash }]);
});

it('matches nothing when a sticker disagrees with the class list, until the teacher says whose one is (N10)', () => {
  const listed = { ...SCAN, isInListOrder: true };
  const read = stickers({ 1: maple }); // the list has River first and Maple last
  const pieces = piecesOf(listed, IDS, read);
  expect(pieces.map(({ studentId }) => studentId)).toEqual([maple, ash, maple]);
  expect([onTwo(pieces).get(maple), mayMatch(pieces)]).toEqual([[0, 2], false]);
  expect(mayMatch(piecesOf(pieceNamed(listed, 2, river), IDS, read))).toBe(true);
});
