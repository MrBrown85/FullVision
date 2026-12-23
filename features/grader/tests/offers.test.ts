import { expect, it } from 'vitest';
import type { GradeUnit } from '../../../data-api/groups.ts';
import type { KeptComment } from '../../../data-api/keptComments.ts';
import type { MarkingLevel } from '../../../data-api/marking.ts';
import type { Student } from '../../../data-api/students.ts';
import type { OfferDoor } from '../model/offers.ts';
import { bankAdded, bankAt, withOffer, sameAs, tooLong } from '../model/offers.ts';
import { ana, ben, cell, cy, group, madeDoor, madeMarked, madeMarking, ROW, single } from './made.ts';

/** What `open` is offered when each of the class has these comments. */
function offered(open: Student, comments: Readonly<Record<string, string>>, units: readonly GradeUnit[] | null = null) {
  const door = madeDoor({
    readGradeUnits: () => units,
    readMarked: (_class, id) =>
      madeMarked({ comments: { [ROW]: { comment: comments[id] ?? '', wentBeyond: 'Not this.', own: 'Nor this.' } } }),
  });
  return sameAs({ ...cell, studentId: open.id }, ROW, door).map(({ who, text }) => `${who}: ${text}`);
}

it('offers what others were given on the criterion, those above first and nearest first, each once (N13)', () => {
  const comments = { ana: 'Name a source.', ben: 'Add a date.', cy: 'Say why.' };
  expect(offered(cy, comments)).toEqual(['Ben: Add a date.', 'Ana: Name a source.']);
  expect(offered(ben, comments)).toEqual(['Ana: Name a source.', 'Cy: Say why.']);
  expect(offered(ben, { ana: 'Say why.', cy: 'Say why.' })).toEqual(['Ana: Say why.']);
  expect(offered(ben, { ben: 'Add a date.' })).toEqual([]);
});

it('changes the name to this student’s, and only the whole name (N13, decision 8)', () => {
  expect(offered(ben, { ana: 'Ana, add Ana’s date to the Analysis.' })).toEqual([
    'Ana: Ben, add Ben’s date to the Analysis.',
  ]);
  // The same words, once each says Ben.
  expect(offered(ben, { ana: 'Good, Ana.', cy: 'Good, Cy.' })).toEqual(['Ana: Good, Ben.']);
});

it('offers a group’s comment once under its name, and to or from a group none with a name in it (N13)', () => {
  const units = [group('Group 1', ana, ben), single(cy)];
  expect(offered(cy, { ana: 'Say why.', ben: 'Say why.' }, units)).toEqual(['Group 1: Say why.']);
  expect(offered(cy, { ana: 'Ben led this.' }, units)).toEqual([]);
  expect(offered(ben, { ana: 'Their own.', cy: 'Say why.' }, units)).toEqual(['Cy: Say why.']);
  expect(offered(ben, { cy: 'Cy, say why.' }, units)).toEqual([]);
});

const AXES = 'Label both axes.';
const UNITS = '[Name], your units are right.';
const TWO = 'You changed two variables.';
const KEPT: readonly KeptComment[] = [
  { level: 3, words: AXES, count: 0 },
  { level: 3, words: UNITS, count: 6 },
  { level: 2, words: 'Name the variable.', count: 0 },
  { level: 4, words: TWO, count: 0 },
];

/** The bank of a criterion with these kept, for Ben, at this level (0 for none). */
const bankDoor = (picked = 3, kept = KEPT, more: Parameters<typeof madeDoor>[0] = {}) =>
  madeDoor({
    readKeptComments: () => kept,
    readMarked: () => madeMarked({ keys: picked ? { [ROW]: picked } : {} }),
    ...more,
  });
const bank = (typed = '', door = bankDoor()) => bankAt(cell, ROW, typed, door);
const drawn = (typed = '', door = bankDoor()) =>
  bank(typed, door)?.offers.map(({ text, count }) => `${text} ${count}`.trim());

it('offers three kept at the level picked, or at any with none, the most used first, with the name filled in (N15 N16)', () => {
  expect(drawn()).toEqual(['Ben, your units are right. 6×', AXES]);
  expect(drawn('', bankDoor(0))).toEqual(['Ben, your units are right. 6×', AXES, 'Name the variable.']);
  expect(drawn('', bankDoor(1))).toEqual([]);
  expect(bank('', madeDoor())).toBe(null);
});

it('narrows to those with the words being typed, at any level, whatever their capitals (N17)', () => {
  expect(drawn('TWO var')).toEqual([TWO]);
  expect(drawn('Ben, your units are right. two var')).toEqual([TWO]);
  expect(drawn('Ben, your units are right.')).toEqual([]);
});

it('puts an offer in place of the words that found it, or after what is written (N19)', () => {
  const typed = 'Ben, your units are right. two var';
  expect(withOffer('', '', TWO)).toBe(TWO);
  expect(withOffer(typed, bank(typed)?.found ?? '', TWO)).toBe(`Ben, your units are right. ${TWO}`);
  expect(withOffer(typed, '', TWO)).toBe(`${typed} ${TWO}`);
  expect(withOffer('axes, and more', 'axes', AXES)).toBe(`${AXES}, and more`);
});

it('refuses an offer that takes a criterion’s comment past 500 characters (N24)', () => {
  expect(tooLong(ROW, 'a'.repeat(500))).toBe(null);
  expect(tooLong(ROW, 'a'.repeat(501))?.words).toBe('Not added. A comment holds 500 characters.');
  expect(tooLong(null, 'a'.repeat(501))).toBe(null);
});

it('opens every one by level, the level picked first, each comment once (N22)', () => {
  const twice = [...KEPT, { level: 4, words: AXES, count: 2 }];
  const levels = (picked: number, kept = KEPT) =>
    bank('', bankDoor(picked, kept))?.levels.map(({ name, offers }) => [name, ...offers.map(({ text }) => text)]);
  expect(levels(4)).toEqual([
    ['Extending', TWO],
    ['Developing', 'Name the variable.'],
    ['Proficient', 'Ben, your units are right.', AXES],
  ]);
  expect(levels(4, twice)?.[0]).toEqual(['Extending', AXES, TWO]);
  expect(levels(4, twice)?.[2]).toEqual(['Proficient', 'Ben, your units are right.']);
});

/** What Add to Bank keeps: the level's key, and the words. */
function kept(typed: string, door = bankDoor(), row: typeof ROW | null = ROW) {
  const list: unknown[] = [];
  const keepComment: OfferDoor['keepComment'] = (_class, _work, _row, level, words) => {
    list.push([level, words]);
    return true;
  };
  bankAdded(cell, row, typed, { ...door, keepComment });
  return list;
}

it('keeps only the new words, of 3 letters or more, with a blank for the name (N20)', () => {
  expect(kept('Ben, your units are right. Ben, show your work')).toEqual([[3, '[Name], show your work']]);
  expect(bank('Show your work')?.canAdd).toBe(true);
  expect(kept('ab')).toEqual([]);
  expect(kept('axes')).toEqual([]); // one kept has these words
  expect(kept('Ben, your units are right.')).toEqual([]);
  expect(bank('Ben, your units are right.')?.isKept).toBe(true);
  expect(bank('Show your work')?.isKept).toBe(false);
});

const PROFICIENT: MarkingLevel = {
  key: 3,
  name: 'Proficient',
  short: '',
  level: 3,
  plusMinus: 0,
  countsAs: 'Proficient',
  takesMinus: false,
  takesPlus: false,
};

it('keeps it at the level picked, or at the rubric’s own Proficient with none (N21)', () => {
  expect(kept('Show your work', bankDoor(4))).toEqual([[4, 'Show your work']]);
  expect(kept('Show your work', bankDoor(0))).toEqual([[3, 'Show your work']]);
  const own = [
    { ...PROFICIENT, level: 2 as const },
    { ...PROFICIENT, key: 5, plusMinus: 1 as const },
    { ...PROFICIENT, key: 4 },
  ];
  const door = bankDoor(0, KEPT, { readMarking: () => madeMarking({ hasOwnLevels: true, levels: own }) });
  expect(kept('Show your work', door)).toEqual([[4, 'Show your work']]);
});

it('says when the bank is full, and keeps no words it would have to cut (N24)', () => {
  const full = bankDoor(3, KEPT, { keepComment: () => false });
  expect(bankAdded(cell, ROW, 'Show your work', full)?.words).toBe('Not kept. The Bank holds 40 comments here.');
  expect(bankAdded(cell, null, 'a'.repeat(501), bankDoor())?.words).toBe('Not added. A comment holds 500 characters.');
});

it('gives the Overall Comment the rubric’s own, with no levels (N23)', () => {
  const door = bankDoor(3, [{ level: 0, words: '[Name], a careful lab.', count: 1 }]);
  const offers = [{ text: 'Ben, a careful lab.', count: '1×' }];
  expect(bankAt(cell, null, '', door)).toMatchObject({ offers, levels: [{ name: '', offers }] });
  expect(kept('Ben, show your work', door, null)).toMatchObject([[expect.any(Number), '[Name], show your work']]);
});

it('offers a group none with a blank for a name, and keeps none that names a member (N16 N20, decision 9)', () => {
  const door = bankDoor(3, KEPT, { readGradeUnits: () => [group('Group 1', ana, ben), single(cy)] });
  expect(drawn('', door)).toEqual([AXES]);
  expect(
    bank('', door)
      ?.levels.flatMap(({ offers }) => offers)
      .map(({ text }) => text),
  ).not.toContain(UNITS);
  expect(kept('Ana led this', door)).toEqual([]);
  expect(kept('Analysis next', door)).toEqual([[3, 'Analysis next']]);
});
