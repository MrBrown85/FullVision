/**
 * Grade Individually on the assessment form, G2 (docs/plans/graded-for-plan.md; teacher/assign-form-each.js). The
 * tick under each row of a pair or group piece: what it draws, what the form holds, and what Save writes through the
 * group-row writers (rule 5: ticking changes no score; rule 6: unticking asks first when a member would take the
 * group's mark, and Undo puts the row and the marks back; members who only keep their own are named after Save, with
 * Undo, and nothing is asked). Save stops at the tick when the rubric is not loaded, the Undo joins GradeChange's in
 * one message, and Edit a Copy's criteria take their original's tick. Demo Mode writes, as G1's tests do.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';
import { U, seedClass, clearClass } from './helpers/pin-save-paths.js';

const CID = U(1);
const LAB = U(31); // rubric piece: Notes and Highlights (each student's) and Simulation (the group's)
const TALK = U(32); // scored by competency
const NOTES = U(41);
const SIM = U(42);
const K_NOTES = U(43);
const RUB = U(45);
const T1 = U(51);
const T2 = U(52);
const [S1, S2, S3, S4, S5] = [101, 102, 103, 104, 105].map(U);
const RUBRIC = {
  id: RUB,
  name: 'Jigsaw',
  criteria: [
    { id: NOTES, name: 'Notes and Highlights', levels: {}, checks: [{ id: K_NOTES, level: 3, label: 'Cites' }] },
    { id: SIM, name: 'Simulation <b>', levels: {}, checks: [] },
  ],
};
const piece = (id, extra) => ({
  id,
  title: 'Jigsaw',
  date: '2026-11-03',
  type: 'summative',
  tagIds: [T1, T2],
  collaboration: 'group',
  groups: [
    [S1, S2, S3],
    [S4, S5],
  ],
  ...extra,
});
let wasDemo;
let ps;
let stubDocument;

function seed(extra = {}) {
  seedClass(CID, {
    students: [S1, S2, S3, S4, S5].map((id, i) => ({ id, firstName: 'Kid' + i, lastName: 'Test' })),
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
    rubrics: extra.noRubric ? [] : [structuredClone(RUBRIC)],
    assessments: [piece(LAB, { rubricId: RUB, eachStudent: [NOTES], ...extra.lab }), piece(TALK, extra.talk)],
  });
}
const lvl = (sid, aid, row, v) => upsertScore(CID, sid, aid, row, v, '2026-11-03', 'summative', '');
const levelOf = (sid, aid, row) =>
  ((getScores(CID)[sid] || []).find(e => e.assessmentId === aid && e.tagId === row) || {}).score || 0;
const stored = aid => getAssessments(CID).find(a => a.id === aid);

/* The form's rows drawn as the chosen rubric (or the Competency Rubric), into the page so a press finds them. */
function draw(kind = 'rubric', rows = RUBRIC.criteria) {
  const opts = AssignFormEach.gridOpts(ps, kind);
  document.body.innerHTML = opts.rowExtra ? rows.map(c => opts.rowExtra(c)).join('') : '';
  return document.querySelectorAll('.af-each');
}
const tick = id => [...document.querySelectorAll('.af-each')].find(b => b.dataset.eachRow === id);
// The page's click goes to AssignFormEach.press (its click listener is checked in e2e/graded-for-form.spec.js).
const press = id => AssignFormEach.press(ps, id);
/** @param {string} mode */
function scoring(mode) {
  document.body.innerHTML = '<input type="hidden" id="af-scoremode">';
  document.getElementById('af-scoremode').value = mode;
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

describe('the tick', () => {
  it('is drawn under each row of pair or group work, showing the saved setting, the name through esc', () => {
    const ticks = draw();
    expect(ticks.length).toBe(2);
    expect(tick(NOTES).getAttribute('aria-checked')).toBe('true');
    expect(tick(NOTES).classList.contains('is-on')).toBe(true);
    expect(tick(SIM).getAttribute('aria-checked')).toBe('false');
    expect(tick(SIM).getAttribute('role')).toBe('checkbox');
    expect(tick(SIM).textContent).toBe('Grade Individually');
    expect(tick(SIM).getAttribute('aria-label')).toBe('Grade Individually: Simulation <b>');
    expect(document.querySelector('b')).toBeNull();
  });

  it('is not drawn on Individual work, on Points or Complete/Incomplete, nor in the Rubric Bank’s editor', () => {
    ps.newCollaboration = 'individual';
    expect(draw().length).toBe(0);
    ps.newCollaboration = 'pair';
    scoring('points');
    expect(AssignFormEach.gridOpts(ps, 'rubric').rowExtra).toBeUndefined();
    scoring('complete');
    expect(AssignFormEach.gridOpts(ps, 'rubric').rowExtra).toBeUndefined();
    scoring('competencies');
    expect(AssignFormEach.gridOpts(ps, 'tags').rowExtra).toBeDefined();
    document.body.innerHTML = '';
    expect(AssignFormEach.blankTick(ps, RUBRIC.criteria[0], 0)).toContain('af-each');
    ps._blank = { host: 'modal' };
    expect(AssignFormEach.blankTick(ps, RUBRIC.criteria[0], 0)).toBe('');
  });

  it('a press is held by the form until Save; pressing back leaves the form as it opened', () => {
    draw();
    const start = AssignFormEach.snapshot(ps);
    press(SIM);
    expect(tick(SIM).getAttribute('aria-checked')).toBe('true');
    expect(AssignFormEach.snapshot(ps)).not.toBe(start);
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
    press(SIM);
    expect(tick(SIM).getAttribute('aria-checked')).toBe('false');
    expect(AssignFormEach.snapshot(ps)).toBe(start);
  });

  it('a new form, or another piece’s, starts from what that piece has saved', () => {
    draw();
    press(SIM);
    ps._editingAssessId = null;
    draw();
    expect([tick(NOTES), tick(SIM)].map(b => b.getAttribute('aria-checked'))).toEqual(['false', 'false']);
  });
});

describe('Save', () => {
  it('a row ticked is graded for each student, and no score changes (rule 5)', () => {
    lvl(S1, LAB, SIM, 3);
    const before = JSON.stringify(getScores(CID));
    draw();
    press(SIM);
    expect(showConfirm).not.toHaveBeenCalled();
    expect(AssignFormEach.save(ps, LAB, () => {})).toBeNull();
    expect(stored(LAB).eachStudent.slice().sort()).toEqual([NOTES, SIM].sort());
    expect(JSON.stringify(getScores(CID))).toBe(before);
  });

  it('a row unticked with no marks on it asks nothing and goes back to the group', () => {
    draw();
    press(NOTES);
    expect(showConfirm).not.toHaveBeenCalled();
    expect(AssignFormEach.save(ps, LAB, () => {})).toBeNull();
    expect(stored(LAB).eachStudent || []).toEqual([]);
  });

  it('back to the group asks first, naming who takes the mark; Cancel leaves the tick on', () => {
    lvl(S1, LAB, NOTES, 3);
    draw();
    press(NOTES);
    expect(showConfirm).toHaveBeenCalledTimes(1);
    const [title, message, ok] = showConfirm.mock.calls[0];
    expect(title).toBe('Grade Notes and Highlights as a Group?');
    expect(message).toBe(
      'On “Jigsaw”, Kid1 Test and Kid2 Test have no mark on Notes and Highlights yet and will take the group’s ' +
        'mark when you save. This changes students’ grades. You can undo it.',
    );
    expect(ok).toBe('Grade as a Group');
    // Cancel: the dialog's callback never runs.
    expect(tick(NOTES).getAttribute('aria-checked')).toBe('true');
    AssignFormEach.save(ps, LAB, () => {});
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
    expect(levelOf(S2, LAB, NOTES)).toBe(0);
  });

  it('on Yes, Save gives members with nothing the group’s mark, and Undo puts the row and the marks back', () => {
    lvl(S1, LAB, NOTES, 3);
    saveRubricCriterionComment(CID, S1, LAB, NOTES, 'Good notes');
    setRubricCheck(CID, S1, LAB, K_NOTES, true);
    draw();
    press(NOTES);
    showConfirm.mock.calls[0][4]();
    expect(tick(NOTES).getAttribute('aria-checked')).toBe('false');
    const redraw = vi.fn();
    // Save gives back its Undo for the one message (toast() shows it alone).
    AssignFormEach.toast(AssignFormEach.save(ps, LAB, redraw));
    expect(stored(LAB).eachStudent || []).toEqual([]);
    expect([S2, S3].map(s => levelOf(s, LAB, NOTES))).toEqual([3, 3]);
    expect(getRubricCheckIds(CID, S2, LAB)).toEqual([K_NOTES]);
    expect(getRubricCriterionComment(CID, S2, LAB, RUBRIC.criteria[0])).toBe('Good notes');
    expect(showUndoToast).toHaveBeenCalledTimes(1);
    expect(showUndoToast.mock.calls[0][0]).toBe('Notes and Highlights is graded as a group again.');
    expect(getRubricCriterionComment(CID, S1, LAB, RUBRIC.criteria[0])).toBe('Good notes');

    showUndoToast.mock.calls[0][1]();
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
    expect([S1, S2, S3].map(s => levelOf(s, LAB, NOTES))).toEqual([3, 0, 0]);
    expect([S2, S3].map(s => getRubricCriterionComment(CID, s, LAB, RUBRIC.criteria[0]) || '')).toEqual(['', '']);
    expect([S2, S3].map(s => getRubricCheckIds(CID, s, LAB))).toEqual([[], []]);
    expect(getRubricCriterionComment(CID, S1, LAB, RUBRIC.criteria[0])).toBe('Good notes');
    expect(redraw).toHaveBeenCalled();
  });

  it('marks that differ and no grade moves: nothing is asked; after Save, who keeps their own, with Undo', () => {
    lvl(S1, LAB, NOTES, 3);
    lvl(S2, LAB, NOTES, 2);
    lvl(S3, LAB, NOTES, 2);
    const before = JSON.stringify(getScores(CID));
    draw();
    press(NOTES);
    expect(showConfirm).not.toHaveBeenCalled();
    expect(tick(NOTES).getAttribute('aria-checked')).toBe('false');
    const undo = AssignFormEach.save(ps, LAB, () => {});
    expect(stored(LAB).eachStudent || []).toEqual([]);
    expect(stored(LAB).apart).toEqual({ [S1]: [NOTES], [S2]: [NOTES], [S3]: [NOTES] });
    expect(JSON.stringify(getScores(CID))).toBe(before);
    expect(undo.text).toBe('Kid0 Test, Kid1 Test and Kid2 Test keep their own marks on Notes and Highlights.');
    undo.undo();
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
    expect(stored(LAB).apart).toBeUndefined();
    expect(JSON.stringify(getScores(CID))).toBe(before);
  });

  it('a mark that would move and marks that differ: the question names both, and so does the Undo message', () => {
    lvl(S1, LAB, NOTES, 3);
    lvl(S2, LAB, NOTES, 2);
    lvl(S4, LAB, NOTES, 4);
    draw();
    press(NOTES);
    expect(showConfirm.mock.calls[0][1]).toBe(
      'On “Jigsaw”, Kid4 Test has no mark on Notes and Highlights yet and will take the group’s mark ' +
        'when you save. Kid0 Test and Kid1 Test hold different marks on Notes and Highlights in their group, so ' +
        'each keeps their own and is graded on it alone. This changes students’ grades. You can undo it.',
    );
    showConfirm.mock.calls[0][4]();
    const undo = AssignFormEach.save(ps, LAB, () => {});
    expect(levelOf(S5, LAB, NOTES)).toBe(4);
    // Kid2, with nothing, has no one mark in their group to take.
    expect(levelOf(S3, LAB, NOTES)).toBe(0);
    expect(undo.text).toBe(
      'Notes and Highlights is graded as a group again. Kid0 Test and Kid1 Test keep their own marks on Notes and ' +
        'Highlights.',
    );
    undo.undo();
    expect(levelOf(S5, LAB, NOTES)).toBe(0);
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
  });

  it('on a piece scored by competency the rows are its competencies', () => {
    ps._editingAssessId = TALK;
    const tags = [
      { id: T1, name: 'Evidence' },
      { id: T2, name: 'Perspective' },
    ];
    draw('tags', tags);
    press(T2);
    AssignFormEach.save(ps, TALK, () => {});
    expect(stored(TALK).eachStudent).toEqual([T2]);
  });

  it('switched to Individual, nothing is written', () => {
    draw();
    press(SIM);
    const list = getAssessments(CID);
    list.find(a => a.id === LAB).collaboration = undefined;
    saveAssessments(CID, list);
    AssignFormEach.save(ps, LAB, () => {});
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
  });

  it('a rubric that is not loaded: a sentence under the tick says so, and nothing changes', () => {
    clearClass(CID);
    seed({ noRubric: true });
    draw('tags', [{ id: T1, name: 'Evidence' }]);
    press(T1);
    expect(tick(T1).getAttribute('aria-checked')).toBe('false');
    expect(document.querySelector('.af-each-note').textContent).toBe(
      'This assessment’s rubric isn’t loaded yet, so this can’t be changed. Try again in a moment.',
    );
    expect(AssignFormEach.snapshot(ps)).toBe('[]');
  });

  it('a rubric that goes unloaded before Save: Save stops at the tick with the sentence, and nothing is written', () => {
    draw();
    press(SIM);
    expect(AssignFormEach.ok(ps)).toBe(true);
    const focused = vi.spyOn(tick(SIM), 'focus');
    saveRubrics(CID, []);
    expect(AssignFormEach.ok(ps)).toBe(false);
    expect(document.querySelector('.af-each-note').textContent).toBe(
      'This assessment’s rubric isn’t loaded yet, so this can’t be changed. Try again in a moment.',
    );
    expect(focused).toHaveBeenCalled();
    expect(stored(LAB).eachStudent).toEqual([NOTES]);
    // With nothing changed on the form, Save goes ahead.
    press(SIM);
    expect(AssignFormEach.ok(ps)).toBe(true);
  });

  it('Edit a Copy: the copy’s criteria take their original’s tick, on unscored work too', () => {
    const COPY = U(46);
    const [C_NOTES, C_SIM] = [U(47), U(48)];
    AssignFormEach.copied(ps, { [C_NOTES]: NOTES, [C_SIM]: SIM });
    const copy = {
      id: COPY,
      name: 'Jigsaw · Copy',
      criteria: [
        { id: C_NOTES, name: 'Notes and Highlights', levels: {}, checks: [] },
        { id: C_SIM, name: 'Simulation', levels: {}, checks: [] },
      ],
    };
    draw('rubric', copy.criteria);
    expect([tick(C_NOTES), tick(C_SIM)].map(b => b.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    // Pressing it back leaves the form as it opened: the copy's tick was not a change.
    expect(AssignFormEach.snapshot(ps)).toBe('[]');
    // Saved with the copy as its rubric, the piece grades the copy's row for each student.
    saveRubrics(CID, getRubrics(CID).concat([copy]));
    const list = getAssessments(CID);
    list.find(a => a.id === LAB).rubricId = COPY;
    saveAssessments(CID, list);
    expect(AssignFormEach.save(ps, LAB, () => {})).toBeNull();
    expect(stored(LAB).eachStudent).toContain(C_NOTES);
    expect(stored(LAB).eachStudent).not.toContain(C_SIM);
  });
});

describe('one Undo message for one Save', () => {
  it('with a Factor change, GradeChange names both and its Undo undoes both', () => {
    const before = structuredClone(stored(LAB));
    const after = { ...before, weight: 2 };
    const list = getAssessments(CID);
    list.find(a => a.id === LAB).weight = 2;
    saveAssessments(CID, list);
    const rowUndo = { text: 'Notes and Highlights is graded as a group again.', undo: vi.fn() };
    const redraw = vi.fn();
    GradeChange.offerUndo(CID, before, after, redraw, rowUndo);
    expect(showUndoToast).toHaveBeenCalledTimes(1);
    expect(showUndoToast.mock.calls[0][0]).toBe(
      'Changed the Factor of “Jigsaw”. Notes and Highlights is graded as a group again.',
    );
    showUndoToast.mock.calls[0][1]();
    expect(rowUndo.undo).toHaveBeenCalledTimes(1);
    expect(stored(LAB).weight).toBeUndefined();
    expect(redraw).toHaveBeenCalled();
  });

  it('with no grade-moving change, the row’s Undo shows alone', () => {
    const rowUndo = { text: 'Kid0 Test and Kid1 Test keep their own marks on Simulation.', undo: vi.fn() };
    GradeChange.offerUndo(CID, stored(LAB), stored(LAB), () => {}, rowUndo);
    expect(showUndoToast).toHaveBeenCalledWith(rowUndo.text, rowUndo.undo);
    showUndoToast.mockClear();
    GradeChange.offerUndo(CID, stored(LAB), stored(LAB), () => {}, null);
    expect(showUndoToast).not.toHaveBeenCalled();
  });
});
