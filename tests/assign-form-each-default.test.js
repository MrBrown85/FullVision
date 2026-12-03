/**
 * A piece takes a copy of its rubric's Grade Individually defaults when the rubric is attached, slice G6
 * (docs/plans/graded-for-plan.md; teacher/assign-form-each.js `saved`). A row a saved Pair or Group piece does not
 * have yet (a new piece, a rubric changed on the form, work that was Individual) starts from its criterion's default,
 * and Save writes it; a row the piece has keeps the piece's setting, whatever the rubric says later. No score moves.
 * A rubric built on the form takes the form’s ticks as its defaults (keepAsDefaults). The data layer and the Rubric
 * Bank’s tick: tests/rubric-grade-individually.test.js.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';
import { U, seedClass, clearClass } from './helpers/pin-save-paths.js';

const CID = U(1);
const LAB = U(31);
const NEW = U(39);
const NOTES = U(41);
const SIM = U(42);
const RUB = U(45);
const RUB2 = U(46);
const DATA = U(47);
const TALK2 = U(48);
const T1 = U(51);
const [S1, S2, S3] = [101, 102, 103].map(U);
// The rubric grades Simulation for each student by default; Notes for the group.
const RUBRIC = {
  id: RUB,
  name: 'Jigsaw',
  criteria: [
    { id: NOTES, name: 'Notes', levels: {}, checks: [] },
    { id: SIM, name: 'Simulation', levels: {}, checks: [], gradeIndividually: true },
  ],
};
const OTHER = {
  id: RUB2,
  name: 'Inquiry',
  criteria: [
    { id: DATA, name: 'Data', levels: {}, checks: [], gradeIndividually: true },
    { id: TALK2, name: 'Discussion', levels: {}, checks: [] },
  ],
};
const piece = (id, extra) => ({
  id,
  title: 'Jigsaw',
  date: '2026-11-03',
  type: 'summative',
  tagIds: [T1],
  rubricId: RUB,
  collaboration: 'group',
  groups: [[S1, S2, S3]],
  ...extra,
});
let wasDemo;
let ps;
let stubDocument;

function seed(lab = {}) {
  seedClass(CID, {
    students: [S1, S2, S3].map((id, i) => ({ id, firstName: 'Kid' + i, lastName: 'Test' })),
    learningMaps: {
      subjects: [],
      sections: [{ id: U(60), name: 'History', tags: [{ id: T1, label: 'Evidence', text: 'Use evidence' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    rubrics: [structuredClone(RUBRIC), structuredClone(OTHER)],
    assessments: [piece(LAB, { eachStudent: [NOTES], ...lab })],
  });
}
const stored = aid => getAssessments(CID).find(a => a.id === aid);
const ticked = rows => {
  const opts = AssignFormEach.gridOpts(ps, 'rubric');
  document.body.innerHTML = rows.map(c => opts.rowExtra(c)).join('');
  return rows.map(c =>
    [...document.querySelectorAll('.af-each')].find(b => b.dataset.eachRow === c.id).getAttribute('aria-checked'),
  );
};
/* The piece saved as the form would save it, then its rows (teacher/page-assignments.js, assign-past.js). */
function save(aid, change = () => {}) {
  const list = getAssessments(CID);
  let a = list.find(x => x.id === aid);
  if (!a) list.push((a = piece(aid)));
  change(a);
  saveAssessments(CID, list);
  return AssignFormEachSave.save(ps, aid, () => {});
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-05T19:00:00Z'));
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  stubDocument = globalThis.document;
  globalThis.document = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
  seed();
  ps = { activeCourse: CID, _editingAssessId: LAB, newCollaboration: 'group' };
  globalThis.showConfirm = vi.fn();
  globalThis.showUndoToast = vi.fn();
});
afterEach(() => {
  globalThis.document = stubDocument;
  window.v2Queue && window.v2Queue.clear();
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
  vi.useRealTimers();
});

describe('attaching a rubric', () => {
  it('a new Group piece starts from the rubric’s defaults, and Save gives it its own copy; no score moves', () => {
    ps._editingAssessId = null;
    expect(ticked(RUBRIC.criteria)).toEqual(['false', 'true']);
    // Starting from the default is not a change the teacher made: Cancel has nothing to ask about.
    expect(AssignFormEach.snapshot(ps)).toBe('[]');
    const scores = JSON.stringify(getScores(CID));
    save(NEW);
    expect(stored(NEW).eachStudent).toEqual([SIM]);
    expect(JSON.stringify(getScores(CID))).toBe(scores);
    expect(showConfirm).not.toHaveBeenCalled();
  });

  it('a seeded row unticked before Save is graded for the group, and nothing is written for it', () => {
    ps._editingAssessId = null;
    ticked(RUBRIC.criteria);
    AssignFormEach.press(ps, SIM);
    expect(ticked(RUBRIC.criteria)).toEqual(['false', 'false']);
    expect(save(NEW)).toBeNull();
    expect(stored(NEW).eachStudent || []).toEqual([]);
  });

  it('a rubric changed on the form: its rows start from its own defaults, and Save writes them', () => {
    upsertScore(CID, S1, LAB, NOTES, 3, '2026-11-03', 'summative', '');
    const scores = JSON.stringify(getScores(CID));
    expect(ticked(OTHER.criteria)).toEqual(['true', 'false']);
    save(LAB, a => (a.rubricId = RUB2));
    // The old rubric's row is left as G2 leaves it; only the new rubric's rows are written.
    expect(stored(LAB).eachStudent).toContain(DATA);
    expect(stored(LAB).eachStudent).not.toContain(TALK2);
    expect(JSON.stringify(getScores(CID))).toBe(scores);
  });

  it('work that was Individual, made Group: the rows start from the rubric’s defaults', () => {
    seed({ collaboration: 'individual', groups: [], eachStudent: [] });
    ps.newCollaboration = 'group';
    expect(ticked(RUBRIC.criteria)).toEqual(['false', 'true']);
    save(LAB, a => {
      a.collaboration = 'group';
      a.groups = [[S1, S2, S3]];
    });
    expect(stored(LAB).eachStudent).toEqual([SIM]);
  });
});

describe('a piece owns its copy', () => {
  it('a saved Group piece shows its own setting, not the rubric’s, and Save writes nothing', () => {
    expect(ticked(RUBRIC.criteria)).toEqual(['true', 'false']);
    expect(save(LAB)).toBeNull();
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
  });

  it('editing the rubric’s defaults later never changes the piece', () => {
    const r = getRubrics(CID);
    r[0].criteria[0].gradeIndividually = false;
    r[0].criteria[1].gradeIndividually = true;
    saveRubrics(CID, r);
    AssignFormEach.reset(ps);
    expect(ticked(getRubricById(CID, RUB).criteria)).toEqual(['true', 'false']);
    expect(save(LAB)).toBeNull();
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
  });

  it('ticking on the form never changes the rubric', () => {
    ticked(RUBRIC.criteria);
    AssignFormEach.press(ps, SIM);
    save(LAB);
    expect(stored(LAB).eachStudent.slice().sort()).toEqual([NOTES, SIM].sort());
    expect(getRubricById(CID, RUB).criteria.map(c => !!c.gradeIndividually)).toEqual([false, true]);
  });

  it('Edit a Copy on a saved piece: the copy’s criteria take the piece’s ticks, not the copied defaults', () => {
    const [C_NOTES, C_SIM] = [U(61), U(62)];
    AssignFormEach.copied(ps, { [C_NOTES]: NOTES, [C_SIM]: SIM });
    const copy = [
      { id: C_NOTES, name: 'Notes', levels: {}, checks: [] },
      { id: C_SIM, name: 'Simulation', levels: {}, checks: [], gradeIndividually: true },
    ];
    expect(ticked(copy)).toEqual(['true', 'false']);
  });
});

describe('a rubric built on the form (Colin, Dec 2: "Yes, for a new rubric")', () => {
  const built = () => ({
    id: 'c-built',
    name: 'Built',
    criteria: [
      { id: 'c-b1', name: 'One', levels: {}, checks: [] },
      { id: 'c-b2', name: 'Two', levels: {}, checks: [], gradeIndividually: true },
    ],
  });

  it('on Pair or Group work it takes the form’s ticks as its own defaults, on and off', () => {
    ps._editingAssessId = null;
    const r = built();
    ticked(r.criteria);
    AssignFormEach.press(ps, 'c-b1');
    AssignFormEach.press(ps, 'c-b2');
    AssignFormEach.keepAsDefaults(ps, r);
    expect(r.criteria.map(c => c.gradeIndividually)).toEqual([true, undefined]);
  });

  it('on Individual work, or with no form open, it keeps what it has', () => {
    ps._editingAssessId = null;
    const r = built();
    ticked(r.criteria);
    AssignFormEach.press(ps, 'c-b1');
    ps.newCollaboration = 'individual';
    AssignFormEach.keepAsDefaults(ps, r);
    expect(r.criteria.map(c => !!c.gradeIndividually)).toEqual([false, true]);
    const none = built();
    AssignFormEach.keepAsDefaults({ activeCourse: CID, newCollaboration: 'group' }, none);
    expect(none.criteria.map(c => !!c.gradeIndividually)).toEqual([false, true]);
  });
});
