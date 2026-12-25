// Putting files on students, moving them and taking them off.
import { expect, it, vi } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import type { Pile } from '../model/pile.ts';
import {
  fileMoved,
  fileRead,
  fileReadFor,
  filesGiven,
  filesOff,
  NO_FILES,
  pieceMatched,
  studentNamed,
} from '../model/pile.ts';
import { ash, certain, file, maple, match } from './made.ts';

vi.mock('../../../data-api/addWork.ts', () => ({ MOST_PAGES: 30 }));

vi.mock('../../../data-api/ids.ts', async importOriginal => ({
  ...(await importOriginal<object>()),
  studentIdNow: (id: string) => (id === 'first' ? 'server' : id),
}));

const FULL = 'A piece of work can have 30 pages at most.';
const at = ({ files }: Pile) => files.map(({ id, studentId }) => `${id} ${studentId ?? 'waits'}`);
const words = ({ notes }: Pile) => notes.map(note => `${note.studentId}: ${note.words}`);
const full = fileReadFor(NO_FILES, file('big', { pages: 30 }), maple);

it('places a file only on a certain match', () => {
  const kinds = [certain(maple), match({ kind: 'close', studentIds: [maple] }), match({ kind: 'many' }), match()];
  expect(kinds.map(found => at(fileRead(NO_FILES, file('a'), found))[0])).toEqual([
    'a maple',
    'a waits',
    'a waits',
    'a waits',
  ]);
});

it('keeps a file that can’t be used off every student, with its reason (C11 F12)', () => {
  const refused = file('a', { pages: 0, refusal: 'Save it as a PDF first.' });
  const pile = fileRead(NO_FILES, refused, certain(maple));
  expect(at(pile)).toEqual(['a waits']);
  expect(at(fileMoved(pile, 'a', maple))).toEqual(['a waits']);
  const given = fileReadFor(NO_FILES, refused, maple);
  expect([at(given), words(given)]).toEqual([[], ['maple: Save it as a PDF first.']]);
  expect(words(filesGiven(given, maple))).toEqual([]);
});

it('holds 30 pages for a student: a certain file waits, a dropped one is said not to fit (C5 F16)', () => {
  const waits = fileRead(full, file('b'), certain(maple));
  expect(at(waits)).toEqual(['big maple', 'b waits']);
  expect(waits.files[1]?.note).toBe(FULL);
  const dropped = fileReadFor(full, file('b'), maple);
  expect([at(dropped), words(dropped)]).toEqual([['big maple'], [`maple: ${FULL}`]]);
});

it('moves a file after what the student has, and leaves it where there is no room (C8 C10)', () => {
  const two = fileReadFor(fileReadFor(NO_FILES, file('a'), maple), file('b'), ash);
  expect(at(fileMoved(two, 'a', ash))).toEqual(['b ash', 'a ash']);
  expect(fileMoved(two, 'a', maple)).toBe(two);
  const stays = fileMoved(fileReadFor(full, file('b'), ash), 'b', maple);
  expect([at(stays), words(stays)]).toEqual([['big maple', 'b ash'], [`maple: ${FULL}`]]);
  const still = fileMoved(fileRead(full, file('b'), match()), 'b', maple);
  expect([at(still), still.files[1]?.note, words(still)]).toEqual([['big maple', 'b waits'], FULL, []]);
});

it('takes a file off, and what was said of that student with it', () => {
  const noted = fileReadFor(full, file('b'), maple);
  expect(filesOff(noted, ['big'])).toEqual(NO_FILES);
});

it('puts a file, or why it can’t be used, on the id the student has by the time it is read', () => {
  const first = toStudentId('first');
  expect(at(fileReadFor(NO_FILES, file('a'), first))).toEqual(['a server']);
  const refused = file('a', { pages: 0, refusal: 'Save it as a PDF first.' });
  expect(words(fileReadFor(NO_FILES, refused, first))).toEqual(['server: Save it as a PDF first.']);
});

it('follows a new student to the id the server gives', () => {
  const pile = fileRead(fileReadFor(full, file('b'), maple), file('c'), match({ kind: 'close', studentIds: [maple] }));
  const named = studentNamed(pile, 'maple', 'server');
  expect(at(named)).toEqual(['big server', 'c waits']);
  expect(named.files[1]?.match?.studentIds).toEqual(['server']);
  expect(words(named)).toEqual([`server: ${FULL}`]);
});

it('keeps a piece of the scan that doesn’t fit its student with the waiting files (O4)', () => {
  const pile = pieceMatched(full, file('piece', { pages: 2 }), maple, 3);
  expect(at(pile)).toEqual(['big maple', 'piece waits']);
  expect(pile.files[1]).toMatchObject({ pages: 2, note: FULL });
});
