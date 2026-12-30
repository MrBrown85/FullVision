/**
 * Entering and undoing marks that a pair or a group shares (data-api/undo.ts, shared/data-scoring.ts): each a run that
 * once lost or changed a mark. What is left is written out here. One student's own: tests/marking-undo.test.js, and
 * their own mark lost when they are graded with others: tests/own-mark-lost.test.js.
 */
import './setup.js';
import { expect, it } from 'vitest';
import { act, after, both, cellOf, giveElsewhere, inClass, NONE, pair, pieceOf } from './helpers/marking.js';
import { rowIdOf, saved, TWO, whole, work } from './helpers/marking.js';
import { readCellShown } from '../data-api/grades.ts';
import { typeLevel, typeStatus } from '../data-api/typed.ts';
import { redoLast, undoLast } from '../data-api/undo.ts';
import { keyPressed } from '../features/gradebook/model/act.ts';

const sorted = cid => both(cid).map(scores => scores.sort());

it('Clear Score on one of a pair clears both, so the next key can’t part them', () => {
  const said = { ...pair(), marks: [{ ...TWO, note: 'Say more.' }, TWO, TWO, TWO] };
  expect(after([said], [{ does: 'cell', line: 'clear' }], both)).toEqual([[], []]);
});

it('Clear Score clears both of a pair after ⌘Z took Missing off, with the Overall Comment on one row or on both', () => {
  const out = { ...TWO, note: 'Say more.', status: 'NS' };
  const said = work({ together: 2, isOwn: true, marks: [TWO, out, TWO, TWO] });
  const steps = [
    { does: 'status', line: 'missing' },
    { does: 'cell', sid: 's1', line: 'missing' },
    { does: 'undo' },
    { does: 'cell', line: 'clear' },
  ];
  const read = cid => [both(cid), _cache.assessments[cid][0].gradedSeparately ?? []];
  const notes = cid => ['s0', 's1'].map(sid => getScores(cid)[sid].filter(({ note }) => note).length);
  expect(after([said], steps.slice(0, 3), notes)).toEqual([2, 1]);
  // Colin, Dec 25 2026: clearing a score a group shares clears it for the whole group.
  expect(after([said], steps, read)).toEqual([[[], []], []]);
});

it('Clear Score leaves a partner whose Overall Comment is another their own grade', () => {
  const marks = [{ ...TWO, note: 'Good.' }, { ...TWO, note: 'Say more.' }, TWO, TWO];
  const said = work({ together: 2, isOwn: true, marks });
  expect(after([said], [{ does: 'cell', line: 'clear' }], both)).toEqual([[], [2, 2]]);
});

it('⌘Z gives the pair’s grade to a partner who was Missing when it was cleared, and no longer is', () => {
  const steps = [{ does: 'cell', line: 'clear' }, { does: 'cell', sid: 's1', line: 'late' }, { does: 'undo' }];
  expect(after([pair(null, 'NS')], steps, sorted)).toEqual([
    [2, 2],
    [2, 2],
  ]);
});

it.each(['missing', 'excused'])('⌘Z still works once the partner is %s, and gives them no score', line => {
  const steps = [{ does: 'cell', line: 'clear' }, { does: 'cell', sid: 's1', line }, { does: 'undo' }];
  expect(after([pair()], steps, both)).toEqual([[2, 2], []]);
  expect(after([pair()], [{ does: 'key', key: '4' }, ...steps.slice(1)], both)).toEqual([[2, 2], []]);
});

/* Missing on s0 in the Grader, then on s1, and ⌘Z: with everyone out, the pair's grade is set aside. */
const OUT = { does: 'status', line: 'missing' };
const PARTNER_OUT = { does: 'cell', sid: 's1', line: 'missing' };

it('⌘Z of Missing, with the partner Missing too, leaves no copy of a grade that is then cleared', () => {
  const steps = [OUT, PARTNER_OUT, { does: 'undo' }, { does: 'cell', line: 'clear' }, PARTNER_OUT];
  expect(after([pair()], steps, both)).toEqual([[], []]);
});

it('⌘Z of Missing, with the partner Missing too, gives the newer grade the partner had', () => {
  const steps = [OUT, { does: 'elsewhere', sid: 's1', level: 4 }, PARTNER_OUT, { does: 'undo' }, PARTNER_OUT];
  const [scores, aside] = after([pair()], steps, cid => [sorted(cid), pieceOf(cid, 'a0').groupGradeAside]);
  expect(scores).toEqual([
    [2, 4],
    [2, 4],
  ]);
  expect(aside).toBe(undefined);
});

it('KNOWN DIFFERENCE: ⌘Z files the pair’s grade set aside under the other partner, as it is by hand', () => {
  inClass([pair()], cid => {
    for (const sid of ['s0', 's1']) typeStatus(cellOf(cid, sid), 'missing');
    const under = () => Object.keys(pieceOf(cid, 'a0').groupGradeAside ?? {});
    const had = whole(cid);
    expect(under()).toEqual(['s1']);
    typeStatus(cellOf(cid), null);
    expect(under()).toEqual([]);
    undoLast(cid);
    expect(under()).toEqual(['s0']);
    expect(whole(cid), 'the same grade, for the same pair').toEqual(had);
    expect(had.aside[0]).toMatchObject([{ of: ['s0', 's1'], grade: { entries: [{ score: 2 }, { score: 2 }] } }]);
  });
});

it('⌘Z puts the comment under Missing back on the one row it was on, not on both', () => {
  const own = { ...TWO, status: 'NS', note: 'Say more.' };
  inClass([work({ together: 2, isOwn: true, marks: [{ ...TWO, score: 1 }, own, NONE, NONE] })], cid => {
    const had = saved(cid);
    typeStatus(cellOf(cid, 's1'), null);
    undoLast(cid);
    expect(saved(cid)).toEqual(had);
  });
});

it('Redo takes Missing off as the first time did, with the rest of the group Missing since', () => {
  inClass([work({ together: 3, marks: [{ ...TWO, status: 'NS' }, NONE, NONE, NONE] })], cid => {
    typeLevel(cellOf(cid, 's1'), null); // the group's score, cleared
    const first = saved(cid);
    typeStatus(cellOf(cid), null);
    const off = saved(cid);
    for (const sid of ['s1', 's2']) setAssignmentStatus(cid, sid, 'a0', 'NS');
    expect(off.scores[0]).toEqual([]); // the group has no grade
    undoLast(cid);
    expect(saved(cid).scores[0]).toEqual(first.scores[0]);
    redoLast(cid);
    expect(saved(cid).scores[0]).toEqual([]);
    undoLast(cid);
    expect(saved(cid).scores[0]).toEqual(first.scores[0]);
  });
});

it('Redo of the same score typed again leaves a newer one, though typing it split the student off', () => {
  const marks = [{ ...TWO, score: 1 }, TWO, TWO, TWO];
  inClass([work({ together: 2, isOwn: true, marks })], cid => {
    keyPressed('competencies', cellOf(cid, 's1'), rowIdOf(cid, 'a0', 0), '2');
    giveElsewhere(cid, { sid: 's1', level: 4 });
    undoLast(cid);
    redoLast(cid);
    expect(both(cid)[1][0]).toBe(4);
  });
});

it('⌘Z of Missing leaves blank a partner who was blank, though the pair’s grade is set aside', () => {
  inClass([work({ together: 2, isOwn: true, marks: [NONE, TWO, TWO, TWO] })], cid => {
    typeStatus(cellOf(cid, 's1'), 'missing');
    expect(both(cid)).toEqual([[], []]);
    typeStatus(cellOf(cid), 'missing');
    undoLast(cid);
    expect(both(cid)).toEqual([[], []]);
    undoLast(cid);
    expect(both(cid)).toEqual([[], [2, 2]]);
  });
});

it.each([
  [2, 'proficiency'],
  [4, 'proficiency'],
  [2, 'points'],
])('⌘Z leaves a partner’s own grade theirs, through Excused and back (%i together, %s)', (together, kind) => {
  const marks = [{ ...TWO, score: 3 }, { ...TWO, note: 'Mine.' }, TWO, TWO];
  const steps = [
    { does: 'key', key: '4' },
    { does: 'cell', sid: 's1', line: 'excused' },
    { does: 'undo' },
    { does: 'cell', sid: 's1', line: 'excused' },
  ];
  const read = cid => [
    getScores(cid).s1.map(({ score, note }) => [score, note]),
    pieceOf(cid, 'a0').gradedSeparately,
    getAssignmentStatus(cid, 's1', 'a0'),
  ];
  const rows = [
    [2, 'Mine.'],
    [2, ''],
  ];
  expect(after([work({ kind, together, isOwn: true, marks })], steps, read)).toEqual([rows, ['s1'], null]);
});

it('⌘Z after a Redo that only splits the partner off leaves the mark before it', () => {
  inClass([work({ together: 2, isOwn: true, marks: [{ ...TWO, score: 1 }, TWO, TWO, TWO] })], cid => {
    act(cid, 'key', { sid: 's3', key: '4' });
    act(cid, 'key', { key: '1' });
    undoLast(cid);
    redoLast(cid);
    undoLast(cid);
    expect([getScores(cid).s3[0].score, pieceOf(cid, 'a0').gradedSeparately]).toEqual([4, ['s1']]);
  });
});

it('⌘Z of a cleared group score gives a member who was scored alone their row back', () => {
  const alone = work({ tagIds: [], together: 3, isOwn: true, marks: [TWO, NONE, NONE, NONE] });
  const steps = [{ does: 'elsewhere', sid: 's1', level: 2 }, { does: 'key', key: '0' }, { does: 'undo' }];
  const found = after([alone], steps, cid => saved(cid).scores);
  const row = JSON.stringify(['a0', UNLINKED_TAG_ID, 2, 0, '2026-10-01', 'formative', '']);
  expect(found).toEqual([[row], [row], [row], []]);
});

it('Excused stands alone for one graded separately, with no S', () => {
  inClass([pair(null, 'EXC')], cid => {
    Grader.gradeSeparately(cid, 'a0', 's1');
    expect(readCellShown(cid, 's1', 'a0')).toMatchObject({ separate: true, text: 'EXC' });
    const cells = ['s0', 's1', 's2', 's3'].map(sid => readCellShown(cid, sid, 'a0'));
    expect(cells.map(({ lines, separate, late }) => [lines.join(''), separate, late])).toEqual([
      ['2.0', false, false],
      ['EXC', true, false],
      ['2.0', false, false],
      ['2.0', false, false],
    ]);
  });
});
