/** Tests of the old computer app (teacher/), from tests/class-average-percents.test.js. They go with it. */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'teacher/class-results.ts')), { filename: 'class-results.js' });

const CID = 'course-cap';
const TAG = 'T1';
const rubric = {
  id: 'rb',
  name: 'Essay Rubric',
  criteria: [
    { id: 'c1', name: 'Ideas', tagIds: [TAG], displayOrder: 0 },
    { id: 'c2', name: 'Style', tagIds: [], displayOrder: 1 },
  ],
};
const essay = {
  id: 'essay',
  title: 'Essay',
  scoreMode: 'proficiency',
  rubricId: 'rb',
  tagIds: [TAG],
  type: 'summative',
  date: '2026-10-10',
};

// Each row is one student's levels on Ideas and Style; `missing` adds students whose essay is Missing.
function seed(gradingSystem, rows, missing = 0, percents = BC_LETTER_BAND_PERCENTS) {
  COURSES[CID] = { id: CID, name: 'English 12', gradingSystem };
  const scores = {};
  const statuses = {};
  const students = rows.map((_, i) => ({ id: 's' + i, firstName: 'S' + i, lastName: 'Test' }));
  for (let i = 0; i < missing; i++) {
    students.push({ id: 'm' + i, firstName: 'M' + i, lastName: 'Test' });
    statuses['m' + i + ':essay'] = 'NS';
  }
  rows.forEach((levels, i) => {
    scores['s' + i] = levels.map((score, n) => ({
      assessmentId: 'essay',
      tagId: rubric.criteria[n].id,
      score,
      date: '2026-10-10',
    }));
  });
  _cache.students[CID] = students;
  _cache.assessments[CID] = [essay];
  _cache.rubrics[CID] = [rubric];
  _cache.categories[CID] = [];
  _cache.scores[CID] = scores;
  _cache.statuses[CID] = statuses;
  _cache.courseConfigs[CID] = { gradingScale: { ...DEFAULT_GRADING_SCALE, percents } };
  clearProfCache();
  return students;
}

beforeEach(() => localStorage.clear());

describe('every place that shows the average agrees', () => {
  const ROWS = [
    [4, 4],
    [1, 1],
  ]; // 100 and 45: 72.5, which prints 73. Averaging levels first gives 2.5, 70%.

  it('the printed grade sheet', () => {
    const students = seed('letter', ROWS);
    const col = { id: 'essay', assessment: essay };
    expect(GradesPrint.columnAverageText(CID, students, col, { scoresAs: 'percent' })).toBe('73%');
    expect(GradesPrint.columnAverageText(CID, students, col, { scoresAs: 'proficiency' })).toBe('2.5');
  });

  it('the Class Average card', () => {
    const students = seed('letter', ROWS);
    const html = ClassResults.cardHtml(CID, students, essay);
    expect(html).toContain('73%');
    expect(html).not.toContain('70%');
  });
});
