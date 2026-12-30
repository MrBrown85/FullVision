/**
 * KNOWN FAULTS, for the owner to settle: a student's own mark, lost when they are graded with others. Every line that says
 * KNOWN FAULT is what the app does, not what it should: it goes red the day that is fixed.
 * 1. Off: one who was marked alone and is Missing or Excused still has their mark when the work is given to a pair or
 *    group. Once the status is off, _copyGroupGradeTo (shared/data-scoring.ts) writes the others' grade over it, or
 *    nothing when they have none.
 * 2. On: two marked one by one, then made a pair, have different grades. Missing or Excused takes the student's own grade
 *    off as if it were the group's (_clearGroupCopy), and keeps no copy.
 * ⌘Z gives the mark back each time.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { act, cellOf, giveElsewhere, inClass, NONE, pair, pieceOf, saved, STUDENTS } from './helpers/marking.js';
import { TWO, work } from './helpers/marking.js';
import { typeStatus } from '../data-api/typed.ts';
import { redoLast, undoLast } from '../data-api/undo.ts';

/** Work marked for each alone, which is then given together. */
const alone = (...scores) => work({ marks: [0, 1, 2, 3].map(i => ({ ...TWO, score: scores[i] ?? null })) });
const giveTogether = (cid, ...who) =>
  saveAssessments(
    cid,
    _cache.assessments[cid].map(a => ({
      ...a,
      ...(who.length > 2 ? { collaboration: 'group', groups: [who] } : { collaboration: 'pair', pairs: [who] }),
    })),
  );
const scoresOf = cid =>
  saved(cid)
    .scores.slice(0, 3)
    .map(rows => rows.map(row => JSON.parse(row)[2]));

const TWOS = [2, 2];
const FOURS = [4, 4];

describe.each([['excused'], ['missing']])('A mark of their own, under %s, on work given together since', status => {
  it.each([
    ['a pair, and the partner has no grade', [3], ['s0', 's1'], [[], [], []]],
    ['a pair, and the partner has a 4', [3, 4], ['s0', 's1'], [FOURS, FOURS, []]],
    ['a group of three, and the others have no grade', [3], STUDENTS.slice(0, 3), [[], [], []]],
    ['a group of three, and the others have a 4', [3, 4, 4], STUDENTS.slice(0, 3), [FOURS, FOURS, FOURS]],
  ])('in %s', (_, scores, who, gone) => {
    inClass([alone(...scores)], cid => {
      typeStatus(cellOf(cid), status);
      giveTogether(cid, ...who);
      const had = saved(cid);
      expect(scoresOf(cid)[0]).toEqual([3, 3]);
      typeStatus(cellOf(cid), null);
      expect(scoresOf(cid), 'KNOWN FAULT off: their own 3 is lost').toEqual(gone);
      undoLast(cid);
      expect(saved(cid), 'undo gives back the 3 and the status').toEqual(had);
      redoLast(cid);
      expect(scoresOf(cid), 'KNOWN FAULT off: Redo loses it again').toEqual(gone);
      undoLast(cid);
      expect(saved(cid)).toEqual(had);
    });
  });

  it('with everyone out, comes back whole by ⌘Z, and the grade set aside stays', () => {
    inClass([alone(3, 4, 4)], cid => {
      typeStatus(cellOf(cid), status);
      giveTogether(cid, 's0', 's1', 's2');
      for (const sid of ['s1', 's2']) typeStatus(cellOf(cid, sid), status);
      const read = () => [saved(cid), pieceOf(cid, 'a0').groupGradeAside];
      const had = structuredClone(read());
      expect([scoresOf(cid), Object.keys(had[1])]).toEqual([[[3, 3], [], []], ['s2']]);
      typeStatus(cellOf(cid), null);
      expect(scoresOf(cid)).toEqual([[3, 3], [], []]); // nobody's grade to write over it
      undoLast(cid);
      expect(read()).toEqual(had);
    });
  });

  it('is not put back by ⌘Z over a grade the pair was given since', () => {
    inClass([alone(3, 4)], cid => {
      typeStatus(cellOf(cid), status);
      giveTogether(cid, 's0', 's1');
      typeStatus(cellOf(cid), null);
      giveElsewhere(cid, { sid: 's1', level: 1 });
      const now = saved(cid);
      expect(undoLast(cid)).toBe(null);
      expect(saved(cid)).toEqual(now);
    });
  });

  it('is lost when the status goes on, for partners marked apart before they were a pair', () => {
    inClass([alone(3, 4)], cid => {
      giveTogether(cid, 's0', 's1');
      const had = saved(cid);
      typeStatus(cellOf(cid), status);
      expect(scoresOf(cid), 'KNOWN FAULT on: their own 3 is lost').toEqual([[], FOURS, []]);
      undoLast(cid);
      expect(saved(cid), 'undo gives it back').toEqual(had);
      typeStatus(cellOf(cid), status);
      typeStatus(cellOf(cid), null);
      expect(scoresOf(cid), 'KNOWN FAULT on: off by hand gives the partner’s').toEqual([FOURS, FOURS, []]);
    });
  });

  it('is lost after Back to Group Grade under it, for one graded separately', () => {
    inClass([pair()], cid => {
      Grader.gradeSeparately(cid, 'a0', 's0');
      for (const row of [0, 1]) giveElsewhere(cid, { row, level: 3 });
      typeStatus(cellOf(cid), status);
      Grader.backToGroupGrade(cid, 'a0', 's0');
      const had = saved(cid);
      expect(scoresOf(cid)).toEqual([[3, 3], TWOS, TWOS]);
      typeStatus(cellOf(cid), null);
      expect(scoresOf(cid), 'KNOWN FAULT off: their own 3 is lost').toEqual([TWOS, TWOS, TWOS]);
      undoLast(cid);
      expect(saved(cid), 'undo gives it back').toEqual(had);
    });
  });
});

it.each([['points'], ['rubric'], ['complete']])('A mark of their own under Excused is lost on %s work too', kind => {
  inClass([work({ kind, marks: [{ ...TWO, score: 3 }, NONE, NONE, NONE] })], cid => {
    typeStatus(cellOf(cid), 'excused');
    giveTogether(cid, 's0', 's1');
    const had = saved(cid);
    expect(had.scores[0]).toHaveLength(2);
    typeStatus(cellOf(cid), null);
    expect(saved(cid).scores[0], 'KNOWN FAULT off').toEqual([]);
    undoLast(cid);
    expect(saved(cid)).toEqual(had);
  });
});

it('⌘Z gives back a mark under Excused though the pair’s grade is set aside', () => {
  const marks = [{ ...TWO, score: 1 }, { ...TWO, score: 1, status: 'EXC' }, NONE, NONE];
  inClass([work({ tagIds: [], date: '', together: 2, marks })], cid => {
    act(cid, 'cell', { line: 'excused' });
    const had = saved(cid);
    act(cid, 'status', { sid: 's1', line: 'late' });
    act(cid, 'undo');
    expect(saved(cid)).toEqual(had);
    expect(scoresOf(cid)).toEqual([[], [1], []]);
  });
});
