/** Tests of the old computer app (teacher/), from tests/score.test.js. They go with it. */

import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { assignAll, assignBetween, assignFiles } from './helpers/assign-sources.js';

describe('score-save-parity', () => {
  /**
   * Desktop and phone save a score the same way: the type a new score gets
   * comes from one rule (scoreTypeFor), the one calc.js buckets by, and the
   * phone's status toggle runs the desktop's applyAssignmentStatus.
   */

  const CID = 'test';

  beforeEach(() => {
    _cache.scores[CID] = undefined;
    _cache.assessments[CID] = undefined;
    _cache.statuses[CID] = undefined;
    localStorage.clear();
  });

  describe('No score writer works out the type on its own', () => {
    it.each([...assignFiles(), 'teacher/page-gradebook.ts'])('%s passes scoreTypeFor to upsertScore', file => {
      const src = readFileSync(new URL('../' + file, import.meta.url), 'utf-8');
      // The old inline rules, each of which disagreed with the others.
      expect(src).not.toMatch(/assess(ment)? \? assess(ment)?\.type : 'summative'/);
      expect(src).not.toMatch(/assess(ment)?\.type \|\| 'summative'/);
      expect(src).not.toMatch(/: assessment\.type \|\| 'formative'/);
      expect(src).not.toMatch(/\(assessment && assessment\.type\) \|\| 'summative'/);
    });

    // Through Grader.setPoints since S1-T3; tests/grader.test.js holds that
    // setPoints calls setPointsScore with the same arguments.
    it('desktop points entry saves the score once, through setPointsScore', () => {
      const fn = assignBetween('function commitPointsScore(', 'function focusPointsBox(');
      expect(fn).toContain('Grader.setPoints(cid, sid, aid, raw)');
      expect(fn).not.toContain('setScore(cid, sid, aid, aid');
    });

    // Both through Grader.setPoints since S1-T3, as the points entry above.
    it('the grader dialog and Set Unmarked to max save points once, through setPointsScore', () => {
      const src = assignAll();
      const grader = assignBetween('function _graderCommitPoints(', 'function _focusGraderCard(');
      // For the box's own student, not the page's when the blur runs (tests/grader-box-student.test.js).
      expect(grader).toContain('Grader.setPoints(cid, sid, aid, raw)');
      expect(grader).not.toMatch(/\bsetScore\(/);
      const fill = assignBetween('function confirmFillPoints(', 'function livePointsUpdate(');
      expect(fill).toContain('Grader.setPoints(cid, st.id, aid, max)');
      expect(fill).not.toMatch(/\bsetScore\(/);
      // No points writer anywhere keys a score by the assessment's own id.
      expect(src).not.toMatch(/setScore\([^)]*\baid, aid\b/);
    });
  });
});
