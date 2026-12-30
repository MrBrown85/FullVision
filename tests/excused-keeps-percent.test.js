/**
 * A rubric grade reads the same once the work is excused, for the teacher and the student: 71% stays 71%, though its
 * level is 80% (docs/decisions/2026-12-23-missing-keeps-its-percent.md). Excused work still counts in no grade.
 */
import './setup.js';
import { afterEach, expect, it } from 'vitest';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';
import { noteChoice } from '../data-api/changes.ts';
import { gradeOf } from '../features/grader/model/grade.ts';

const CID = 'excused-percent';
const KID = 's1';
const LAB = 'lab';
// 4 of 4 and 6 of 10 is 10 of 14, 71%. The level, 3.2 of 4, is 80%.
const CRITERIA = [
  { id: 'crit1', name: 'Facts' },
  { id: 'crit2', name: 'Style', levelValues: { 4: 10, 3: 6, 2: 3, 1: 1 } },
];
const score = (tagId, value) => ({ assessmentId: LAB, tagId, score: value, date: '2026-10-05' });

/** The grade as the Grader says it, and as the student's own page does. */
function shown() {
  noteChoice();
  const cell = { classId: CID, studentId: KID, assessmentId: LAB };
  const isExcused = getAssignmentStatus(CID, KID, LAB) === 'EXC';
  const page = StudentView.fromCache(CID, KID);
  expect(page.ready).toBe(true);
  const row = page.view.work.find(p => p.id === LAB);
  return {
    teacher: gradeOf(cell, { status: isExcused ? 'excused' : null }).words,
    student: row.result.text,
    kind: row.kind,
  };
}

afterEach(() => clearClass(CID));

function seed(style, withLab = true) {
  const quiz = { id: 'quiz', title: 'Quiz', tagIds: [], categoryId: 'c1', date: '2026-10-01', scoreMode: 'points' };
  const lab = { id: LAB, title: 'Lab', tagIds: [], categoryId: 'c1', date: '2026-10-05', scoreMode: 'proficiency' };
  seedClass(CID, {
    students: [
      { id: KID, firstName: 'Kid', lastName: 'One' },
      { id: 's2', firstName: 'Kid', lastName: 'Two' },
    ],
    categories: [{ id: 'c1', name: 'Work', weight: 100 }],
    rubrics: [{ id: 'r1', name: 'R', criteria: CRITERIA }],
    learningMaps: { subjects: [], sections: [], _customized: true },
    assessments: [{ ...quiz, maxPoints: 10 }, ...(withLab ? [{ ...lab, rubricId: 'r1' }] : [])],
    scores: { [KID]: withLab ? [score('crit1', 4), score('crit2', 3)] : [] },
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  Object.assign(COURSES[CID], { gradingSystem: style, gradeLevel: '10' });
  setPointsScore(CID, KID, 'quiz', 9);
  setPointsScore(CID, 's2', 'quiz', 6);
}

it.each(['letter', 'both'])('a %s class: a returned rubric grade reads the same once it is excused', style => {
  seed(style);
  Grader.returnGrades(CID, LAB, [KID]);
  const given = shown();
  expect(given.kind).toBe('back');
  expect(given.teacher).toContain('71%');
  expect(given.student).toContain('71%');
  Grader.setStatus(CID, KID, LAB, 'EXC');
  expect(shown()).toEqual({ teacher: 'Excused · ' + given.teacher, student: given.student, kind: 'excused' });
});

/** Every grade the work could count in. */
const grades = () => ({
  course: studentGradeSummary(CID, KID).text,
  category: assessmentGroupGrade(CID, KID, getAssessments(CID)).pct,
  categoryShare: categoryCourseShares(CID, KID),
  classAverage: classGradeSummary(CID, [KID, 's2']).text,
});
it.each(['letter', 'both', 'proficiency'])(
  'a %s class: excused work counts in no grade, as if it were not there',
  style => {
    seed(style, false);
    const without = grades();
    expect(without.category).toBe(90);
    seed(style);
    const counted = grades();
    expect(counted.category).not.toBe(90);
    Grader.setStatus(CID, KID, LAB, 'EXC');
    expect(grades()).toEqual(without);
    const lab = getAssessments(CID).find(a => a.id === LAB);
    expect(classColumnAverage(CID, [getStudents(CID)[0]], { id: LAB, assessment: lab })).toBeNull();
  },
);
