/** Tests of the old computer app (teacher/), from tests/take-back-data.test.js. They go with it. */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { U, seedClass, clearClass } from './helpers/pin-save-paths.js';

const HELD = { student_page_enabled: true, return_grades: 'on_return' };

describe('Take Back while the grader is open', () => {
  const CID = U(1);
  const AVA = U(11);
  const BEN = U(12);
  const ESSAY = U(31);
  const QUESTION = U(41);

  it("draws the grader's foot and panel again after the grades are taken back", async () => {
    localStorage.clear();
    seedClass(CID, {
      students: [
        { id: AVA, firstName: 'Ava', lastName: 'Adams' },
        { id: BEN, firstName: 'Ben', lastName: 'Brown' },
      ],
      learningMaps: {
        subjects: [],
        sections: [{ id: U(51), name: 'Question', tags: [{ id: QUESTION, label: 'Question', text: 'Ask' }] }],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
      assessments: [{ id: ESSAY, title: 'Essay', tagIds: [QUESTION], date: '2026-10-10', type: 'summative' }],
      courseConfigs: HELD,
    });
    Grader.setLevel(CID, AVA, ESSAY, QUESTION, 3, 0);
    Grader.setLevel(CID, BEN, ESSAY, QUESTION, 2, 0);
    Grader.returnGrades(CID, ESSAY, [AVA, BEN]);
    const refreshed = [];
    window.AssignGraderParts = { _refreshGraderChrome: () => refreshed.push(1) };
    globalThis._invalidateAndRerender = () => {};
    globalThis.showConfirm = (t, m, ok, kind, go) => go();
    const { takeBackPressed } = await loadModule('teacher/take-back-ui.ts');
    expect(takeBackPressed(CID, ESSAY, [AVA, BEN], true)).toBe(true);
    expect(refreshed.length).toBe(1);
    clearClass(CID);
    localStorage.clear();
  });
});
