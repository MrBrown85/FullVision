/**
 * A class average in percent is the mean of the percents in the students'
 * cells, and the median, lowest and highest come from those percents too.
 * Golden cases worked out by hand. The class counts 4, 3, 2 and 1 as 100,
 * 80, 63 and 45 (the BC letter bands), so a level's percent is not level ÷ 4
 * and averaging levels first gives another number.
 */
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

function figures(students) {
  const col = { assessment: essay };
  const spread = classColumnSpread(CID, students, col);
  return {
    average: classColumnAverageText(CID, essay, classColumnAverage(CID, students, col)),
    median: classSpreadFigureText(CID, essay, spread, 'median'),
    range: classSpreadRangeText(CID, essay, spread),
  };
}

beforeEach(() => localStorage.clear());

describe('class figures in percent come from the percents in the cells', () => {
  const ROWS = [
    [4, 3], // (100 + 80) / 2 = 90
    [2, 1], // (63 + 45) / 2 = 54
    [4, 4], // 100
  ];

  it('90, 54 and 100 average 81%, with a median of 90% and a low of 54%', () => {
    const students = seed('letter', ROWS);
    expect(ROWS.map((_, i) => assessmentCellValue(CID, 's' + i, essay).text)).toEqual(['90%', '54%', '100%']);
    expect(figures(students)).toEqual({ average: '81%', median: '90%', range: '54–100%' });
  });

  it('a Both class keeps its levels and shows the same percents', () => {
    // Levels 3.5, 1.5 and 4: mean 3, median 3.5.
    const students = seed('both', ROWS);
    expect(figures(students)).toEqual({ average: '3.0 · 81%', median: '3.5 · 90%', range: '1.5–4.0' });
  });

  it('a Proficiency class is unchanged', () => {
    expect(figures(seed('proficiency', ROWS))).toEqual({ average: '3.0', median: '3.5', range: '1.5–4.0' });
  });

  it('evenly spaced percents are unchanged: 87.5, 37.5 and 100 average 75%', () => {
    const students = seed('letter', ROWS, 0, { 1: 25, 2: 50, 3: 75, 4: 100 });
    expect(figures(students)).toEqual({ average: '75%', median: '88%', range: '38–100%' });
  });
});

describe('Missing counts as 0% in a Letter class', () => {
  it('three at 100% and three Missing average 50%', () => {
    const full = [
      [4, 4],
      [4, 4],
      [4, 4],
    ];
    expect(figures(seed('letter', full, 3))).toEqual({ average: '50%', median: '50%', range: '0–100%' });
  });

  it('20 at 80% and 7 Missing average 59%', () => {
    // 1600 / 27 = 59.26
    const students = seed('letter', Array(20).fill([3, 3]), 7);
    expect(figures(students)).toEqual({ average: '59%', median: '80%', range: '0–80%' });
  });

  it('is left out in a Both class', () => {
    const students = seed('both', [[3, 3]], 2);
    expect(figures(students).average).toBe('3.0 · 80%');
  });
});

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

  it('a competency column', () => {
    const students = seed('letter', ROWS);
    const avg = classColumnAverage(CID, students, { assessment: essay, tagIds: ['c1'] });
    expect(classColumnAverageText(CID, essay, avg)).toBe('73%');
  });

  it('the averages by criterion and by competency', () => {
    const students = seed('letter', ROWS);
    const text = grid => grid.rows.map(r => formatColumnAverageLevel(CID, r.avg, r.percent));
    expect(text(classRubricGrid(CID, students, essay))).toEqual(['73%', '73%']);
    expect(text(classCompetencyGrid(CID, students, essay))[0]).toBe('73%');
  });

  it('the Class Average card', () => {
    const students = seed('letter', ROWS);
    const html = ClassResults.cardHtml(CID, students, essay);
    expect(html).toContain('73%');
    expect(html).not.toContain('70%');
  });

  it("the dashboard's Class Avg by competency", () => {
    seed('letter', ROWS);
    const real = globalThis.getSectionProficiency;
    globalThis.getSectionProficiency = (_cid, sid) => (sid === 's0' ? 4 : 1);
    try {
      expect(competencyDistribution(CID, ['s0', 's1'], { sectionId: 'x' })).toMatchObject({
        avg: 2.5,
        percent: 72.5,
        text: '73%',
      });
    } finally {
      globalThis.getSectionProficiency = real;
    }
  });
});
