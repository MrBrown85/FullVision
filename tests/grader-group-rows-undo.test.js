/**
 * Back to Group Grade on one row, in the desktop grader (G3; teacher/grader-group-rows-act.js), then Undo: the
 * member's own comment and Went Beyond on that row come back as they were, on the server too.
 *
 * Back to Group Grade copies the group's mark onto the member's row, its comment and Went Beyond with it. Undo
 * puts the level back through Grader.undo, whose upsert_rubric_score sends a comment the member does not hold as
 * null, which the server reads as "keep what you have" (shared/data.js _persistScoreToCanonical). So the group's
 * comment stayed on the server and was back on the member's row after a reload. Undo now writes the member's own
 * comment and Went Beyond back explicitly, '' when they had none, as clearing a comment does.
 *
 * The server here is the recorded RPCs folded in order, with null keeping what it holds: what a reload reads.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  U,
  signIn,
  seedClass,
  clearClass,
  click,
  confirmOk,
  openGrader,
  closePages,
} from './helpers/pin-save-paths.js';

const CID = U(1);
const LAB = U(31);
const NOTES = U(41);
const SIM = U(42);
const RUB = U(45);
const T1 = U(51);
const T2 = U(52);
const [PRIYA, JORDAN, LIAM] = [101, 102, 103].map(U);

const entry = (tagId, score, extra) => ({
  id: tagId,
  assessmentId: LAB,
  tagId,
  score,
  date: '2026-11-03',
  type: 'summative',
  note: '',
  ...extra,
});
const GROUP_MARK = { critNote: 'Clear steps for the group.', critBeyond: 'Ran a second trial.' };

function seed(jordanOwn) {
  return () =>
    seedClass(CID, {
      students: [
        { id: PRIYA, firstName: 'Priya', lastName: 'Kaur' },
        { id: JORDAN, firstName: 'Jordan', lastName: 'Kim' },
        { id: LIAM, firstName: 'Liam', lastName: 'Chen' },
      ],
      learningMaps: {
        subjects: [],
        sections: [
          {
            id: U(60),
            name: 'Inquiry',
            tags: [
              { id: T1, label: 'Evidence', text: 'Use evidence' },
              { id: T2, label: 'Model', text: 'Use a model' },
            ],
          },
        ],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
      rubrics: [
        {
          id: RUB,
          name: 'Jigsaw',
          criteria: [
            { id: NOTES, name: 'Notes and Highlights', tagIds: [T1], levels: {} },
            { id: SIM, name: 'Simulation', tagIds: [T2], levels: {} },
          ],
        },
      ],
      assessments: [
        {
          id: LAB,
          title: 'Jigsaw',
          date: '2026-11-03',
          type: 'summative',
          tagIds: [T1, T2],
          rubricId: RUB,
          collaboration: 'group',
          groups: [[PRIYA, JORDAN, LIAM]],
          eachStudent: [NOTES],
          apart: { [JORDAN]: [SIM] },
        },
      ],
      scores: {
        [PRIYA]: [entry(NOTES, 3), entry(SIM, 3, GROUP_MARK)],
        [JORDAN]: [entry(NOTES, 4), entry(SIM, 2, jordanOwn)],
        [LIAM]: [entry(NOTES, 2), entry(SIM, 3, GROUP_MARK)],
      },
    });
}

/* What the server holds for Jordan's Simulation after the RPCs so far: each upsert_rubric_score sets the value, and
   sets the comment and Went Beyond unless it sends null for them. */
function serverRow(calls, start) {
  const row = { value: 2, comment: (start && start.critNote) || '', beyond: (start && start.critBeyond) || '' };
  calls
    .filter(([name, p]) => name === 'upsert_rubric_score' && p.p_enrollment_id === JORDAN && p.p_criterion_id === SIM)
    .forEach(([, p]) => {
      if ('p_value' in p && p.p_value != null) row.value = p.p_value;
      if (p.p_comment != null) row.comment = p.p_comment;
      if (p.p_beyond != null) row.beyond = p.p_beyond;
    });
  return row;
}
const localRow = () => {
  const e = (getScores(CID)[JORDAN] || []).find(x => x.assessmentId === LAB && x.tagId === SIM) || {};
  return { value: Number(e.score) || 0, comment: e.critNote || '', beyond: e.critBeyond || '' };
};

describe('Back to Group Grade on a row, then Undo', () => {
  let session;
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    closePages();
    if (session) session.signOut();
    session = null;
    clearClass(CID);
    localStorage.clear();
  });

  function backThenUndo(jordanOwn) {
    session = signIn();
    const overlay = openGrader(seed(jordanOwn), CID, LAB, PRIYA);
    const line = overlay.querySelector('.gf-line[data-sid="' + JORDAN + '"][data-row="' + SIM + '"]');
    expect(line).toBeTruthy();
    click(line.querySelector('[data-gr="apart-menu"]'));
    click(overlay.querySelector('.gf-line[data-sid="' + JORDAN + '"][data-row="' + SIM + '"] [data-gr="back"]'));
    expect(document.querySelector('.confirm-title').textContent).toBe('Back to Group Grade on Simulation in Jigsaw?');
    confirmOk();
    // Back: the group's mark is Jordan's, on the server as here.
    expect(localRow()).toEqual({ value: 3, comment: GROUP_MARK.critNote, beyond: GROUP_MARK.critBeyond });
    expect(serverRow(session.sent(), jordanOwn)).toEqual(localRow());
    executeUndo();
  }

  it('with no comment of his own: Undo clears the group’s comment and Went Beyond from his row', () => {
    backThenUndo(undefined);
    expect(localRow()).toEqual({ value: 2, comment: '', beyond: '' });
    expect(serverRow(session.sent(), undefined)).toEqual({ value: 2, comment: '', beyond: '' });
    expect(isApartOnRow(CID, _assessmentById(CID, LAB), JORDAN, SIM)).toBe(true);
    // The group's own rows keep theirs.
    const priya = getScores(CID)[PRIYA].find(e => e.tagId === SIM);
    expect([priya.critNote, priya.critBeyond]).toEqual([GROUP_MARK.critNote, GROUP_MARK.critBeyond]);
  });

  it('with his own comment and Went Beyond: Undo puts them back', () => {
    const own = { critNote: 'Check your units.', critBeyond: 'Built his own model.' };
    backThenUndo(own);
    expect(localRow()).toEqual({ value: 2, comment: own.critNote, beyond: own.critBeyond });
    expect(serverRow(session.sent(), own)).toEqual({ value: 2, comment: own.critNote, beyond: own.critBeyond });
  });
});
