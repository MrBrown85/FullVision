import { expect, it } from 'vitest';
import { bankAt, sameAs } from '../model/offers.ts';
import { ana, ben, cell, cy, madeDoor, madeMarked, ROW } from './made.ts';

const [ava, benjamin, jose] = [
  { ...ana, shortName: 'Ava', firstName: 'Ava', lastName: 'Lee' },
  { ...ben, shortName: 'Ben', firstName: 'Benjamin', lastName: 'Ng' },
  { ...cy, shortName: 'José', firstName: 'José', lastName: "O'Neil" },
];

/** What was written for Ben, what Ava is offered of it, and what Add to Bank keeps of it on Ben's: null for nothing. The
    owner is still to say whether to offer such words as today's does: these are the only answers that would change. */
const TABLE: readonly (readonly [written: string, offered: string | null, isKept: boolean])[] = [
  ['Add a date.', 'Add a date.', true],
  ['Ben, add a date.', 'Ava, add a date.', true],
  ['Ben’s dates, by Ben.', 'Ava’s dates, by Ava.', true],
  ['Benefit and Bent are words.', 'Benefit and Bent are words.', true],
  // Another of his names, or his own in other capitals.
  ['Benjamin, add a date.', null, false],
  ['BEN, add a date.', null, false],
  ['ben, add a date.', null, false],
  ['Ben Ng, add a date.', null, false],
  // Someone else.
  ['Work with José next time.', null, false],
  ['Work with Jose\u0301 next time.', null, false],
  ['Ask O’Neil for the scale.', null, false],
  ['Ben, thank Ava for her help.', null, false],
];

it.each(TABLE)('%s', (written, offered, isKept) => {
  const readStudents = () => [ava, benjamin, jose];
  const comment = { comment: written, wentBeyond: '', own: '' };
  const readMarked = (_class: unknown, id: unknown) =>
    madeMarked({ comments: id === benjamin.id ? { [ROW]: comment } : {} });
  const door = madeDoor({ readStudents, readMarked, readKeptComments: () => [] });
  expect(sameAs({ ...cell, studentId: ava.id }, ROW, door).map(({ text }) => text)).toEqual(offered ? [offered] : []);
  expect(bankAt(cell, ROW, written, door)?.canAdd).toBe(isKept);
});
