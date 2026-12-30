/**
 * The review proofs for S2-F1 and S2-F2, kept (student page build plan):
 * Progress Reports, the Assessments list with its Feedback Pages, the rubric
 * handout, the Term Questionnaire, Generate and the phone copies, in a class
 * that holds grades. Demo Mode's Science 8, graded through the one grader.
 *
 * One storm of grade writes (every kind: marks, points, levels, comments,
 * ticks, Went Beyond, overall comments, then notes) over a few students,
 * and one before/after drawing of every surface, carry these proofs:
 *
 * 1 (S2-F1 1, S2-F2 U1) Every grade turned into a draft: Progress Reports,
 *   the Assessments list with its Feedback Pages, the handout, the questionnaire,
 *   Generate and every phone copy are what they were, and none holds a draft's
 *   words; Print Grades moves.
 * 2 (S2-F1 2, S2-F2 U2) Nothing kept from all-work readings (the grader's
 *   preview for every student, Print Grades) reaches a report; the grader's
 *   preview still reads all work after the questionnaire was drawn.
 * 3 (S2-F1 3, S2-F2 U3) Grades never returned, with comments and notes:
 *   nowhere.
 * 4 (S2-F2 U4) A Note for the Report changed on returned work with a draft
 *   on top: no draft comment shows, and the note does (a note has no draft
 *   state of its own; whether it waits for the next Return, as Colin ruled on
 *   Nov 10, needs the returned copy to keep the note: a database change, not
 *   in this PR). The reports and the handout do not print it.
 * 5 The surfaces left on all work (Print Grades, Export) are the same in a
 *   holding class with drafts as in a class that returns at once.
 * 6 Delete Rubric counts the students whose scores it deletes: all work,
 *   drafts included (teacher/rubric-bank.ts deleteImpact).
 * 7 The handout's Printed and Changed Since Printed marks never throw and
 *   never stop a page: with the Draft and Returned rows not loaded there is
 *   no mark, and once they load the marks are drawn again.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { U, signIn, seedClass, clearClass } from './helpers/pin-save-paths.js';

describe('ReportScores.ready', () => {
  const withStub = (fn, body) => {
    const real = window.getReturnedScores;
    window.getReturnedScores = fn;
    try {
      return body();
    } finally {
      window.getReturnedScores = real;
    }
  };

  it('answers no only for the data layer’s not-loaded refusal', () => {
    const refusal = () => {
      throw Object.assign(new Error('has not loaded'), { code: 'RETURNED_NOT_LOADED' });
    };
    expect(withStub(refusal, () => ReportScores.ready('c'))).toBe(false);
    expect(
      withStub(
        () => ({}),
        () => ReportScores.ready('c'),
      ),
    ).toBe(true);
  });

  it('lets any other error surface: a fault is never shown as loading', () => {
    const fault = () => {
      throw new TypeError("Cannot read properties of undefined (reading 'returned_copy')");
    };
    expect(() => withStub(fault, () => ReportScores.ready('c'))).toThrow(TypeError);
    // Even one worded like the refusal, without its code.
    const lookalike = () => {
      throw new Error('which of its grades are returned has not loaded');
    };
    expect(() => withStub(lookalike, () => ReportScores.ready('c'))).toThrow(/has not loaded/);
    expect(ReportScores.running()).toBe(null);
  });

  it('the data layer’s refusal carries the code', () => {
    const LIVE = U(2);
    seedClass(LIVE, { students: [{ id: U(12), firstName: 'Ava', lastName: 'Test' }] });
    const session = signIn();
    const was = globalThis.getReturnSettings;
    globalThis.getReturnSettings = () => ({ student_page: true, return_grades: 'on_return' });
    try {
      delete _gradeReturnsLoadedFor[LIVE];
      delete _returnedSets[LIVE];
      let caught = null;
      try {
        getReturnedScores(LIVE);
      } catch (e) {
        caught = e;
      }
      expect(caught && caught.code).toBe('RETURNED_NOT_LOADED');
      expect(ReportScores.ready(LIVE)).toBe(false);
    } finally {
      globalThis.getReturnSettings = was;
      session.signOut();
      clearClass(LIVE);
    }
  });
});
