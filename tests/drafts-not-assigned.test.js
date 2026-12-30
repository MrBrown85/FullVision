/**
 * A Draft is not assigned yet (docs/DECISIONS.md, Nov 16 2026): the shared lists leave it out, it takes no work, Preview
 * as Student reads it as work still to come, and a class load knows it by is_draft
 * (migrations/2026111701_assessment_drafts.sql).
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { U, signIn, seedClass, clearClass } from './helpers/pin-save-paths.js';

const CID = U(1);
const AVA = U(11);
const Q = U(41);
const LAB = U(31);
const QUIZ = U(32);
const PLAN = U(33);
let wasDemo;
let session = null;

const ASSESSMENTS = [
  { id: LAB, title: 'Cell Lab', tagIds: [Q], date: '2026-09-10', display_order: 1 },
  { id: QUIZ, title: 'Cell Quiz', tagIds: [Q], date: '2026-09-20', display_order: 2 },
  { id: PLAN, title: 'Organ Systems Plan', tagIds: [Q], date: '2026-09-01', isDraft: true, display_order: 3 },
];

function seed(extra) {
  seedClass(CID, {
    students: [{ id: AVA, firstName: 'Ava', lastName: 'Adams' }],
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: Q, label: 'Question', text: 'Ask questions' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: structuredClone(ASSESSMENTS),
    scores: { [AVA]: [{ id: U(71), assessmentId: QUIZ, tagId: Q, score: 3, type: 'summative', date: '2026-09-20' }] },
    ...extra,
  });
  _rememberServerState('assessments', CID, structuredClone(ASSESSMENTS));
}

const piece = aid => getAssessments(CID).find(a => a.id === aid);

beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => false;
  localStorage.clear();
  session = signIn();
});
afterEach(() => {
  clearClass(CID);
  session.signOut();
  session = null;
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

describe('a Draft in the shared lists', () => {
  it('getAssignedAssessments leaves Drafts out; with none it is the class’s own list', () => {
    seed();
    expect(getAssignedAssessments(CID).map(a => a.id)).toEqual([LAB, QUIZ]);
    // The same list while nothing changes, so what is kept against it holds.
    expect(getAssignedAssessments(CID)).toBe(getAssignedAssessments(CID));
    const list = getAssessments(CID);
    list.find(a => a.id === PLAN).isDraft = false;
    expect(getAssignedAssessments(CID)).toBe(list);
  });

  it('a Draft takes no work, so it is in no To Grade or Not In', () => {
    seed();
    expect(GraderWork.workOn(CID, piece(PLAN))).toBe(false);
  });

  it('Preview as Student reads a Draft as work students can’t see yet', () => {
    seed();
    let later = null;
    withStudentsToday(CID, () => {
      later = _studentsTodayScope && _studentsTodayScope.later;
    });
    expect(later).toEqual({ [PLAN]: true });
  });
});

describe('the server row', () => {
  it('a class load reads is_draft; a missing one is assigned', () => {
    expect(_assessmentFieldsPatchOf({ title: 'x', isDraft: true }).is_draft).toBe(true);
    expect(_assessmentFieldsPatchOf({ title: 'x' }).is_draft).toBe(false);
  });
});
