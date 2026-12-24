/**
 * The grade a teacher sees kept under Missing has its own percent (docs/decisions/2026-12-23-missing-keeps-its-percent.md):
 * "Missing · Proficient (75%)", not (0%). Only that: Missing still counts as 0 in every grade.
 */
import './setup.js';
import { afterEach, describe, expect, it } from 'vitest';
import { GradesPrint } from '../teacher/grades-print.ts';
import { graderGrade, heldCell } from '../teacher/held-score.ts';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';

const CID = 'missing-percent';
const KID = 's1';
const T = 'T1';
const PIECES = { rubric: 'r1', level: '' };
const score = (assessmentId, tagId, value) => ({ assessmentId, tagId, score: value, date: '2026-10-05' });

/** One piece with a 3 on it, a rubric's or a level, and a quiz at 8 of 10. */
function seed(gradingSystem, rubricId, status, criteria = [{ id: 'crit1', name: 'C', tagIds: [T] }], marks = [3]) {
  seedClass(CID, {
    students: [{ id: KID, firstName: 'Kid', lastName: 'One' }],
    categories: [{ id: 'c1', name: 'Work', weight: 100 }],
    rubrics: [{ id: 'r1', name: 'R', criteria }],
    learningMaps: {
      subjects: [{ id: 'SUB', name: 'Science' }],
      sections: [{ id: 'sec1', subject: 'SUB', name: 'Question', tags: [{ id: T, label: 'Question' }] }],
      _customized: true,
    },
    assessments: [
      {
        id: 'quiz',
        title: 'Quiz',
        tagIds: [T],
        categoryId: 'c1',
        date: '2026-10-01',
        scoreMode: 'points',
        maxPoints: 10,
      },
      {
        id: 'lab',
        title: 'Lab',
        tagIds: [T],
        categoryId: 'c1',
        date: '2026-10-05',
        scoreMode: 'proficiency',
        rubricId,
      },
    ],
    scores: {
      [KID]: [
        score('quiz', T, 8),
        ...(rubricId ? marks.map((m, i) => score('lab', criteria[i].id, m)) : [score('lab', T, 3)]),
      ],
    },
    statuses: status ? { [KID + ':lab']: status } : {},
  });
  Object.assign(COURSES[CID], { gradingSystem, gradeLevel: '10' });
}
const lab = () => getAssessments(CID).find(a => a.id === 'lab');

afterEach(() => clearClass(CID));

describe.each(['letter', 'both', 'proficiency'])('a %s class', style => {
  it.each(Object.keys(PIECES))('Missing on a %s: the kept grade is what it was before Missing', kind => {
    seed(style, PIECES[kind]);
    const { status: _, ...given } = assessmentCellValue(CID, KID, lab());
    seed(style, PIECES[kind], 'NS');
    const { status: __, ...kept } = heldCell(CID, KID, lab());
    expect(kept).toEqual(given);
    expect(kept.percentText).toBe('75%');
  });

  it('Missing still counts as 0: the cell says M and the piece is 0% of the grade', () => {
    seed(style, 'r1', 'NS');
    expect(assessmentCellValue(CID, KID, lab()).text).toBe('M');
    expect(getAssessmentGroupPercentage(CID, KID, [lab()])).toEqual({ pct: 0, count: 1 });
    // 8 of 10 and 0 of 4.
    expect(getAssessmentGroupPercentage(CID, KID, getAssessments(CID)).pct).toBeCloseTo((8 / 14) * 100);
  });
});

/* Criteria of different weights and point values, so the rubric's percent is its points and not its level's:
   3 × 4 + 1 × 5 of 3 × 4 + 1 × 10 is 77%, and the level, 3.5, is 88%. */
const WEIGHTED = [
  { id: 'crit1', name: 'Facts', weight: 3 },
  { id: 'crit2', name: 'Style', weight: 1, levelValues: { 1: 2, 2: 5, 3: 8, 4: 10 } },
];
it.each([
  ['two criteria of different weights', WEIGHTED],
  ['a criterion left unmarked', [...WEIGHTED, { id: 'crit3', name: 'Sources', weight: 2 }]],
])('Missing on a rubric with %s: the kept grade is what it was before Missing', (_, criteria) => {
  seed('letter', 'r1', '', criteria, [4, 2]);
  const { status: __, ...given } = assessmentCellValue(CID, KID, lab());
  expect(given.percentText).toBe('77%');
  seed('letter', 'r1', 'NS', criteria, [4, 2]);
  const { status: ___, ...kept } = heldCell(CID, KID, lab());
  expect(kept).toEqual(given);
});

it("a rubric grade kept under Excused reads as it did: its level's percent, not its points'", () => {
  seed('letter', 'r1', 'EXC', WEIGHTED, [4, 2]);
  expect(heldCell(CID, KID, lab()).percentText).toBe('88%');
  expect(getAssessmentGroupPercentage(CID, KID, [lab()])).toBeNull();
});

it('says so in the grader, in the words Colin chose', () => {
  seed('letter', 'r1', 'NS');
  expect(graderGrade(CID, lab(), KID).text).toBe('Missing · Proficient (75%)');
});

/** Every grade a Missing piece counts in, on each page that shows one. */
const grades = () => {
  const column = { id: 'lab', assessment: lab() };
  const student = getStudents(CID)[0];
  return {
    course: studentGradeSummary(CID, KID).text,
    category: getAssessmentGroupPercentage(CID, KID, getAssessments(CID)).pct.toFixed(1),
    classAverage: classGradeSummary(CID, [KID]).text,
    classResults: classColumnAverage(CID, [student], column),
    printed: GradesPrint.cellText(CID, KID, column, { scoresAs: 'percent' }),
    printedAverage: GradesPrint.columnAverageText(CID, [student], column, { scoresAs: 'percent' }),
  };
};
const ZERO = { classResults: { avg: 0, percent: 0, count: 1 }, printedAverage: '0%' };
const LEFT_OUT = { classResults: null, printedAverage: '—' };
// 8 of 10 and 0 of 4 is 57.1%. A level is never lowered by Missing work, so only the Letter class averages in the 0.
it.each([
  ['letter', 'C- 57%', ZERO],
  ['both', '3.0 · C- 57%', LEFT_OUT],
  ['proficiency', '3.0', LEFT_OUT],
])('moves no grade in a %s class', (style, grade, column) => {
  seed(style, 'r1', 'NS');
  const printed = { mark: 'M', text: 'M' };
  expect(grades()).toEqual({ course: grade, classAverage: grade, category: '57.1', printed, ...column });
});
