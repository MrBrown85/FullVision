/**
 * Undo in the gradebook (data-api/undo.ts), one student's marks at a time: each a run that once lost or changed a mark,
 * found by comparing thousands of made-up runs with the gradebook before this one. What it leaves is written out here.
 * Marks a pair or a group shares: tests/gradebook-odd-marks.test.js.
 */
import './setup.js';
import { expect, it } from 'vitest';
import { act, after, cellOf, giveElsewhere, inClass, NONE, pieceOf, saved, TWO, work } from './helpers/marking.js';
import { typeStatus } from '../data-api/typed.ts';
import { undoLast } from '../data-api/undo.ts';

const levels = cid => getScores(cid).s0.map(({ tagId, score }) => [tagId, score]);

it('⌘Z leaves both levels when the work is Missing by then', () => {
  const steps = [{ does: 'key', key: '3' }, { does: 'cell', line: 'missing' }, { does: 'undo' }];
  expect(after([work()], steps, levels)).toEqual([
    ['T1', 3],
    ['T2', 2],
  ]);
});

it('⌘Z takes back one competency’s level though another on the work has changed since (J3)', () => {
  inClass([work()], cid => {
    act(cid, 'key', { key: '3' });
    giveElsewhere(cid, { row: 1, level: 4 });
    act(cid, 'undo');
    expect(Object.fromEntries(levels(cid))).toEqual({ T1: 2, T2: 4 });
    // Its own level changed since: the newer one stays.
    act(cid, 'key', { key: '3' });
    giveElsewhere(cid, { row: 0, level: 1 });
    act(cid, 'undo');
    expect(Object.fromEntries(levels(cid))).toEqual({ T1: 1, T2: 4 });
  });
});

it.each([
  { does: 'key', key: '0' },
  { does: 'cell', line: 'clear' },
])('⌘Z leaves a comment on the one row it was on (%o)', step => {
  const said = work({ kind: 'points', maxPoints: 10, marks: [{ ...TWO, note: 'Say more.' }, TWO, TWO, TWO] });
  const read = cid =>
    getScores(cid)
      .s0.map(({ tagId, score, note }) => [tagId, score, note])
      .sort();
  expect(after([said], [step, { does: 'undo' }], read)).toEqual([
    ['T1', 2, 'Say more.'],
    ['T2', 2, ''],
  ]);
});

it('⌘Z of Clear Score puts back one criterion though the other was scored since', () => {
  const steps = [
    { does: 'key', key: '1' },
    { does: 'cell', line: 'clear' },
    { does: 'elsewhere', row: 1, level: 1 },
    { does: 'undo' },
  ];
  const read = cid =>
    levels(cid)
      .filter(([, score]) => score)
      .sort();
  expect(after([work({ kind: 'rubric', marks: [NONE, NONE, NONE, NONE] })], steps, read)).toEqual([
    ['C1', 1],
    ['C2', 1],
  ]);
});

it('⌘Z gives back a cleared Incomplete though its comment has changed since', () => {
  const incomplete = { ...TWO, score: 0, note: 'Say more.' };
  inClass([work({ kind: 'complete', tagIds: [], marks: [incomplete, NONE, NONE, NONE] })], cid => {
    act(cid, 'key', { key: '0' });
    Grader.setOverallComment(cid, 's0', 'a0', 'Better.'); // as another device leaves it
    const row = () => saved(cid).scores[0].map(each => [JSON.parse(each)[2], JSON.parse(each)[6]]);
    expect(row()).toEqual([[null, 'Better.']]);
    act(cid, 'undo');
    expect(row()).toEqual([[0, 'Better.']]);
  });
});

it('⌘Z puts back the day of a comment’s row, though its score was cleared before', () => {
  const said = work({ date: '', marks: [{ ...TWO, note: 'Say more.' }, TWO, TWO, TWO] });
  const steps = [{ does: 'key', key: 'Backspace' }, { does: 'cell', line: 'clear' }, { does: 'undo' }];
  const read = cid =>
    getScores(cid)
      .s0.map(({ tagId, date }) => [tagId, date])
      .sort();
  expect(after([said], steps, read)).toEqual([
    ['T1', '2026-10-01'],
    ['T2', '2026-10-01'],
  ]);
});

it('a level typed in Competencies on work with no date keeps the day the score had', () => {
  const later = work({ date: '2026-11-05', marks: [{ ...TWO, score: 4 }, TWO, TWO, TWO] });
  const read = cid => [getScores(cid).s0[0].score, getScores(cid).s0[0].date, getOverallProficiency(cid, 's0')];
  const pieces = [work({ date: '' }), later];
  expect(after(pieces, [{ does: 'key', key: '1' }], read, { calcMethod: 'mostRecent' })).toEqual([1, '2026-10-01', 4]);
});

it.each(['-0.001', '20.004'])('%s typed for work out of 10 is past the limit, however it rounds', text => {
  const outOf10 = work({ kind: 'points', maxPoints: 10 });
  const read = cid => getPointsScore(cid, 's0', 'a0');
  expect(after([outOf10], [{ does: 'type', key: '2', text }], read)).toBe(2);
  // One inside the limit is saved.
  expect(after([outOf10], [{ does: 'type', key: '2', text: '7.5' }], read)).toBe(7.5);
});

/* A pair's Missing, and the day of the mark under it. */
it('⌘Z of Missing gives back the day of the mark, though the partner’s same grade has another', () => {
  const marks = [{ ...TWO, score: 3, day: '2026-11-05' }, { ...TWO, score: 3 }, TWO, TWO];
  const before = work({ date: '2026-10-15', marks: [{ ...TWO, score: 1 }, TWO, TWO, TWO] });
  const read = cid => [
    getScores(cid)
      .s0.map(({ score, date }) => [score, date])
      .sort(),
    getOverallProficiency(cid, 's0'),
  ];
  const mark = cid => {
    const had = read(cid);
    expect(had[1]).toBe(3);
    typeStatus(cellOf(cid), 'missing');
    undoLast(cid);
    expect(read(cid)).toEqual(had);
  };
  inClass([work({ date: '', together: 2, marks, isOwn: true }), before], mark, { calcMethod: 'mostRecent' });
});

/* A pair with the same 1, given on different days: s0's is under Missing, and s1's is dated November 5. */
const twoDays = work({
  tagIds: [],
  date: '',
  together: 2,
  marks: [{ ...TWO, score: 1, status: 'NS' }, { ...TWO, day: '2026-11-05' }, NONE, NONE],
});
const daysOf = (cid, sid) => getScores(cid)[sid].map(({ score, date }) => [score, date]);
const MISSING_THEN_BACK = [
  { does: 'status', sid: 's1', line: 'missing' },
  { does: 'cell', line: 'missing' },
];

it('⌘Z of Missing gives back the mark’s own day though the partner is back since', () => {
  const found = after([twoDays], [...MISSING_THEN_BACK, { does: 'undo' }], cid => daysOf(cid, 's1'));
  expect(found).toEqual([[1, '2026-11-05']]);
});

it('⌘Z of Missing leaves a score the partner was given since its newer day', () => {
  const steps = [...MISSING_THEN_BACK, { does: 'elsewhere', level: 3 }, { does: 'undo' }];
  const [partners, own] = after([twoDays], steps, cid => [daysOf(cid, 's1'), daysOf(cid, 's0')]);
  expect(partners).toEqual(own); // the partner's 3, and its day
  expect(partners).toEqual([[3, expect.not.stringMatching('2026-11-05')]]);
});

it('⌘Z after the grade a student has, which only splits their partner off, leaves the mark before it', () => {
  const marks = [{ ...TWO, score: 1 }, TWO, TWO, TWO];
  const steps = [{ does: 'key', sid: 's3', key: '4' }, { does: 'key', key: '1' }, { does: 'undo' }];
  const read = cid => [getScores(cid).s3[0].score, pieceOf(cid, 'a0').gradedSeparately];
  expect(after([work({ together: 2, isOwn: true, marks })], steps, read)).toEqual([4, ['s1']]);
});
