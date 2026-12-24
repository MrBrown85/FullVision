/**
 * A rubric grade reads the same once the work is excused, for the teacher and the student: 71% stays 71%, though its
 * level is 80% (docs/decisions/2026-12-23-missing-keeps-its-percent.md). Excused work still counts in no grade.
 */
import './setup.js';
import { afterEach, expect, it } from 'vitest';
import { graderGrade } from '../teacher/held-score.ts';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';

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
  const piece = getAssessments(CID).find(a => a.id === LAB);
  const page = StudentView.fromCache(CID, KID);
  expect(page.ready).toBe(true);
  const row = page.view.work.find(p => p.id === LAB);
  return { teacher: graderGrade(CID, piece, KID).text, student: row.result.text, kind: row.kind };
}

afterEach(() => clearClass(CID));

it.each(['letter', 'both'])('a %s class: a returned rubric grade reads the same once it is excused', style => {
  seedClass(CID, {
    students: [{ id: KID, firstName: 'Kid', lastName: 'One' }],
    rubrics: [{ id: 'r1', name: 'R', criteria: CRITERIA }],
    learningMaps: { subjects: [], sections: [], _customized: true },
    assessments: [{ id: LAB, title: 'Lab', tagIds: [], date: '2026-10-05', scoreMode: 'proficiency', rubricId: 'r1' }],
    scores: { [KID]: [score('crit1', 4), score('crit2', 3)] },
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  Object.assign(COURSES[CID], { gradingSystem: style, gradeLevel: '10' });
  Grader.returnGrades(CID, LAB, [KID]);
  const given = shown();
  expect(given.kind).toBe('back');
  expect(given.student).toContain('71%');
  Grader.setStatus(CID, KID, LAB, 'EXC');
  const excused = shown();
  expect(excused).toEqual({ teacher: 'Excused · ' + given.teacher, student: given.student, kind: 'excused' });
});
