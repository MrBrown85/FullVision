// Which files are read, and what is said of the rest.
import { beforeEach, expect, it, vi } from 'vitest';
import { matchIn } from '../model/match.ts';
import type { Offered } from '../model/taken.ts';
import { takeFiles } from '../model/taken.ts';
import { ash, certain, CLASS, LAB, maple, match } from './made.ts';

vi.mock('../model/match.ts', () => ({ matchIn: vi.fn() }));
beforeEach(() => void vi.mocked(matchIn).mockReturnValue(match({ doubt: 'no_name' })));

const jpg = (path: string): Offered => ({ path, type: 'image/jpeg' });
const pdf = (path: string): Offered => ({ path, type: 'application/pdf' });
const take = (offered: readonly Offered[], isBusy = false) => takeFiles(CLASS, LAB, offered, isBusy);

it('reads files in the order of their names, by number and not by letter (F8)', () => {
  expect(take(['Maple 10.jpg', 'Maple 2.jpg', 'Maple 1.jpg'].map(jpg)).places).toEqual([2, 1, 0]);
});

it('passes over what isn’t a photo or PDF and says so, and the system’s own without a word (F6)', () => {
  const taken = take([jpg('a.jpg'), { path: 'b.txt', type: 'text/plain' }, jpg('.b.jpg'), jpg('__MACOSX/c.jpg')]);
  expect(taken).toEqual({ places: [0], said: '1 file that isn’t a photo or PDF was passed over.', isScan: false });
  expect(take([jpg('.git/a.jpg'), { path: 'b', type: '' }, { path: 'c.csv', type: '' }]).said).toBe(
    '2 files that aren’t photos or PDFs were passed over.',
  );
});

it('takes a file by its ending when the system names no type, and an Office file so that it can be refused', () => {
  expect(take(['a.HEIC', 'b.docx', 'c.tif'].map(path => ({ path, type: '' }))).places).toEqual([0, 1, 2]);
});

// Kept on purpose (F7): the cut comes before the sort, so the 300 are the browser's first, not the first by name.
it('known fault 12 of today’s page: takes the first 300 as they came, and says there were more (F7)', () => {
  const many = Array.from({ length: 302 }, (_, at) => jpg(`${1000 - at}.jpg`));
  const { places, said } = take(many); // named 1000.jpg down to 699.jpg: the two left out would sort first
  expect([places.length, places[0], places.at(-1)]).toEqual([300, 299, 0]);
  expect(said).toBe('Only the first 300 files were read. Add the rest after these.');
});

it('takes one PDF with no student’s name for a scan of the pile, and reads none of it', () => {
  expect(take([pdf('Period 2.pdf')])).toEqual({ places: [], said: '', isScan: true });
  expect(take([pdf('Period 2.pdf')], true).isScan).toBe(false);
  expect(take([pdf('a.pdf'), pdf('b.pdf')]).isScan).toBe(false);
  expect(take([jpg('a.jpg')]).isScan).toBe(false);
  vi.mocked(matchIn).mockReturnValue(match({ doubt: 'unknown' }));
  expect(take([pdf('Cedar.pdf')]).isScan).toBe(true);
  const named = [
    certain(maple),
    match({ kind: 'close', studentIds: [maple], doubt: 'date' }),
    match({ kind: 'many', studentIds: [maple, ash] }),
    match({ doubt: 'not_listed' }),
  ];
  for (const found of named) {
    vi.mocked(matchIn).mockReturnValue(found);
    expect(take([pdf('Maple.pdf')])).toEqual({ places: [0], said: '', isScan: false });
  }
});
