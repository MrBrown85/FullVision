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
  tick,
  typeAndLeave,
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

const K_SIM = U(46);

/* `jordanOwn`: what Jordan holds on Simulation besides his Developing; `opts.jordan` his level there (0 for none),
   `opts.group` the group's mark (Priya's and Liam's), `opts.ticks` the class's ticked boxes (`opts.style` 'advanced' to draw them), `opts.apart` who is apart
   on which rows. */
function seed(jordanOwn, opts = {}) {
  const group = opts.group === undefined ? entry(SIM, 3, GROUP_MARK) : opts.group;
  const mine =
    opts.jordan === 0 ? (jordanOwn ? [entry(SIM, 0, jordanOwn)] : []) : [entry(SIM, opts.jordan || 2, jordanOwn)];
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
          ...(opts.style ? { style: opts.style } : {}),
          criteria: [
            { id: NOTES, name: 'Notes and Highlights', tagIds: [T1], levels: {} },
            {
              id: SIM,
              name: 'Simulation',
              tagIds: [T2],
              levels: {},
              checks: [{ id: K_SIM, level: 3, label: 'Takes part' }],
            },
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
          apart: opts.apart || { [JORDAN]: [SIM] },
        },
      ],
      scores: {
        [PRIYA]: [entry(NOTES, 3)].concat(group ? [group] : []),
        [JORDAN]: [entry(NOTES, 4)].concat(mine),
        [LIAM]: [entry(NOTES, 2)].concat(group ? [group] : []),
      },
      rubricChecks: opts.ticks || {},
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

describe('a member apart on a group’s row keeps what the group gave him, shown and his to change', () => {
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
  const box = (overlay, kind) =>
    overlay.querySelector('.gf-notes textarea[data-gr-note="' + kind + '"][data-sid="' + JORDAN + '"]');
  const rowOf = sid => getScores(CID)[sid].find(e => e.tagId === SIM);
  const sentFor = sid =>
    session
      .sent()
      .filter(([name, p]) => name === 'upsert_rubric_score' && p.p_enrollment_id === sid && p.p_criterion_id === SIM);

  it('his comment and Went Beyond show under the row; clearing them writes for him alone, on the server too', () => {
    session = signIn();
    const overlay = openGrader(seed(GROUP_MARK, { jordan: 3 }), CID, LAB, PRIYA);
    expect(box(overlay, 'work').value).toBe(GROUP_MARK.critNote);
    expect(box(overlay, 'beyond').value).toBe(GROUP_MARK.critBeyond);
    expect(box(overlay, 'work').getAttribute('aria-label')).toBe('Comment on Simulation for Jordan Kim');
    typeAndLeave(box(overlay, 'work'), '');
    typeAndLeave(box(overlay, 'beyond'), '');
    expect([rowOf(JORDAN).critNote || '', rowOf(JORDAN).critBeyond || '']).toEqual(['', '']);
    expect(serverRow(session.sent(), GROUP_MARK)).toEqual({ value: 3, comment: '', beyond: '' });
    // The copy skips him there: Priya and Liam keep the group's, and nothing was sent for them.
    for (const sid of [PRIYA, LIAM]) {
      expect([rowOf(sid).critNote, rowOf(sid).critBeyond]).toEqual([GROUP_MARK.critNote, GROUP_MARK.critBeyond]);
      expect(sentFor(sid)).toEqual([]);
    }
  });

  it('his own ticks, under the group’s while the checklist is open; untick is his alone', () => {
    session = signIn();
    const ticks = { [PRIYA + ':' + LAB]: [K_SIM], [JORDAN + ':' + LAB]: [K_SIM], [LIAM + ':' + LAB]: [K_SIM] };
    const overlay = openGrader(seed(GROUP_MARK, { jordan: 3, ticks, style: 'advanced' }), CID, LAB, PRIYA);
    const sim = () => overlay.querySelector('.grdt-crit[data-critid="' + SIM + '"]');
    const chip = sim().querySelector('.rsg-checks-btn');
    if (chip.getAttribute('aria-expanded') !== 'true') click(chip);
    expect(Array.from(sim().querySelectorAll('.gf-checks-who')).map(p => p.textContent)).toEqual([
      'Group 1’s Checklist',
      'Jordan Kim’s Checklist',
    ]);
    const his = sim().querySelector('.gf-apart-checks input[data-gr-tick="' + K_SIM + '"][data-sid="' + JORDAN + '"]');
    expect(his.hasAttribute('checked')).toBe(true);
    tick(his, false);
    expect(getRubricCheckIds(CID, JORDAN, LAB)).toEqual([]);
    expect(getRubricCheckIds(CID, PRIYA, LAB)).toEqual([K_SIM]);
    expect(getRubricCheckIds(CID, LIAM, LAB)).toEqual([K_SIM]);
  });

  it('the Overall Comment is named for the group, as it is the group’s', () => {
    session = signIn();
    const overlay = openGrader(seed(undefined, { apart: { [PRIYA]: [SIM] } }), CID, LAB, PRIYA);
    const overall = overlay.querySelector('textarea[data-action-blur="rsgOverallComment"]');
    expect(overall.getAttribute('placeholder')).toBe('Add an overall comment for Group 1');
  });
});

describe('what Back to Group Grade on a row says it moves (the phone says the same)', () => {
  afterEach(() => {
    clearClass(CID);
    localStorage.clear();
  });
  const says = (jordanOwn, opts) => {
    seed(jordanOwn, opts)();
    return GraderRowBack.sentence(CID, _assessmentById(CID, LAB), JORDAN, SIM);
  };
  const tick = sids => Object.fromEntries(sids.map(s => [s + ':' + LAB, [K_SIM]]));

  it('a level, and the comment and Went Beyond he takes', () => {
    expect(says(undefined)).toBe(
      'Jordan’s Developing on Simulation becomes Group 1’s Proficient. Jordan takes Group 1’s comment there. ' +
        'Jordan takes Group 1’s Went Beyond note there.',
    );
  });
  it('his own comment and Went Beyond replaced', () => {
    expect(says({ critNote: 'Mine.', critBeyond: 'Also mine.' })).toBe(
      'Jordan’s Developing on Simulation becomes Group 1’s Proficient. Jordan’s comment there is replaced by Group 1’s. ' +
        'Jordan’s Went Beyond note there is replaced by Group 1’s.',
    );
  });
  it('the same level: only his comment and Went Beyond, cleared when the group has none', () => {
    expect(says({ critNote: 'Mine.', critBeyond: 'Also mine.' }, { jordan: 3, group: entry(SIM, 3) })).toBe(
      'Jordan’s comment on Simulation is cleared, as Group 1 has none. ' +
        'Jordan’s Went Beyond note there is cleared, as Group 1 has none.',
    );
  });
  it('only the ticked boxes', () => {
    expect(says(undefined, { jordan: 3, group: entry(SIM, 3), ticks: tick([PRIYA, LIAM]) })).toBe(
      'Jordan’s ticked boxes on Simulation become Group 1’s.',
    );
    expect(says(undefined, { jordan: 3, group: entry(SIM, 3), ticks: tick([JORDAN]) })).toBe(
      'Jordan’s ticked boxes on Simulation are cleared, as Group 1 has none.',
    );
  });
  it('no level of his own: he takes the group’s', () => {
    expect(says(undefined, { jordan: 0, group: entry(SIM, 3) })).toBe(
      'Jordan takes Group 1’s Proficient on Simulation.',
    );
  });
  it('the group has a comment but no level: his level is cleared', () => {
    expect(says(undefined, { group: entry(SIM, 0, { critNote: 'Group words.' }) })).toBe(
      'Jordan’s Developing on Simulation is cleared, as Group 1 has no level there. Jordan takes Group 1’s comment there.',
    );
  });
  it('nothing moves: not asked', () => {
    expect(says(GROUP_MARK, { jordan: 3 })).toBe('');
  });
  it('the whole-student Back to Group Grade names the rows he is apart on', () => {
    seed(undefined)();
    const a = _assessmentById(CID, LAB);
    expect(GraderRowBack.backWords(CID, a, 'Jordan', 'Group 1', JORDAN)).toBe(
      'Jordan’s levels and comments on the group’s rows, and Overall Comment, will be replaced by Group 1’s. ' +
        'Rows graded for each student, and Simulation, where Jordan is graded separately, stay Jordan’s own.',
    );
    expect(GraderRowBack.backWords(CID, a, 'Priya', 'Group 1', PRIYA)).toBe(
      'Jordan’s levels and comments on the group’s rows, and Overall Comment, will be replaced by Group 1’s. '.replace(
        'Jordan',
        'Priya',
      ) + 'Rows graded for each student stay Priya’s own.',
    );
  });
});
