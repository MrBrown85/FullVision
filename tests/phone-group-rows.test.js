/**
 * The phone grader on group work graded two ways (G4 of docs/plans/graded-for-plan.md): what a group's card draws
 * (teacher-mobile/grade-group-rows.js), why Missing and Excused can't be picked (grade-group-moves.js), and the
 * Grader's row action (Grader.apartOnRow in shared/grader.js) with the real writer. The screen itself, its menus, the
 * question and Undo are walked in e2e/phone-group-rows.spec.js.
 */
import './setup-mobile.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { U, seedClass, clearClass } from './helpers/pin-save-paths.js';

const CID = U(1);
const LAB = U(31);
const TALK = U(32);
const NOTES = U(41);
const SIM = U(42);
const RUB = U(45);
const T1 = U(51);
const T2 = U(52);
const [S1, S2, S3, S4] = [101, 102, 103, 104].map(U);
const RUBRIC = {
  id: RUB,
  name: 'Jigsaw',
  criteria: [
    { id: NOTES, name: 'Notes and Highlights', tagIds: [T1], levels: {} },
    { id: SIM, name: 'Simulation', tagIds: [T2], levels: {} },
  ],
};
const piece = (id, extra) => ({
  id,
  title: 'Jigsaw',
  date: '2026-11-03',
  type: 'summative',
  tagIds: [T1, T2],
  collaboration: 'group',
  groups: [[S1, S2, S3]],
  ...extra,
});
let wasDemo;

function seed(lab, talk) {
  seedClass(CID, {
    students: [S1, S2, S3, S4].map((id, i) => ({ id, firstName: 'Kid' + i, lastName: 'Test' })),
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
    assessments: [piece(LAB, { rubricId: RUB, ...lab }), piece(TALK, { ...talk })],
  });
}
const a = aid => getAssessments(CID).find(x => x.id === aid);
const st = sid => getStudents(CID).find(x => x.id === sid);
const unit = {
  view: { group: { kind: 'group', index: 0, members: [S1, S2, S3] }, members: [S1, S2, S3], linked: [S1, S2, S3] },
};
const lvl = (sid, aid, row, v) => Grader.setLevel(CID, sid, aid, row, v, 0);
const level = (sid, aid, row) =>
  ((getScores(CID)[sid] || []).find(e => e.assessmentId === aid && e.tagId === row) || {}).score || 0;
// The setup's document is a stub, so the card is read through linkedom.
function drawn(aid) {
  const html = MGroupRows.marks(CID, st(S1), a(aid), unit, '<p class="today"></p>');
  return parseHTML('<html><body><div id="box">' + html + '</div></body></html>').document.getElementById('box');
}
const rowsOf = part =>
  [...part.querySelectorAll('.m-score-group')].map(
    g =>
      (g.getAttribute('data-critid') || g.querySelector('[data-tid]').getAttribute('data-tid')) +
      '@' +
      (g.getAttribute('data-sid') || g.querySelector('[data-sid]').getAttribute('data-sid')),
  );

beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
});
afterEach(() => {
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

describe("a group's card", () => {
  it('is drawn as always on a piece with neither key, and on a student’s own card', () => {
    seed();
    expect(MGroupRows.marks(CID, st(S1), a(LAB), unit, 'TODAY')).toBe('TODAY');
    seed({ eachStudent: [NOTES] });
    expect(MGroupRows.marks(CID, st(S4), a(LAB), { st: st(S4) }, 'TODAY')).toBe('TODAY');
    expect(MGroupRows.on(CID, a(LAB), { st: st(S4) })).toBe(false);
  });

  it("has The Group's row once, then each member's own row, drawn for that member", () => {
    seed({ eachStudent: [NOTES] });
    const box = drawn(LAB);
    expect(box.querySelector('.today')).toBe(null);
    const parts = [...box.querySelectorAll('.m-gr-part')];
    expect(parts.map(p => p.querySelector('.m-gr-name').textContent)).toEqual([
      'The Group',
      'Kid0 Test',
      'Kid1 Test',
      'Kid2 Test',
    ]);
    expect(rowsOf(parts[0])).toEqual([SIM + '@' + S1]);
    expect(parts.slice(1).map(rowsOf)).toEqual([[NOTES + '@' + S1], [NOTES + '@' + S2], [NOTES + '@' + S3]]);
    // ⋯ on the group's row only: an Each Student row has nobody to take apart.
    expect([...box.querySelectorAll('.m-gr-more')].map(b => b.getAttribute('data-row'))).toEqual([SIM]);
  });

  it('draws a group row for a member not apart on it, and the row again in the part of the member who is', () => {
    seed({ eachStudent: [NOTES], apart: { [S1]: [SIM] } });
    const parts = [...drawn(LAB).querySelectorAll('.m-gr-part')];
    expect(rowsOf(parts[0])).toEqual([SIM + '@' + S2]);
    expect(rowsOf(parts[1])).toEqual([NOTES + '@' + S1, SIM + '@' + S1]);
    expect(parts[1].querySelector('.m-gr-more').getAttribute('data-sid')).toBe(S1);
  });

  it('works the same on a piece scored by competency', () => {
    seed({}, { eachStudent: [T1] });
    const parts = [...drawn(TALK).querySelectorAll('.m-gr-part')];
    expect(rowsOf(parts[0])).toEqual([T2 + '@' + S1]);
    expect(rowsOf(parts[2])).toEqual([T1 + '@' + S2]);
    expect(parts[0].querySelector('.m-gr-more').getAttribute('data-row')).toBe(T2);
  });

  it('gives each member the grade calc.js gives them, and leaves out a member with no rows of their own', () => {
    seed({ apart: { [S2]: [SIM] } });
    lvl(S1, LAB, SIM, 3);
    lvl(S1, LAB, NOTES, 3);
    const parts = [...drawn(LAB).querySelectorAll('.m-gr-part')];
    // The Group, then only the member apart: the others have no rows of their own.
    expect(parts.length).toBe(2);
    const cell = assessmentCellValue(CID, S2, a(LAB));
    expect(cell.kind).toBe('level');
    const head = parts[1].querySelector('.m-gr-overall');
    expect(head.textContent).toBe(levelWord(CID, cell.level) + ' (' + cell.text + ')');
    // S2 has the group's Notes and nothing on Simulation: the blank row is left out of their grade.
    expect(level(S2, LAB, NOTES)).toBe(3);
    expect(level(S2, LAB, SIM)).toBe(0);
    expect(head.textContent).toBe('Proficient (' + formatLevel(CID, 3) + ')');
  });

  it('follows the class’s grading style: a Letter class shows the figure without a proficiency word', () => {
    seed({ apart: { [S2]: [SIM] } });
    lvl(S1, LAB, NOTES, 3);
    const wasCourse = COURSES[CID];
    COURSES[CID] = { ...(wasCourse || { id: CID }), gradingSystem: 'letter' };
    try {
      const head = [...drawn(LAB).querySelectorAll('.m-gr-part')][1].querySelector('.m-gr-overall');
      expect(head.textContent).toBe(assessmentCellValue(CID, S2, a(LAB)).text);
      expect(head.textContent).not.toMatch(/Proficient/);
    } finally {
      COURSES[CID] = wasCourse;
    }
  });

  it("says why above today's rows when the piece's rubric is not loaded", () => {
    seed({ eachStudent: [NOTES] });
    saveRubrics(CID, []);
    const html = MGroupRows.marks(CID, st(S1), a(LAB), unit, 'TODAY');
    expect(html).toBe(
      '<p class="m-gr-note">The rubric for this piece has not loaded yet, so levels here are not copied to the group.</p>TODAY',
    );
  });
});

describe('the Grader’s row actions', () => {
  it('take a member apart with no score moving, and put them back with the group’s mark', () => {
    seed({ eachStudent: [NOTES] });
    lvl(S1, LAB, SIM, 3);
    expect(Grader.apartOnRow(CID, LAB, S2, SIM, true)).toBe(true);
    expect(level(S2, LAB, SIM)).toBe(3);
    lvl(S2, LAB, SIM, 2);
    expect(level(S1, LAB, SIM)).toBe(3);
    expect(backToGroupOnRowSource(CID, LAB, S2, SIM)).toBe(S1);
    expect(Grader.apartOnRow(CID, LAB, S2, SIM, false)).toBe(true);
    expect(level(S2, LAB, SIM)).toBe(3);
    expect(isApartOnRow(CID, a(LAB), S2, SIM)).toBe(false);
  });

  it('are refused while the rubric is not loaded, and nothing moves', () => {
    seed({ eachStudent: [NOTES], apart: { [S2]: [SIM] } });
    lvl(S1, LAB, SIM, 3);
    lvl(S2, LAB, SIM, 2);
    const rubrics = getRubrics(CID);
    saveRubrics(CID, []);
    expect(MGroupRows.blocked(CID, a(LAB))).toBe(true);
    expect(Grader.apartOnRow(CID, LAB, S2, SIM, false)).toBe(false);
    expect(level(S2, LAB, SIM)).toBe(2);
    saveRubrics(CID, rubrics);
    expect(MGroupRows.blocked(CID, a(LAB))).toBe(false);
  });
});

describe('why Missing and Excused cannot be picked', () => {
  it('names the member’s own rows that hold something, the rubric not loaded, or a student’s score', () => {
    // Kid1 is apart on Simulation with nothing there: only the row that holds a level is named.
    seed({ eachStudent: [NOTES], apart: { [S2]: [SIM] } });
    expect(MGroupMoves.statusHint(CID, a(LAB), S2, false)).toBe('');
    lvl(S2, LAB, NOTES, 2);
    expect(MGroupMoves.statusHint(CID, a(LAB), S2, false)).toBe(
      '<div class="m-more-hint">Clear Kid1’s Notes and Highlights to mark Missing or Excused.</div>',
    );
    lvl(S2, LAB, SIM, 3);
    expect(MGroupMoves.statusHint(CID, a(LAB), S2, false)).toBe(
      '<div class="m-more-hint">Clear Kid1’s Notes and Highlights and Simulation to mark Missing or Excused.</div>',
    );
    expect(MGroupMoves.statusHint(CID, a(LAB), S4, true)).toBe(
      '<div class="m-more-hint">Clear the score and comment to mark Missing or Excused.</div>',
    );
    seed();
    expect(MGroupMoves.statusHint(CID, a(LAB), S2, false)).toBe('');
    seed({ eachStudent: [NOTES] });
    saveRubrics(CID, []);
    expect(MGroupMoves.statusHint(CID, a(LAB), S2, false)).toBe(
      '<div class="m-more-hint">The rubric for this piece has not loaded yet, so Missing and Excused can’t be set yet.</div>',
    );
  });
});
