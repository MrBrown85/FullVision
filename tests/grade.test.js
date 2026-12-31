/**
 * grade: the tests that were tests/grade-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import './helpers/page-names.js';
import { afterEach, describe, expect, it } from 'vitest';

describe('grade-report', () => {
  /**
   * The Grade Report (shared/grade-report.ts): a row per assessment this
   * term, a summary by category and the term grade, and the Feedback
   * Pages. One Report prints its parts with these pieces.
   */

  const G = GradeReport;

  const keep = {};
  afterEach(() => {
    Object.keys(keep).forEach(k => {
      globalThis[k] = keep[k];
      delete keep[k];
    });
  });

  describe('options', () => {
    it('fills the defaults and keeps only known choices', () => {
      expect(G.options(null)).toEqual({
        summary: true,
        ungraded: true,
        numbers: false,
        order: 'oldest',
        name: 'preferred',
        feedback: false,
        rubrics: true,
        comments: true,
        observations: false,
        termComment: false,
        range: 'all',
        missingOnly: false,
      });
      expect(
        G.options({
          summary: false,
          ungraded: false,
          numbers: true,
          comment: true,
          order: 'newest',
          name: 'first',
          junk: 1,
        }),
      ).toEqual({
        summary: false,
        ungraded: false,
        numbers: true,
        order: 'newest',
        name: 'first',
        feedback: false,
        rubrics: true,
        comments: true,
        observations: false,
        termComment: false,
        range: 'all',
        missingOnly: false,
      });
    });

    it('keeps the Feedback Pages choices when they are true or false, nothing else', () => {
      const o = G.options({ feedback: true, rubrics: false, comments: false, observations: true, termComment: 'yes' });
      expect(o).toMatchObject({
        feedback: true,
        rubrics: false,
        comments: false,
        observations: true,
        termComment: false,
      });
      expect(G.options({ feedback: 1 }).feedback).toBe(false);
    });
  });
});
