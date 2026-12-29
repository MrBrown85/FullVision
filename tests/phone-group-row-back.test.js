/**
 * One row of a group's work on the phone. Undo after Back to Group Grade gives a member back all they had on the row, a
 * Went Beyond note and ticked boxes included. And the card's group part: when it can be marked, and who gets a line.
 */
import './setup-mobile.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { U, seedClass, clearClass } from './helpers/pin-save-paths.js';
import { backToGroupOnRow } from '../data-api/groupRows.ts';
import { lastChange, undoChange } from '../data-api/undo.ts';

const CID = U(1);
const LAB = U(31);
const NOTES = U(41);
const SIM = U(42);
const RUB = U(45);
const T1 = U(51);
const T2 = U(52);
const K1 = U(71);
const [S1, S2, S3] = [101, 102, 103].map(U);
let wasDemo;

function seed(extra) {
  seedClass(CID, {
    students: [S1, S2, S3].map((id, i) => ({ id, firstName: 'Kid' + i, lastName: 'Test' })),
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
    rubrics: [
      {
        id: RUB,
        name: 'Jigsaw',
        criteria: [
          { id: NOTES, name: 'Notes and Highlights', tagIds: [T1], levels: {} },
          { id: SIM, name: 'Simulation', tagIds: [T2], levels: {}, checks: [{ id: K1, text: 'Ran it twice' }] },
        ],
      },
    ],
    assessments: [
      {
        id: LAB,
        title: 'Jigsaw Lab',
        date: '2026-11-03',
        type: 'summative',
        tagIds: [T1, T2],
        collaboration: 'group',
        groups: [[S1, S2, S3]],
        rubricId: RUB,
        eachStudent: [NOTES],
        apart: { [S2]: [SIM] },
        ...extra,
      },
    ],
  });
}
const a = () => getAssessments(CID).find(x => x.id === LAB);
const st = sid => getStudents(CID).find(x => x.id === sid);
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

it('Undo after Back to Group Grade gives back what they had on the row, and takes off what came from the group', () => {
  seed();
  Grader.setLevel(CID, S2, LAB, SIM, 2, 0);
  Grader.setLevel(CID, S1, LAB, SIM, 3, 0);
  Grader.setCriterionComment(CID, S1, LAB, SIM, 'Group note');
  Grader.setWentBeyond(CID, S1, LAB, SIM, 'Group beyond');
  Grader.setTick(CID, S1, LAB, K1, true);
  const on = sid => {
    const row = getScores(CID)[sid].find(each => each.assessmentId === LAB && each.tagId === SIM);
    return [row.score, row.critNote || '', row.critBeyond || '', getRubricCheckIds(CID, sid, LAB)];
  };
  const group = [3, 'Group note', 'Group beyond', [K1]];
  expect(on(S2)).toEqual([2, '', '', []]);
  const cell = { classId: CID, studentId: S2, assessmentId: LAB };
  expect(backToGroupOnRow(cell, SIM)).toBe(true);
  expect(on(S2)).toEqual(group);
  expect(undoChange(lastChange(CID))).not.toBe(null);
  expect(on(S2)).toEqual([2, '', '', []]);
  expect(on(S1)).toEqual(group);
});

describe('what the card reads from G1', () => {
  it('a DIBELS piece is never blocked, as G1 reads it', () => {
    seed({ scoreMode: 'dibels' });
    saveRubrics(CID, []);
    expect(MGroupRows.blocked(CID, a())).toBe(false);
    seed();
    saveRubrics(CID, []);
    expect(MGroupRows.blocked(CID, a())).toBe(true);
  });

  it("the group's row offers no line of one's own for a member apart on it", () => {
    seed();
    const unit = {
      view: { group: { kind: 'group', index: 0, members: [S1, S2, S3] }, members: [S1, S2, S3], linked: [S1, S2, S3] },
    };
    const html = MGroupRows.marks(CID, st(S1), a(), unit, '');
    const doc = parseHTML('<html><body><div id="b">' + html + '</div></body></html>').document;
    const group = doc.querySelector('.m-gr-part:not(.m-gr-member)');
    const lines = [...group.querySelectorAll('.m-crit-own-input')].map(t => t.getAttribute('data-sid'));
    expect(lines).toEqual([S1, S3]);
  });
});
