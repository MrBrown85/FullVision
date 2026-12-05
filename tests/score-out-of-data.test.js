/**
 * A points score's own total in the data layer (score.out_of,
 * migrations/2026120502_score_out_of.sql; shared/score-own-total.js): it is
 * kept on every entry of the score, a typed score keeps it, it goes to
 * upsert_score as p_out_of when the score has one, or as 0 to take the server's off
 * (null keeps it, so a call without it is what the released app sends), and it comes back from the class bundle,
 * get_gradebook and get_assessment_detail, and through Undo.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('setPointsScore keeps the own total on every entry of the score', () => {
  const CID = 'own-total-local';
  const entries = () => (getScores(CID).s1 || []).filter(e => e.assessmentId === 'a1');
  beforeEach(() => {
    localStorage.clear();
    saveAssessments(CID, [
      {
        id: 'a1',
        title: 'Quiz',
        date: '2026-10-01',
        type: 'summative',
        scoreMode: 'points',
        maxPoints: 10,
        tagIds: ['t1', 't2'],
      },
    ]);
    saveScores(CID, {});
  });

  it('sets it with the score, on each competency’s entry', () => {
    setPointsScore(CID, 's1', 'a1', 8, 9);
    expect(entries().map(e => [e.tagId, e.score, e.outOf])).toEqual([
      ['t1', 8, 9],
      ['t2', 8, 9],
    ]);
  });

  it('a score typed without one keeps it; null puts the piece’s total back', () => {
    setPointsScore(CID, 's1', 'a1', 8, 9);
    setPointsScore(CID, 's1', 'a1', 7);
    expect(entries().map(e => [e.score, e.outOf])).toEqual([
      [7, 9],
      [7, 9],
    ]);
    setPointsScore(CID, 's1', 'a1', 7, null);
    expect(entries().map(e => [e.score, 'outOf' in e])).toEqual([
      [7, false],
      [7, false],
    ]);
  });

  it('saves a change of the own total alone', () => {
    setPointsScore(CID, 's1', 'a1', 8, 9);
    setPointsScore(CID, 's1', 'a1', 8, 8);
    expect(JSON.parse(localStorage.getItem('gb-scores-' + CID)).s1.map(e => e.outOf)).toEqual([8, 8]);
  });

  it('0, below 0 and text are no own total; clearing the score clears it', () => {
    setPointsScore(CID, 's1', 'a1', 8, 0);
    expect(entries().some(e => 'outOf' in e)).toBe(false);
    setPointsScore(CID, 's1', 'a1', 8, -2);
    expect(entries().some(e => 'outOf' in e)).toBe(false);
    setPointsScore(CID, 's1', 'a1', 8, 'x');
    expect(entries().some(e => 'outOf' in e)).toBe(false);
    setPointsScore(CID, 's1', 'a1', 8, 9);
    setPointsScore(CID, 's1', 'a1', null);
    expect(entries()).toEqual([]);
  });

  it('Undo puts the own total back with the score', () => {
    setPointsScore(CID, 's1', 'a1', 8, 9);
    const before = structuredClone(getScores(CID));
    setPointsScore(CID, 's1', 'a1', 8, null);
    const after = structuredClone(getScores(CID));
    restoreScoreCells(CID, before, after);
    expect(entries().map(e => [e.score, e.outOf])).toEqual([
      [8, 9],
      [8, 9],
    ]);
  });
});

describe('upsert_score and the reads', () => {
  const CID = '11111111-1111-1111-1111-111111111111';
  const ENR = '22222222-2222-2222-2222-222222222222';
  const AID = '88888888-8888-4888-8888-888888888888';
  const AID_LEVEL = '99999999-9999-4999-8999-999999999999';
  const TAG = '55555555-5555-5555-5555-555555555555';
  let originalGetSupabase;
  let originalUseSupabase;
  let calls;

  beforeEach(() => {
    originalGetSupabase = getSupabase;
    originalUseSupabase = _useSupabase;
    _useSupabase = true;
    _teacherId = 'teacher-uuid';
    localStorage.clear();
    calls = [];
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        calls.push({ name, payload });
        return Promise.resolve({ data: null, error: null });
      },
    });
    _cache.v2Gradebook = _cache.v2Gradebook || {};
    _cache.v2Gradebook[CID] = {
      assessments: [
        { id: AID, score_mode: 'points', max_points: 10, tag_ids: [TAG] },
        { id: AID_LEVEL, score_mode: 'proficiency', tag_ids: [] },
      ],
    };
  });
  afterEach(() => {
    globalThis.getSupabase = originalGetSupabase;
    _useSupabase = originalUseSupabase;
    delete _cache.v2Gradebook[CID];
    delete _cache.scores[CID];
  });

  const send = (prev, next) => {
    _cache.scores[CID] = next;
    persistScoreDiffToCanonical(CID, prev, next);
    return calls.filter(c => c.name === 'upsert_score').map(c => c.payload);
  };
  const row = (score, outOf) =>
    Object.assign({ assessmentId: AID, tagId: TAG, score, note: '' }, outOf ? { outOf } : {});

  it('sends p_out_of with a score that has its own total', () => {
    expect(send({ [ENR]: [row(7)] }, { [ENR]: [row(8, 9)] })).toEqual([
      { p_enrollment_id: ENR, p_assessment_id: AID, p_value: 8, p_out_of: 9 },
    ]);
  });

  it('sends a change of the own total alone', () => {
    expect(send({ [ENR]: [row(8, 9)] }, { [ENR]: [row(8, 8)] })).toEqual([
      { p_enrollment_id: ENR, p_assessment_id: AID, p_value: 8, p_out_of: 8 },
    ]);
  });

  it('sends no p_out_of without one, as the released app does', () => {
    expect(send({ [ENR]: [row(7)] }, { [ENR]: [row(8)] })).toEqual([
      { p_enrollment_id: ENR, p_assessment_id: AID, p_value: 8 },
    ]);
    // Without a saved baseline there is nothing to take off: null keeps the server's total.
    calls.length = 0;
    expect(send({ [ENR]: [row(8, 9)] }, { [ENR]: [row(8)] })).toEqual([
      { p_enrollment_id: ENR, p_assessment_id: AID, p_value: 8 },
    ]);
  });

  it('sends p_out_of 0 to take a total the server has off (Undo of a Confirm that set one)', () => {
    _serverState.scores = { [CID]: { [ENR]: [row(8, 9)] } };
    try {
      expect(send({ [ENR]: [row(8, 9)] }, { [ENR]: [row(8)] })).toEqual([
        { p_enrollment_id: ENR, p_assessment_id: AID, p_value: 8, p_out_of: 0 },
      ]);
      // A score the server has with no total, typed over: nothing to say.
      calls.length = 0;
      _serverState.scores[CID][ENR] = [row(7)];
      expect(send({ [ENR]: [row(7)] }, { [ENR]: [row(8)] })).toEqual([
        { p_enrollment_id: ENR, p_assessment_id: AID, p_value: 8 },
      ]);
    } finally {
      delete _serverState.scores;
    }
  });

  it('never sends one for proficiency work', () => {
    const level = { assessmentId: AID_LEVEL, tagId: UNLINKED_TAG_ID, score: 3, note: '', outOf: 9 };
    const sent = send({ [ENR]: [] }, { [ENR]: [level] });
    expect(sent).toEqual([{ p_enrollment_id: ENR, p_assessment_id: AID_LEVEL, p_value: 3, p_modifier: 0 }]);
  });

  const gb = scoreRow => ({
    students: [{ enrollment_id: ENR }],
    assessments: [{ id: AID }],
    tag_index: [],
    criterion_index: [],
    score_rows: [scoreRow],
    tag_rows: [],
    criterion_rows: [],
  });
  const points = { id: AID, title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: [TAG], type: 'summative' };

  it('reads the class bundle’s eighth score value as the own total', () => {
    const cells = _bundleCells(gb([0, 0, 8, null, null, 0, null, 9]));
    expect(cells[ENR][AID].score).toMatchObject({ value: 8, out_of: 9 });
    const cache = _gradebookCellsToScoreCache(CID, [points], cells);
    expect(cache.scores[ENR].map(e => [e.score, e.outOf])).toEqual([[8, 9]]);
  });

  it('reads a seven-value row, from before the migration, as the piece’s total', () => {
    const cells = _bundleCells(gb([0, 0, 8, null, null, 0, null]));
    expect(cells[ENR][AID].score.out_of).toBeNull();
    const cache = _gradebookCellsToScoreCache(CID, [points], cells);
    expect('outOf' in cache.scores[ENR][0]).toBe(false);
  });

  it('puts an own total only on points work with a score', () => {
    const cells = { [ENR]: { [AID]: { score: { value: null, comment: 'Note', out_of: 9 } } } };
    const cache = _gradebookCellsToScoreCache(CID, [points], cells);
    expect(cache.scores[ENR].every(e => !('outOf' in e))).toBe(true);
    const complete = { ...points, scoreMode: 'complete', maxPoints: 1 };
    const done = { [ENR]: { [AID]: { score: { value: 1, out_of: 9 } } } };
    expect('outOf' in _gradebookCellsToScoreCache(CID, [complete], done).scores[ENR][0]).toBe(false);
  });
});
