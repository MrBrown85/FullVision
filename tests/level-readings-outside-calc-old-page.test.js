/** Tests of the old computer app (teacher/), from tests/level-readings-outside-calc.test.js. They go with it. */
import { appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { afterAll, describe, expect, it } from 'vitest';
import { seedClass, clearClass } from './helpers/pin-save-paths.js';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (typeof ClassResults === 'undefined')
  runInThisContext(appSource(resolve(ROOT, 'teacher/class-results.ts')), { filename: 'class-results.js' });
const CID = 'readings-class';
const ME = 'readings-priya';

// Around each line (1.5, 2.5, 3.5) and each + or − cut, and the same a hair
// under, as an average of thirds comes out of a computer.
const LINES = [1.44, 1.45, 1.47, 1.5, 2.44, 2.45, 2.47, 2.5, 3.44, 3.45, 3.47, 3.5];
const CUTS = [1.14, 1.15, 1.84, 1.85, 2.14, 2.15, 2.84, 2.85, 3.14, 3.15, 3.84, 3.85];
const hair = v => v - Number.EPSILON * 4;
const VALUES = LINES.concat(CUTS)
  .concat(LINES.map(hair))
  .concat([37 / 15, 2.4999999999999996]);

const lv = (value, modifier) => ({ value, modifier: modifier || 0, comment: null });
const piece = (id, date) => ({
  id,
  title: 'Piece ' + id,
  date,
  dueDate: date,
  type: 'summative',
  weight: 1,
  tagIds: ['t-ev'],
});

/* One student, one competency (Evidence), three scored pieces. */
function seed(system) {
  localStorage.clear();
  clearClass(CID);
  const assessments = ['p0', 'p1', 'p2'].map((id, i) => piece(id, '2026-10-1' + i));
  const cells = { [ME]: {} };
  assessments.forEach(a => {
    cells[ME][a.id] = {
      score: { value: null, modifier: 0, comment: null, status: null },
      tag_scores: [Object.assign({ tag_id: 't-ev' }, lv(3, 0))],
      rubric_scores: [],
    };
  });
  seedClass(CID, {
    students: [{ id: ME, firstName: 'Priya', lastName: 'Shah' }],
    assessments,
    scores: _gradebookCellsToScoreCache(CID, assessments, cells).scores,
    learningMaps: {
      subjects: [{ id: 'subj', name: 'Course' }],
      competencyGroups: [],
      sections: [{ id: 'ev', name: 'Evidence', subject: 'subj', tags: [{ id: 't-ev', label: 'Evidence' }] }],
    },
    categories: [],
    courseConfigs: {},
  });
  COURSES[CID] = { id: CID, name: 'Course', block: 'A', gradingSystem: system || 'proficiency', gradeLevel: '8' };
  clearProfCache();
}

const READERS = [
  'getOverallProficiency',
  'getGroupProficiency',
  'getSectionProficiency',
  'getSectionProficiencyRaw',
  'getTagProficiency',
];

/* Runs `fn` with every level reader handing back `v`. */
function atLevel(v, fn) {
  const real = {};
  READERS.forEach(name => {
    real[name] = globalThis[name];
    globalThis[name] = () => v;
  });
  standInsChanged();
  try {
    return fn();
  } finally {
    READERS.forEach(name => (globalThis[name] = real[name]));
    standInsChanged();
  }
}

/* What calc.js says the level reads as. */
function said(v) {
  const level = roundLevel(v);
  return { level, word: levelWord(CID, v), colour: PROF_COLORS[level], near: nearestScoreLevel(v) };
}

const student = () => getStudents(CID).find(s => s.id === ME);

afterAll(() => clearClass(CID));

describe.each(VALUES)('a level of %s', v => {
  it('Class Results colours a class average by its word', () => {
    seed();
    const s = said(v);
    const a = getAssessments(CID)[0];
    const real = globalThis.classColumnAverage;
    globalThis.classColumnAverage = () => ({ avg: v, count: 1 });
    try {
      const html = ClassResults.cardHtml(CID, getStudents(CID), a);
      expect(html).toContain('<span class="gb-tip-grade" style="color:' + s.colour + '">');
      expect(html).toContain('<small>' + s.word + '</small>');
    } finally {
      globalThis.classColumnAverage = real;
    }
  });

  it('Generate says the word the gradebook shows', () => {
    seed();
    const s = said(v);
    const f = atLevel(v, () => CommentBank.facts(CID, student(), 'term-1'));
    expect(f.standing).toBe(s.word);
  });
});

describe('Download All My Data names a rubric level as its figure says', () => {
  it('the word and the figure are the same step', () => {
    if (typeof ExportAll === 'undefined')
      runInThisContext(appSource(resolve(ROOT, 'teacher/export-all.ts')), {
        filename: 'teacher/export-all.ts',
      });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    const real = globalThis.rubricCriterionLevel;
    try {
      const cid = loadDemoClass();
      VALUES.forEach(v => {
        globalThis.rubricCriterionLevel = () => v;
        const sheets = ExportAll.rows({ cids: [cid], teacher: 'A Teacher', date: '2026-11-09' });
        const rubric = sheets.find(s => s.name === 'Rubric Levels');
        const head = rubric.columns.map(c => c.header);
        expect(rubric.rows.length).toBeGreaterThan(0);
        const row = rubric.rows[0];
        const n = nearestScoreLevel(v);
        expect(row[head.indexOf('Level')], String(v)).toBe(nearestScoreLevelName(v));
        expect(String(row[head.indexOf('Level')]).indexOf(PROF_LABELS[n.level]), String(v)).toBe(0);
        expect(row[head.indexOf('Figure')], String(v)).toBe(n.text);
      });
    } finally {
      globalThis.rubricCriterionLevel = real;
      vi.useRealTimers();
      clearProfCache();
    }
  });
});

describe('a % prints as calc.js prints it', () => {
  it('under a column on the printed grade sheet, as the gradebook’s Class Average', () => {
    seed();
    const a = Object.assign({}, getAssessments(CID)[0], { scoreMode: 'points', maxPoints: 40 });
    const col = { id: a.id, assessment: a, outOf: 40 };
    const real = globalThis.getClassPointsAverage;
    // 23 of 40 on average; the average points a hair under 2.95.
    globalThis.getClassPointsAverage = () => ({ pct: (23 / 40) * 100, avg: 2.9499999999999997, count: 1 });
    try {
      expect(GradesPrint.columnAverageText(CID, getStudents(CID), col, { scoresAs: 'percent' })).toBe('58%');
      expect(GradesPrint.columnAverageText(CID, getStudents(CID), col, { scoresAs: 'points' })).toBe('3');
    } finally {
      globalThis.getClassPointsAverage = real;
    }
  });
});
