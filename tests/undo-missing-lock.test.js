/**
 * The phone's undo on Missing or Excused work puts no score back under the status, and loses none: it waits until the
 * status is off. The Gradebook's is in gradebook-odd-marks.test.js.
 */
import './setup-mobile.js';

const CID = 'course-undo';

beforeEach(() => {
  localStorage.clear();
  _cache.assessments[CID] = undefined;
  _cache.scores[CID] = undefined;
  _cache.statuses[CID] = undefined;
  saveAssessments(CID, [{ id: 'a1', title: 'Lab', date: '2026-10-10', type: 'summative', tagIds: ['t1'] }]);
  saveScores(CID, {});
  clearProfCache();
  standInsChanged();
});

const level = () => ((getScores(CID).s1 || []).find(e => e.assessmentId === 'a1' && e.tagId === 't1') || {}).score;

describe('the phone undo on Missing work', () => {
  it('score, clear, Missing, undo: no level comes back until Missing is off', () => {
    MGrade.setScore(CID, 's1', 'a1', 't1', 3);
    MGrade.setScore(CID, 's1', 'a1', 't1', 3); // tapping the level again clears it
    expect(level()).toBe(0);
    expect(setAssignmentStatus(CID, 's1', 'a1', 'NS')).toBe(true);
    MGrade.undoLastScore();
    expect(level() || 0).toBe(0);
    clearProfCache();
    expect(getTagScores(CID, 's1', 't1')).toEqual([]);
    setAssignmentStatus(CID, 's1', 'a1', null);
    MGrade.undoLastScore();
    expect(level()).toBe(3);
  });

  it('keeps the new level, and the one before it', () => {
    MGrade.setScore(CID, 's1', 'a1', 't1', 3);
    MGrade.setScore(CID, 's1', 'a1', 't1', 4);
    setAssignmentStatus(CID, 's1', 'a1', 'NS');
    MGrade.undoLastScore();
    expect(level()).toBe(4);
    setAssignmentStatus(CID, 's1', 'a1', null);
    MGrade.undoLastScore();
    expect(level()).toBe(3);
  });

  it('still puts the level back when the work has no status', () => {
    MGrade.setScore(CID, 's1', 'a1', 't1', 3);
    MGrade.setScore(CID, 's1', 'a1', 't1', 3);
    MGrade.undoLastScore();
    expect(level()).toBe(3);
  });
});
