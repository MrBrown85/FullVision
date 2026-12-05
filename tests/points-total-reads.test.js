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
  'teacher/add-from-class.js': 1,
  'teacher/assessment-copy.js': 12,
  'teacher/assign-form-checks.js': 1,
  'teacher/assign-form-helpers.js': 1,
  'teacher/assign-form-tips.js': 1,
  'teacher/assign-form.js': 7,
  'teacher/assign-list.js': 1,
  'teacher/assign-past.js': 9,
  'teacher/factor-field.js': 4,
  'teacher/page-assignments.js': 2,
  'teacher/rubric-print.js': 2,
  'teacher/report-blocks.js': 1,
  'teacher/grades-print.js': 1,
  'teacher/export-all.js': 1,
  // The fallback after the student's own total (`cell.outOf || a.maxPoints`), or a class figure over the piece
  // (the class average and spread are pooled in calc.js and read as a % when totals differ).
  'teacher/assign-grader-notes.js': 1,
  'teacher/assign-ledger.js': 2,
  'teacher/class-results.js': 2,
  'teacher/cm-withdrawn.js': 4,
  'teacher/grade-report.js': 1,
  'teacher/page-gradebook.js': 10,
  'teacher/page-student.js': 2,
  'teacher/quiz-results.js': 4,
  // The quiz card shows each student's own total beside the quiz's possible total, and the percent.
  'teacher/quiz-card-grade-draw.js': 3,
  // Drop This Question lowers the piece total (and Put It Back restores it).
  'teacher/quiz-card-override.js': 3,
  // Update to: the piece's total, for the line that says what a level would move to.
  'teacher/quiz-card-update.js': 1,
  'teacher-mobile/student-card.js': 1,
  'teacher-mobile/student-detail.js': 1,
  'teacher-mobile/tab-grade.js': 2,
};

describe('a teacher screen reads the piece’s total only where it may', () => {
  it('names maxPoints no more than the list allows', () => {
    const found = {};
    for (const dir of ['teacher', 'teacher-mobile']) {
      for (const f of readdirSync(resolve(ROOT, dir))) {
        if (!f.endsWith('.js')) continue;
        const n = (readFileSync(resolve(ROOT, dir, f), 'utf-8').match(/maxPoints/g) || []).length;
        if (n) found[dir + '/' + f] = n;
      }
    }
    const over = Object.keys(found).filter(f => found[f] > (PIECE_TOTAL[f] || 0));
    expect(over.map(f => `${f}: ${found[f]} reads, ${PIECE_TOTAL[f] || 0} allowed`)).toEqual([]);
  });
});
