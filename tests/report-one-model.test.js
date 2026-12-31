/**
 * One Report's model (shared/report-one.ts): the parts in print order,
 * what is kept for one student, the readers that turn a class's Quick
 * Report choices or built form into a model, and the one thing the form
 * engine learned for it (ReportSheets.pack: fill).
 * docs/plans/one-report-build-plan.md.
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

const R = ReportOne;

describe('reading what a class has today', () => {
  it('the Quick Report’s choices become its parts: the list, the summary, the grade', () => {
    const m = R.modelFor({ progressMode: 'grade', gradeReport: { summary: true, numbers: true, order: 'newest' } });
    expect(m.parts).toEqual(['header', 'assessments', 'category-summary', 'course-grade']);
    expect(m.options.assessments).toMatchObject({ numbers: true, order: 'newest', ungraded: true });
    expect(m.feedback).toEqual({ rubrics: false, comments: false, observations: false });
  });
});
