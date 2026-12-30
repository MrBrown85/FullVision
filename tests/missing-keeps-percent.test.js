/**
 * The grade a teacher sees kept under Missing has its own percent (docs/decisions/2026-12-23-missing-keeps-its-percent.md):
 * "Missing · Proficient (75%)", not (0%). Only that: Missing still counts as 0 in every grade.
 */
import './setup.js';
import { afterEach, describe, expect, it } from 'vitest';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';
import { noteChoice } from '../data-api/changes.ts';
import { readPrintedClass } from '../data-api/printGrades.ts';
import { gradeOf } from '../features/grader/model/grade.ts';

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

/** The grade at the foot of the Grader. */
function words(status = null) {
  noteChoice();
  return gradeOf({ classId: CID, studentId: KID, assessmentId: 'lab' }, { status }).words;
}

afterEach(() => clearClass(CID));

describe.each([
  ['letter', 'Proficient (75%)'],
  ['both', 'Proficient (3.0 · 75%)'],
  ['proficiency', 'Proficient (3.0)'],
])('a %s class', (style, grade) => {
  it.each(Object.keys(PIECES))('Missing on a %s: the kept grade is what it was before Missing', kind => {
    seed(style, PIECES[kind]);
    expect(assessmentCellValue(CID, KID, lab()).percentText).toBe('75%');
    expect(words()).toBe(grade);
    seed(style, PIECES[kind], 'NS');
    expect(words('missing')).toBe('Missing · ' + grade);
  });

  it('Missing still counts as 0: the cell says M and the piece is 0% of the grade', () => {
    seed(style, 'r1', 'NS');
    expect(assessmentCellValue(CID, KID, lab()).text).toBe('M');
    expect(getAssessmentGroupPercentage(CID, KID, [lab()])).toEqual({ pct: 0, count: 1 });
    // 8 of 10 and 0 of 4.
    expect(getAssessmentGroupPercentage(CID, KID, getAssessments(CID)).pct).toBeCloseTo((8 / 14) * 100);
  });
});

/* Criteria worth different points, so the rubric's own percent is not its level's: 4 of 4 and 6 of 10 is 10 of 14, 71%,
   and the level, 3.2, is 80%. */
const UNEVEN = [
  { id: 'crit1', name: 'Facts' },
  { id: 'crit2', name: 'Style', levelValues: { 4: 10, 3: 6, 2: 3, 1: 1 } },
];
it.each([
  ['criteria worth different points', UNEVEN],
  ['a criterion left unmarked', [...UNEVEN, { id: 'crit3', name: 'Sources' }]],
])('Missing on a rubric with %s: the kept grade is what it was before Missing', (_, criteria) => {
  seed('letter', 'r1', '', criteria, [4, 3]);
  expect(assessmentCellValue(CID, KID, lab()).percentText).toBe('71%');
  const given = words();
  expect(given).toContain('71%');
  seed('letter', 'r1', 'NS', criteria, [4, 3]);
  expect(words('missing')).toBe('Missing · ' + given);
});

it('says so in the grader, in the words Colin chose', () => {
  seed('letter', 'r1', 'NS');
  expect(words('missing')).toBe('Missing · Proficient (75%)');
});

/** Every grade a Missing piece counts in, on each page that shows one. */
const grades = () => {
  const column = { id: 'lab', assessment: lab() };
  const student = getStudents(CID)[0];
  noteChoice();
  const { students, work } = readPrintedClass(CID, 'percent', '');
  return {
    course: studentGradeSummary(CID, KID).text,
    category: assessmentGroupGrade(CID, KID, getAssessments(CID)).pct.toFixed(1),
    categoryShare: categoryCourseShares(CID, KID).c1.text,
    classAverage: classGradeSummary(CID, [KID]).text,
    classResults: classColumnAverage(CID, [student], column),
    printed: students[0].scores.lab,
    printedAverage: work.find(({ id }) => id === 'lab').average,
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
  const printed = { mark: 'M', text: 'M', late: false };
  expect(grades()).toEqual({
    course: grade,
    classAverage: grade,
    category: '57.1',
    categoryShare: '57.1',
    printed,
    ...column,
  });
});
