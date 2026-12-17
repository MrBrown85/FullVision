/**
 * A points score is out of the student's own total when they have one (score.out_of; DECISIONS 2026-12-05, "A
 * Quiz's Grade Math"; calc.js pointsPossibleFor and studentPointsReading), so a teacher screen must not show one
 * student's points against the piece's total (`maxPoints`) alone. This guard lists every read of `maxPoints` in
 * the teacher and phone files, by count. Each is the piece's own total (a form, a copy, a class figure over the
 * piece, a column's heading) or a fallback after `cell.outOf`. A new read, or a new file with one, fails here: show
 * a student's points through studentPointsReading, formatPointsOutOf (with the cell's outOf) or pointsPossibleFor,
 * then add the file to this list with why it may read the piece's total.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** file → how many times it may name maxPoints, and why. */
const PIECE_TOTAL = {
  // The piece's total as a field, a copy, a list or a heading: no student's score beside it.
  'teacher/add-from-class.ts': 1,
  'teacher/assessment-copy.ts': 12,
  'teacher/assign-form-checks.ts': 1,
  'teacher/assign-form-helpers.ts': 1,
  'teacher/assign-form-tips.ts': 1,
  'teacher/assign-form.ts': 7,
  'teacher/assign-list.ts': 1,
  'teacher/assign-past.ts': 9,
  'teacher/factor-field.ts': 4,
  'teacher/page-assignments.ts': 2,
  'teacher/rubric-print.ts': 2,
  'teacher/report-blocks.ts': 1,
  'teacher/grades-print.ts': 1,
  'teacher/export-all.ts': 1,
  // The fallback after the student's own total (`cell.outOf || a.maxPoints`), or a class figure over the piece
  // (the class average and spread are pooled in calc.js and read as a % when totals differ).
  'teacher/assign-grader-notes.ts': 1,
  'teacher/assign-ledger.ts': 2,
  'teacher/class-results.ts': 2,
  'teacher/cm-withdrawn.ts': 4,
  'teacher/grade-report.ts': 1,
  'teacher/page-gradebook.ts': 10,
  'teacher/page-student.ts': 2,
  'teacher/quiz-results.ts': 4,
  'teacher-mobile/student-card.ts': 1,
  'teacher-mobile/student-detail.ts': 1,
  'teacher-mobile/tab-grade.ts': 2,
};

describe('a teacher screen reads the piece’s total only where it may', () => {
  it('names maxPoints no more than the list allows', () => {
    const found = {};
    for (const dir of ['teacher', 'teacher-mobile']) {
      for (const f of readdirSync(resolve(ROOT, dir))) {
        if (!f.endsWith('.js')) continue;
        // Type labels (`/** @param {number} maxPoints */`) name the field without reading it.
        const code = readFileSync(resolve(ROOT, dir, f), 'utf-8').replace(/\/\*\*[\s\S]*?\*\//g, '');
        const n = (code.match(/maxPoints/g) || []).length;
        if (n) found[dir + '/' + f] = n;
      }
    }
    const over = Object.keys(found).filter(f => found[f] > (PIECE_TOTAL[f] || 0));
    expect(over.map(f => `${f}: ${found[f]} reads, ${PIECE_TOTAL[f] || 0} allowed`)).toEqual([]);
  });
});
