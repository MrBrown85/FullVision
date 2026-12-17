/**
 * Group work graded two ways, G1 (docs/plans/graded-for-plan.md, "Situations it must pass"): on a pair or group
 * piece each row is graded for The Group or for Each Student (assessment.eachStudent), and one member can be apart
 * on one row (assessment.apart). The group's copy (shared/data.ts, shared/data-group-rows.ts) carries and compares
 * only the group's rows. One test per row of the plan's table, in its order; "No row Each Student, nobody apart" is
 * the existing group tests passing unchanged, with one check here that keys naming nothing are no keys. No screen
 * sets the keys in G1: the tests set them.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, signIn, settle } from './helpers/pin-save-paths.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

// The outbox, as the app loads it: a write made offline waits in it.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), {
  filename: 'shared/offline-queue.ts',
});

const CID = U(1);
const LAB = U(31); // rubric: Notes (each student's in most tests) and Simulation (the group's)
const TALK = U(32); // scored by competency
const PTS = U(33); // points
const NOTES = U(41);
const SIM = U(42);
const K_NOTES = U(43);
const K_SIM = U(44);
const RUB = U(45);
const T1 = U(51);
const T2 = U(52);
const [S1, S2, S3, S4, S5, S6] = [101, 102, 103, 104, 105, 106].map(U);
const GROUPS = [
  [S1, S2, S3],
  [S4, S5],
];
const RUBRIC = {
  id: RUB,
  name: 'Jigsaw',
  criteria: [
    {
      id: NOTES,
      name: 'Notes and Highlights',
      tagIds: [T1],
      levels: {},
      checks: [{ id: K_NOTES, level: 3, label: 'Cites' }],
    },
    { id: SIM, name: 'Simulation', tagIds: [T2], levels: {}, checks: [{ id: K_SIM, level: 3, label: 'Takes part' }] },
  ],
};
const piece = (id, extra) => ({
  id,
  title: 'Piece ' + id.slice(-2),
  date: '2026-11-03',
  type: 'summative',
  tagIds: [T1, T2],
  collaboration: 'group',
  groups: GROUPS.map(g => g.slice()),
  ...extra,
});
let wasDemo;

function seed(extra = {}) {
  seedClass(CID, {
    students: [S1, S2, S3, S4, S5, S6].map((id, i) => ({ id, firstName: 'Kid' + i, lastName: 'Test' })),
    learningMaps: {
      subjects: [],
      sections: [
        {
          id: U(60),
          name: 'History',
          tags: [
            { id: T1, label: 'Evidence', text: 'Use evidence' },
            { id: T2, label: 'Perspective', text: 'Take a perspective' },
          ],
        },
      ],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    rubrics: [structuredClone(RUBRIC)],
    assessments: [
      piece(LAB, { rubricId: RUB, eachStudent: [NOTES], ...extra.lab }),
      piece(TALK, { eachStudent: [T1], ...extra.talk }),
      piece(PTS, { scoreMode: 'points', maxPoints: 10, eachStudent: [T1], ...extra.pts }),
    ],
  });
}
const lvl = (sid, aid, row, v) => upsertScore(CID, sid, aid, row, v, '2026-11-03', 'summative', '');
const marks = (sid, aid) =>
  (getScores(CID)[sid] || [])
    .filter(e => e.assessmentId === aid && isScoreEntered(_assessmentById(CID, aid), e))
    .map(e => (e.tagId === NOTES || e.tagId === T1 ? 'own' : 'group') + ':' + e.score)
    .sort()
    .join(',');
const stored = aid => getAssessments(CID).find(a => a.id === aid);
function setKeys(aid, keys) {
  const list = getAssessments(CID);
  const a = list.find(x => x.id === aid);
  delete a.eachStudent;
  delete a.apart;
  Object.assign(a, keys);
  saveAssessments(CID, list);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-05T19:00:00Z'));
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  seed();
});
afterEach(() => {
  window.v2Queue.clear();
  clearClass(CID);
  clearClass(U(2));
  localStorage.clear();
  window.isDemoMode = wasDemo;
  vi.useRealTimers();
});

describe("the plan's situations", () => {
  it("mark the group's row for one member: copied to linked peers; their Each Student rows untouched", () => {
    lvl(S2, LAB, NOTES, 2);
    lvl(S3, LAB, NOTES, 3);
    lvl(S1, LAB, SIM, 4);
    expect([marks(S1, LAB), marks(S2, LAB), marks(S3, LAB)]).toEqual(['group:4', 'group:4,own:2', 'group:4,own:3']);
    // The group's tick goes too; a tick on a member's own row does not.
    setRubricCheck(CID, S1, LAB, K_SIM, true);
    setRubricCheck(CID, S1, LAB, K_NOTES, true);
    expect([S2, S3].map(s => getRubricCheckIds(CID, s, LAB))).toEqual([[K_SIM], [K_SIM]]);
    expect(stored(LAB).gradedSeparately).toBeUndefined();
  });

  it('mark an Each Student row for one member: nobody else changes; nobody moves to Graded Separately', () => {
    lvl(S2, LAB, NOTES, 2);
    lvl(S1, LAB, SIM, 4);
    lvl(S1, LAB, NOTES, 1);
    saveRubricCriterionComment(CID, S1, LAB, NOTES, 'Cite the page.');
    expect([marks(S1, LAB), marks(S2, LAB), marks(S3, LAB)]).toEqual(['group:4,own:1', 'group:4,own:2', 'group:4']);
    expect(getRubricCriterionComment(CID, S1, LAB, RUBRIC.criteria[0])).toBe('Cite the page.');
    expect(getRubricCriterionComment(CID, S2, LAB, RUBRIC.criteria[0])).toBe('');
    expect(getRubricCriterionComment(CID, S3, LAB, RUBRIC.criteria[0])).toBe('');
    expect(stored(LAB).gradedSeparately).toBeUndefined();
  });

  it("member away for the group's part: taken apart on it and left blank; their overall comes from their other rows", () => {
    lvl(S3, LAB, NOTES, 4);
    expect(setApartOnRow(CID, LAB, S3, SIM, true)).toBe(true);
    expect(isApartOnRow(CID, stored(LAB), S3, SIM)).toBe(true);
    lvl(S1, LAB, SIM, 2);
    expect([marks(S2, LAB), marks(S3, LAB)]).toEqual(['group:2', 'own:4']);
    // calc.js leaves the blank criterion out: the overall is the Notes level alone.
    const entries = getScores(CID)[S3].filter(e => e.assessmentId === LAB);
    expect(getRubricAssessmentScore(CID, stored(LAB), entries)).toBe(4);
    expect(stored(LAB).apart).toEqual({ [S3]: [SIM] });
  });

  it('member Missing or Excused: no grade while it is on; taking it off brings back the group’s rows only', () => {
    lvl(S1, LAB, NOTES, 3); // the member the grade comes back from holds a mark of their own: it must not travel
    lvl(S1, LAB, SIM, 3);
    expect(setAssignmentStatus(CID, S3, LAB, 'NS')).not.toBe(false);
    expect(marks(S3, LAB)).toBe('');
    lvl(S1, LAB, SIM, 4);
    expect(marks(S3, LAB)).toBe('');
    // A member with a mark of their own can be Excused too (Colin, 2026-12-16): their own mark stays, as on
    // individual work, and the group's copy is set aside until it comes off.
    lvl(S2, LAB, NOTES, 2);
    expect(setAssignmentStatus(CID, S2, LAB, 'EXC')).not.toBe(false);
    expect(getAssignmentStatus(CID, S2, LAB)).toBe('EXC');
    expect(marks(S2, LAB)).toBe('own:2');
    setAssignmentStatus(CID, S2, LAB, null);
    setAssignmentStatus(CID, S3, LAB, null);
    expect(marks(S3, LAB)).toBe('group:4');
    expect(marks(S2, LAB)).toBe('group:4,own:2');
    expect(marks(S1, LAB)).toBe('group:4,own:3');
  });

  it("every member Missing: the grade set aside holds only the group's rows", () => {
    lvl(S4, LAB, SIM, 3);
    lvl(S4, LAB, NOTES, 2); // a mark on S4's own row
    setRubricCheck(CID, S4, LAB, K_SIM, true);
    setRubricCheck(CID, S4, LAB, K_NOTES, true); // a tick on S4's own row
    // Missing is refused for a member holding a mark of their own (rule 4), so both are set as an undo sets them.
    saveAssignmentStatuses(CID, { ...getAssignmentStatuses(CID), [S5 + ':' + LAB]: 'NS', [S4 + ':' + LAB]: 'NS' });
    const aside = Object.values(stored(LAB).groupGradeAside);
    expect(aside).toHaveLength(1);
    expect(aside[0].entries.map(e => e.tagId)).toEqual([SIM]);
    expect(aside[0].checks).toEqual([K_SIM]);
    // Their own row is theirs, as on individual work: the mark and the tick stay.
    expect(marks(S4, LAB)).toBe('own:2');
    expect(getRubricCheckIds(CID, S4, LAB)).toEqual([K_NOTES]);
    setAssignmentStatus(CID, S5, LAB, null);
    expect(marks(S5, LAB)).toBe('group:3');
    expect(getRubricCheckIds(CID, S5, LAB)).toEqual([K_SIM]);
  });

  it('every member Missing: the overall comment is set aside and comes back, though it sits on an Each Student row', () => {
    // A comment with no mark sits under the first criterion, Notes, which is Each Student here.
    saveScoreComment(CID, S4, LAB, 'Good teamwork plan.');
    expect(getScores(CID)[S4].map(e => e.tagId)).toEqual([NOTES]);
    expect(getScoreComment(CID, S5, LAB)).toBe('Good teamwork plan.');
    setAssignmentStatus(CID, S5, LAB, 'NS');
    setAssignmentStatus(CID, S4, LAB, 'NS');
    expect([S4, S5].map(s => getScoreComment(CID, s, LAB))).toEqual(['', '']);
    setAssignmentStatus(CID, S4, LAB, null);
    expect(getScoreComment(CID, S4, LAB)).toBe('Good teamwork plan.');
    setAssignmentStatus(CID, S5, LAB, null);
    expect(getScoreComment(CID, S5, LAB)).toBe('Good teamwork plan.');
    expect(stored(LAB).groupGradeAside).toBeUndefined();
  });

  it("a student joins the group after grading: takes the group's rows at the next group write; their own rows stay theirs", () => {
    lvl(S4, LAB, NOTES, 2); // the member the copy comes from holds a mark of their own: it must not travel
    lvl(S4, LAB, SIM, 3);
    lvl(S6, LAB, NOTES, 1); // the joiner's own mark, on a row that is each student's
    const list = getAssessments(CID);
    list.find(a => a.id === LAB).groups[1].push(S6);
    saveAssessments(CID, list);
    // Nothing is copied at the moment they join; the next group write reaches them.
    expect(marks(S6, LAB)).toBe('own:1');
    lvl(S4, LAB, SIM, 4);
    expect([marks(S4, LAB), marks(S5, LAB), marks(S6, LAB)]).toEqual(['group:4,own:2', 'group:4', 'group:4,own:1']);
    expect(stored(LAB).gradedSeparately).toBeUndefined();
  });

  it('a joiner holding a mark of their own on a group row moves to Graded Separately at the next group write', () => {
    lvl(S4, LAB, SIM, 3);
    lvl(S6, LAB, SIM, 1);
    const list = getAssessments(CID);
    list.find(a => a.id === LAB).groups[1].push(S6);
    saveAssessments(CID, list);
    lvl(S4, LAB, SIM, 4);
    expect([marks(S5, LAB), marks(S6, LAB)]).toEqual(['group:4', 'group:1']);
    expect(stored(LAB).gradedSeparately).toEqual([S6]);
  });

  it("Back to Group Grade for a student graded separately replaces only the group's rows", () => {
    setGradedSeparately(CID, LAB, S2, true);
    lvl(S2, LAB, NOTES, 2);
    lvl(S2, LAB, SIM, 1);
    lvl(S1, LAB, SIM, 4);
    expect(marks(S2, LAB)).toBe('group:1,own:2');
    setGradedSeparately(CID, LAB, S2, false);
    expect(marks(S2, LAB)).toBe('group:4,own:2');
  });

  it('Each Student marks entered before the groups exist: forming the groups moves nobody to Graded Separately', () => {
    const individual = { collaboration: 'individual', groups: undefined };
    seed({ lab: individual });
    lvl(S1, LAB, NOTES, 3);
    lvl(S2, LAB, NOTES, 2);
    lvl(S3, LAB, NOTES, 1);
    const list = getAssessments(CID);
    Object.assign(
      list.find(a => a.id === LAB),
      { collaboration: 'group', groups: GROUPS.map(g => g.slice()) },
    );
    saveAssessments(CID, list);
    lvl(S1, LAB, SIM, 4);
    expect(stored(LAB).gradedSeparately).toBeUndefined();
    expect([marks(S2, LAB), marks(S3, LAB)]).toEqual(['group:4,own:2', 'group:4,own:1']);
  });

  it('the same, without the key, is what the key changes: the members move to Graded Separately as before', () => {
    seed({ lab: { collaboration: 'individual', groups: undefined, eachStudent: undefined } });
    lvl(S2, LAB, NOTES, 2);
    const list = getAssessments(CID);
    Object.assign(
      list.find(a => a.id === LAB),
      { collaboration: 'group', groups: GROUPS.map(g => g.slice()) },
    );
    saveAssessments(CID, list);
    lvl(S1, LAB, SIM, 4);
    expect(stored(LAB).gradedSeparately).toEqual([S2]);
  });

  it('row switched from The Group to Each Student after marking: no score changes', () => {
    seed({ lab: { eachStudent: undefined, apart: { [S2]: [NOTES] } } });
    lvl(S1, LAB, NOTES, 3);
    lvl(S1, LAB, SIM, 4);
    const before = JSON.stringify(getScores(CID));
    expect(setRowForEachStudent(CID, LAB, NOTES, true)).toBe(true);
    expect(JSON.stringify(getScores(CID))).toBe(before);
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
    // A member apart on that row is not apart any more: the row is everyone's own.
    expect(stored(LAB).apart).toBeUndefined();
    expect(setRowForEachStudent(CID, LAB, NOTES, true)).toBe(false);
  });

  it("row switched back with equal marks: it is the group's; blank members take it", () => {
    lvl(S1, LAB, NOTES, 3);
    lvl(S2, LAB, NOTES, 3);
    setRubricCheck(CID, S1, LAB, K_NOTES, true);
    setRubricCheck(CID, S2, LAB, K_NOTES, true);
    expect(backToGroupRowMoves(CID, LAB, NOTES)).toEqual({ takes: [{ sid: S3, from: S1 }], apart: [] });
    expect(setRowForEachStudent(CID, LAB, NOTES, false)).toBe(true);
    expect([marks(S1, LAB), marks(S2, LAB), marks(S3, LAB)]).toEqual(['own:3', 'own:3', 'own:3']);
    expect(getRubricCheckIds(CID, S3, LAB)).toEqual([K_NOTES]);
    expect(stored(LAB).eachStudent).toBeUndefined();
    expect(stored(LAB).apart).toBeUndefined();
    // It is the group's now: the next mark on it is copied.
    lvl(S2, LAB, NOTES, 4);
    expect(marks(S3, LAB)).toBe('own:4');
  });

  it('row switched back with different marks: members holding a mark go apart on it; nothing is written over', () => {
    lvl(S1, LAB, NOTES, 3);
    lvl(S2, LAB, NOTES, 2);
    expect(backToGroupRowMoves(CID, LAB, NOTES)).toEqual({ takes: [], apart: [S1, S2] });
    const before = JSON.stringify(getScores(CID));
    expect(setRowForEachStudent(CID, LAB, NOTES, false)).toBe(true);
    expect(JSON.stringify(getScores(CID))).toBe(before);
    expect(stored(LAB).apart).toEqual({ [S1]: [NOTES], [S2]: [NOTES] });
    // S3 is with the group on the row; S1 and S2 keep theirs.
    lvl(S3, LAB, NOTES, 4);
    expect([marks(S1, LAB), marks(S2, LAB), marks(S3, LAB)]).toEqual(['own:3', 'own:2', 'own:4']);
    expect(stored(LAB).gradedSeparately).toBeUndefined();
  });

  it('every row Each Student: a group piece where no mark is copied (the overall comment is still the group’s)', () => {
    setKeys(LAB, { eachStudent: [NOTES, SIM] });
    lvl(S1, LAB, NOTES, 3);
    lvl(S1, LAB, SIM, 4);
    lvl(S2, LAB, SIM, 1);
    saveScoreComment(CID, S1, LAB, 'A strong start.');
    expect([marks(S1, LAB), marks(S2, LAB), marks(S3, LAB)]).toEqual(['group:4,own:3', 'group:1', '']);
    expect([S2, S3].map(s => getScoreComment(CID, s, LAB))).toEqual(['A strong start.', 'A strong start.']);
    expect(stored(LAB).gradedSeparately).toBeUndefined();
  });

  it('keys that name no row of the piece are no keys: the whole grade is copied, as before', () => {
    setKeys(LAB, { eachStudent: ['gone'], apart: { [S2]: ['gone'] } });
    expect(_groupRowSplit(CID, stored(LAB))).toBe(null);
    lvl(S1, LAB, NOTES, 3);
    expect(marks(S2, LAB)).toBe('own:3');
  });

  it('piece scored by competency, no rubric: the same rules by competency', () => {
    lvl(S2, TALK, T1, 2);
    lvl(S1, TALK, T2, 4);
    lvl(S1, TALK, T1, 1);
    saveTagComment(CID, S1, TALK, T1, 'Name your sources.');
    saveTagComment(CID, S1, TALK, T2, 'Good listening.');
    expect([marks(S1, TALK), marks(S2, TALK), marks(S3, TALK)]).toEqual(['group:4,own:1', 'group:4,own:2', 'group:4']);
    expect([S2, S3].map(s => getTagComment(CID, s, TALK, T1))).toEqual(['', '']);
    expect([S2, S3].map(s => getTagComment(CID, s, TALK, T2))).toEqual(['Good listening.', 'Good listening.']);
    expect(setApartOnRow(CID, TALK, S3, T2, true)).toBe(true);
    lvl(S1, TALK, T2, 3);
    expect([marks(S2, TALK), marks(S3, TALK)]).toEqual(['group:3,own:2', 'group:4']);
    // Back with the group: they take the group's mark on that row, after the screen asks.
    expect(backToGroupOnRowSource(CID, TALK, S3, T2)).toBe(S1);
    expect(setApartOnRow(CID, TALK, S3, T2, false)).toBe(true);
    expect(marks(S3, TALK)).toBe('group:3');
  });

  it('points piece: the keys are ignored', () => {
    expect(groupRowIds(CID, stored(PTS))).toEqual([]);
    expect(_groupRowSplit(CID, stored(PTS))).toBe(null);
    setPointsScore(CID, S1, PTS, 7);
    expect([S2, S3].map(s => getScores(CID)[s].find(e => e.assessmentId === PTS).score)).toEqual([7, 7]);
    expect(setRowForEachStudent(CID, PTS, T2, true)).toBe(false);
    // Nothing on a points piece is a row, so its keys come off on the next save.
    saveAssessments(CID, getAssessments(CID));
    expect(stored(PTS).eachStudent).toBeUndefined();
  });

  it('criterion removed from the rubric: its id is ignored and dropped on the next save', () => {
    setKeys(LAB, { eachStudent: [NOTES], apart: { [S2]: [SIM], [S6]: [SIM] } });
    // S6 is in no group: dropped on that save already.
    expect(stored(LAB).apart).toEqual({ [S2]: [SIM] });
    saveRubrics(CID, [{ ...structuredClone(RUBRIC), criteria: [structuredClone(RUBRIC.criteria[1])] }]);
    expect(_groupRowSplit(CID, stored(LAB))).toEqual({ each: {}, apart: { [S2]: { [SIM]: true } } });
    lvl(S1, LAB, SIM, 3);
    expect(marks(S2, LAB)).toBe('');
    saveAssessments(CID, getAssessments(CID));
    expect(stored(LAB).eachStudent).toBeUndefined();
    expect(stored(LAB).apart).toEqual({ [S2]: [SIM] });
  });

  it('a piece whose rubric is not loaded keeps its keys on a save', () => {
    _cache.rubrics[CID] = [];
    saveAssessments(CID, getAssessments(CID));
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
  });
});

describe('fail closed: the rows cannot be worked out', () => {
  const withoutRubric = fn => {
    const keep = _cache.rubrics[CID];
    _cache.rubrics[CID] = [];
    try {
      return fn();
    } finally {
      _cache.rubrics[CID] = keep;
    }
  };

  it('rubric not loaded: Back to Group Grade is refused and writes no member', () => {
    lvl(S1, LAB, NOTES, 3);
    lvl(S1, LAB, SIM, 4);
    setGradedSeparately(CID, LAB, S2, true);
    lvl(S2, LAB, NOTES, 2);
    lvl(S2, LAB, SIM, 1);
    expect(withoutRubric(() => backToGroupGradeSource(CID, LAB, S2))).toBe(null);
    expect(withoutRubric(() => setGradedSeparately(CID, LAB, S2, false))).toBe(false);
    expect(marks(S2, LAB)).toBe('group:1,own:2');
    expect(stored(LAB).gradedSeparately).toEqual([S2]);
    // Once the rubric is there, Back to Group Grade copies the group's rows only.
    expect(setGradedSeparately(CID, LAB, S2, false)).toBe(true);
    expect(marks(S2, LAB)).toBe('group:4,own:2');
  });

  it('rubric not loaded: a grade write copies to no member, and the keys stay', () => {
    lvl(S2, LAB, NOTES, 2);
    withoutRubric(() => {
      lvl(S1, LAB, NOTES, 3);
      lvl(S1, LAB, SIM, 4);
      saveAssessments(CID, getAssessments(CID));
    });
    expect([marks(S1, LAB), marks(S2, LAB), marks(S3, LAB)]).toEqual(['group:4,own:3', 'own:2', '']);
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
    expect(stored(LAB).gradedSeparately).toBeUndefined();
  });

  it('rubric not loaded: Missing on a member holding any mark clears nothing', () => {
    lvl(S1, LAB, SIM, 4);
    lvl(S2, LAB, NOTES, 2);
    withoutRubric(() => {
      expect(setAssignmentStatus(CID, S3, LAB, 'NS')).not.toBe(false);
      expect(marks(S3, LAB)).toBe('group:4');
      saveAssignmentStatuses(CID, { ...getAssignmentStatuses(CID), [S2 + ':' + LAB]: 'NS' });
    });
    expect(marks(S2, LAB)).toBe('group:4,own:2');
    withoutRubric(() => saveAssignmentStatuses(CID, {}));
    expect(marks(S2, LAB)).toBe('group:4,own:2');
  });

  it('rubric taken off the piece: marks on its criteria stay each member’s, and the key stays while they do', () => {
    lvl(S1, LAB, NOTES, 3);
    lvl(S2, LAB, NOTES, 2);
    deleteRubric(CID, RUB);
    expect(stored(LAB).rubricId).toBeUndefined();
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
    lvl(S1, LAB, T2, 4);
    expect([S2, S3].map(s => getScores(CID)[s].find(e => e.tagId === NOTES)?.score || 0)).toEqual([2, 0]);
  });

  it('competency taken off the class: its marks stay each member’s, and the key stays', () => {
    lvl(S1, TALK, T1, 1);
    lvl(S2, TALK, T1, 2);
    const map = getLearningMap(CID);
    map.sections[0].tags = map.sections[0].tags.filter(t => t.id !== T1);
    saveLearningMap(CID, map);
    expect(scoreTagIds(stored(TALK), CID)).toEqual([T2]);
    lvl(S1, TALK, T2, 4);
    saveAssessments(CID, getAssessments(CID));
    expect([marks(S1, TALK), marks(S2, TALK), marks(S3, TALK)]).toEqual(['group:4,own:1', 'group:4,own:2', 'group:4']);
    expect(stored(TALK).eachStudent).toEqual([T1]);
  });

  it('a criterion made offline: Each Student keeps it, takes the server id when it lands, and no local id is sent', async () => {
    const LOCAL = 'sLocalCriterion1';
    const rubrics = getRubrics(CID);
    rubrics[0].criteria.push({ id: LOCAL, name: 'Reflection', tagIds: [T1], levels: {} });
    saveRubrics(CID, rubrics);
    setKeys(LAB, { eachStudent: [NOTES, LOCAL] });
    expect(stored(LAB).eachStudent).toEqual([NOTES, LOCAL]);
    expect(_groupRowsSendable(_collabConfigFromAssessment(stored(LAB)))).toEqual({
      groups: GROUPS,
      eachStudent: [NOTES],
    });
    const s = signIn();
    try {
      window.isDemoMode = () => false;
      _rememberServerState('assessments', CID, getAssessments(CID));
      _rekey(CID, 'criterion', LOCAL, U(47));
      expect(stored(LAB).eachStudent).toEqual([NOTES, U(47)]);
      await settle();
      // Sent, or waiting in the outbox to be: the server's id, never the local one.
      const sent = window.v2Queue
        .queued('save_collab')
        .map(e => ['save_collab', e.payload])
        .concat(s.sent())
        .filter(([name, p]) => name === 'save_collab' && p.p_id === LAB);
      expect(sent.map(([, p]) => p.p_config.eachStudent)).toEqual([[NOTES, U(47)]]);
    } finally {
      s.signOut();
    }
  });

  it('a student made offline: every list on the piece takes the server id when they land, in the same order', () => {
    const LOCAL = 'sLocalStudent1';
    seedClass(CID, {
      students: [S1, S2, S3, S4, S5].map((id, i) => ({ id, firstName: 'Kid' + i, lastName: 'Test' })),
      rubrics: [structuredClone(RUBRIC)],
      assessments: [
        piece(LAB, {
          rubricId: RUB,
          groups: [
            [S1, S2, LOCAL],
            [S4, S5],
          ],
          gradedSeparately: [LOCAL],
        }),
      ],
    });
    _cache.students[CID].push({ id: LOCAL, firstName: 'New', lastName: 'Kid' });
    setKeys(LAB, { eachStudent: [NOTES], apart: { [LOCAL]: [SIM] } });
    expect(stored(LAB).apart).toEqual({ [LOCAL]: [SIM] });
    // A local id whose create is not waiting is never sent (one waiting holds the save: tests/offline-group-ids.test.js).
    expect(_groupRowsSendable(_collabConfigFromAssessment(stored(LAB))).apart).toBeUndefined();
    _rekey(CID, 'student', LOCAL, U(107));
    expect(stored(LAB).groups).toEqual([
      [S1, S2, U(107)],
      [S4, S5],
    ]);
    expect(stored(LAB).gradedSeparately).toEqual([U(107)]);
    expect(stored(LAB).apart).toEqual({ [U(107)]: [SIM] });
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
  });

  it('a piece with neither key sends nothing new when a student or a row made offline lands', async () => {
    const LOCAL = 'sLocalStudent2';
    seedClass(CID, {
      students: [S1, S2].map((id, i) => ({ id, firstName: 'Kid' + i, lastName: 'Test' })),
      rubrics: [structuredClone(RUBRIC)],
      assessments: [
        { ...piece(LAB, { rubricId: RUB }), collaboration: 'pair', groups: undefined, pairs: [[S1, LOCAL]] },
      ],
    });
    _cache.students[CID].push({ id: LOCAL, firstName: 'New', lastName: 'Kid' });
    const s = signIn();
    try {
      window.isDemoMode = () => false;
      _rememberServerState('assessments', CID, getAssessments(CID));
      const before = JSON.stringify(stored(LAB)).replace(LOCAL, U(108)); // the pair takes the server id, unsent
      _rekey(CID, 'student', LOCAL, U(108));
      _rekey(CID, 'criterion', NOTES + '-local', U(48));
      await window.v2Queue.flush();
      await settle();
      const collab = window.v2Queue
        .queued('save_collab')
        .map(e => ['save_collab', e.payload])
        .concat(s.sent())
        .filter(([name]) => name === 'save_collab' || name === 'update_assessment');
      expect(collab).toEqual([]);
      expect(JSON.stringify(stored(LAB))).toBe(before);
    } finally {
      s.signOut();
    }
  });

  it('a class load while a save_collab waits in the outbox keeps this device’s copy and its keys', async () => {
    const s = signIn();
    const online = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    try {
      window.isDemoMode = () => false;
      _rememberServerState('assessments', CID, getAssessments(CID));
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
      setKeys(LAB, { eachStudent: [NOTES], apart: { [S2]: [SIM] } });
      await settle();
      expect(window.v2Queue.queued('save_collab').length).toBeGreaterThan(0);
      await initData(CID);
      expect([stored(LAB).eachStudent, stored(LAB).apart]).toEqual([[NOTES], { [S2]: [SIM] }]);
      expect(s.sent().some(([name]) => name === 'get_class_bundle' || name === 'get_gradebook')).toBe(false);
    } finally {
      delete navigator.onLine;
      if (online) Object.defineProperty(Navigator.prototype, 'onLine', online);
      s.signOut();
    }
  });
});

describe('a whole score list saved at once (undo, restore)', () => {
  it("the source is the member changed on the group's rows, not one changed only on their own", () => {
    lvl(S1, LAB, SIM, 3);
    const scores = getScores(CID);
    scores[S1].push({
      id: 'x',
      assessmentId: LAB,
      tagId: NOTES,
      score: 2,
      date: '2026-11-03',
      type: 'summative',
      note: '',
    });
    scores[S2].find(e => e.tagId === SIM).score = 4;
    saveScores(CID, scores);
    expect([marks(S1, LAB), marks(S2, LAB), marks(S3, LAB)]).toEqual(['group:4,own:2', 'group:4', 'group:4']);
    expect(stored(LAB).gradedSeparately).toBeUndefined();
  });
});

describe('the rules 6 and 7 writers', () => {
  it('a Missing member takes nothing when a row goes back to The Group', () => {
    lvl(S1, LAB, NOTES, 3);
    setAssignmentStatus(CID, S3, LAB, 'NS');
    expect(backToGroupRowMoves(CID, LAB, NOTES)).toEqual({ takes: [{ sid: S2, from: S1 }], apart: [] });
  });

  it('putting a member back with nobody holding a mark on the row: they keep theirs', () => {
    seed({ lab: { eachStudent: undefined } });
    setApartOnRow(CID, LAB, S3, SIM, true);
    lvl(S3, LAB, SIM, 2);
    expect(backToGroupOnRowSource(CID, LAB, S3, SIM)).toBe(null);
    setApartOnRow(CID, LAB, S3, SIM, false);
    expect(marks(S3, LAB)).toBe('group:2');
    expect(stored(LAB).apart).toBeUndefined();
  });

  it('putting a member back takes the group’s comment on the row and clears theirs', () => {
    seed({ lab: { eachStudent: undefined } });
    lvl(S1, LAB, SIM, 3);
    saveRubricCriterionComment(CID, S1, LAB, SIM, 'Worked as one.');
    saveRubricCriterionComment(CID, S1, LAB, SIM, '');
    setApartOnRow(CID, LAB, S3, SIM, true);
    saveRubricCriterionComment(CID, S3, LAB, SIM, 'Missed the first round.');
    saveRubricCriterionOwn(CID, S3, LAB, SIM, 'Your line alone.');
    setApartOnRow(CID, LAB, S3, SIM, false);
    expect(getRubricCriterionComment(CID, S3, LAB, RUBRIC.criteria[1])).toBe('');
    expect(getRubricCriterionOwn(CID, S3, LAB, RUBRIC.criteria[1])).toBe('Your line alone.');
    expect(marks(S3, LAB)).toBe('group:3');
  });

  it('refuses what is not a row, a member graded separately, and a row already Each Student', () => {
    expect(setRowForEachStudent(CID, LAB, 'nope', true)).toBe(false);
    expect(setApartOnRow(CID, LAB, S1, NOTES, true)).toBe(false); // Each Student already
    setGradedSeparately(CID, LAB, S2, true);
    expect(setApartOnRow(CID, LAB, S2, SIM, true)).toBe(false);
    expect(setApartOnRow(CID, LAB, S6, SIM, true)).toBe(false); // in no group
  });
});

describe('the two keys are kept', () => {
  it('Demo Mode: saved with the piece in this device’s copy, and read back', () => {
    setKeys(LAB, { eachStudent: [NOTES], apart: { [S2]: [SIM] } });
    delete _cache.assessments[CID];
    expect([stored(LAB).eachStudent, stored(LAB).apart]).toEqual([[NOTES], { [S2]: [SIM] }]);
  });

  it('sent in save_collab, kept in the outbox while offline, and sent again only when they change', async () => {
    const s = signIn();
    const online = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    const setOnline = on => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on });
    const collabFor = list => list.filter(([name, p]) => name === 'save_collab' && p.p_id === LAB);
    try {
      window.isDemoMode = () => false;
      _rememberServerState('assessments', CID, getAssessments(CID));
      setOnline(false);
      setKeys(LAB, { eachStudent: [NOTES], apart: { [S2]: [SIM] } });
      await settle();
      const queued = (JSON.parse(localStorage.getItem('fv-sync-queue-v1') || '{}').entries || []).filter(
        e => e.endpoint === 'save_collab' && e.payload.p_id === LAB,
      );
      expect(queued.map(e => e.payload.p_config)).toEqual([
        { groups: GROUPS, eachStudent: [NOTES], apart: { [S2]: [SIM] } },
      ]);
      expect(collabFor(s.sent())).toEqual([]);
      setOnline(true);
      window.v2Queue.resume();
      await window.v2Queue.flush();
      await settle();
      const sent = collabFor(s.sent());
      expect(sent.map(([, p]) => p.p_config)).toEqual([
        { groups: GROUPS, eachStudent: [NOTES], apart: { [S2]: [SIM] } },
      ]);
      // Unchanged keys send nothing.
      saveAssessments(CID, getAssessments(CID));
      await window.v2Queue.flush();
      await settle();
      expect(collabFor(s.sent())).toHaveLength(1);
    } finally {
      delete navigator.onLine;
      if (online) Object.defineProperty(Navigator.prototype, 'onLine', online);
      s.signOut();
    }
  });

  it('read from the server: the class bundle and the assessment detail', () => {
    const config = { groups: GROUPS, eachStudent: [NOTES], apart: { [S2]: [SIM] }, unknown: 1 };
    const a = _assessmentFromDetail(
      { id: LAB },
      { assessment: { id: LAB, collab_mode: 'groups', collab_config: config } },
    );
    expect([a.eachStudent, a.apart]).toEqual([[NOTES], { [S2]: [SIM] }]);
    const b = _assessmentFromDetail(
      { id: LAB, eachStudent: [NOTES], apart: { [S2]: [SIM] } },
      { assessment: { id: LAB, collab_mode: 'groups', collab_config: { groups: GROUPS } } },
    );
    expect([b.eachStudent, b.apart]).toEqual([undefined, undefined]);
    const into = {};
    _groupRowsIntoConfig(
      { collaboration: 'pair', pairs: [[S1, S2]], eachStudent: [NOTES], apart: { [S2]: [SIM, NOTES], [S4]: [SIM] } },
      into,
    );
    expect(into).toEqual({ eachStudent: [NOTES], apart: { [S2]: [SIM] } });
  });

  it('backup and restore: kept, with every id mapped', () => {
    setKeys(LAB, { eachStudent: [NOTES], apart: { [S2]: [SIM] } });
    const backup = {
      course: CID,
      students: getStudents(CID),
      learningMap: getLearningMap(CID),
      assessments: getAssessments(CID),
      rubrics: getRubrics(CID),
    };
    const plan = FVBackupRestore.planRestore(backup, { name: 'Restored', makeId: () => crypto.randomUUID() });
    const ids = plan.ids;
    const row = plan.payload.assessments.find(a => a.id === ids[LAB]);
    expect(row.collab_config.eachStudent).toEqual([ids[NOTES]]);
    expect(row.collab_config.apart).toEqual({ [ids[S2]]: [ids[SIM]] });
    const cached = plan.cache.assessments.find(a => a.id === ids[LAB]);
    expect([cached.eachStudent, cached.apart]).toEqual([[ids[NOTES]], { [ids[S2]]: [ids[SIM]] }]);
  });

  it('Duplicate in the class: the copy carries them (the same rubric and students)', () => {
    setKeys(LAB, { eachStudent: [NOTES], apart: { [S2]: [SIM] } });
    const dupe = structuredClone(stored(LAB));
    dupe.id = U(39);
    saveAssessments(CID, getAssessments(CID).concat([dupe]));
    expect([stored(U(39)).eachStudent, stored(U(39)).apart]).toEqual([[NOTES], { [S2]: [SIM] }]);
  });

  it('Copy to Another Class: Each Student rows mapped to the copy’s rows; who is apart stays behind', () => {
    const OTHER = U(2);
    const OTHER_RUB = { ...structuredClone(RUBRIC), id: U(91) };
    OTHER_RUB.criteria = OTHER_RUB.criteria.map((c, i) => ({ ...c, id: U(92 + i), checks: [] }));
    seedClass(OTHER, { rubrics: [OTHER_RUB], learningMaps: getLearningMap(CID) });
    setKeys(LAB, { eachStudent: [NOTES], apart: { [S2]: [SIM] } });
    const copy = withEachStudentRows(CID, stored(LAB), OTHER, { id: U(99), tagIds: [T1, T2], rubricId: OTHER_RUB.id });
    expect(copy.eachStudent).toEqual([U(92)]);
    expect(copy.apart).toBeUndefined();
    // A piece by competency keeps the same ids when the copy's competencies match.
    expect(withEachStudentRows(CID, stored(TALK), OTHER, { id: U(98), tagIds: [T1, T2] }).eachStudent).toEqual([T1]);
  });
});
