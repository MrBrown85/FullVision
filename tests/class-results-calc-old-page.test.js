/** Tests of the old computer app (teacher/), from tests/class-results-calc.test.js. They go with it. */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'teacher/class-results.ts')), { filename: 'class-results.js' });

const CID = 'course-cr';
const STUDENTS = ['s1', 's2', 's3', 's4', 's5'].map(id => ({ id, firstName: id, lastName: 'Test' }));
const TAG = 'T1';

const level = (id, extra) =>
  Object.assign(
    { id, title: id, scoreMode: 'proficiency', tagIds: [TAG], type: 'summative', date: '2026-10-10' },
    extra,
  );
const entry = (assessmentId, value, tagId = TAG, extra) =>
  Object.assign({ assessmentId, tagId, score: value, date: '2026-10-10' }, extra);

function seed({ gradingSystem = 'proficiency', assessments, scores = {}, statuses = {}, rubrics = [], obs = {} }) {
  COURSES[CID] = { id: CID, name: 'Science 9', gradingSystem, levelOrder: 'asc' };
  _cache.assessments[CID] = assessments;
  _cache.scores[CID] = scores;
  _cache.statuses[CID] = statuses;
  _cache.rubrics[CID] = rubrics;
  _cache.categories[CID] = [];
  _cache.observations[CID] = obs;
  _cache.students[CID] = STUDENTS;
  _cache.courseConfigs[CID] = { roundPercent: true };
  clearProfCache();
}

afterEach(() => {
  delete COURSES[CID];
  localStorage.clear();
});

describe('ClassResults.assessmentObservations (observations stay out of calc.js)', () => {
  it('lists the observations linked to the assessment, newest first', () => {
    const a = level('lv');
    seed({
      assessments: [a],
      obs: {
        s1: [
          { id: 'o1', text: 'Older', created: '2026-10-01T10:00:00Z', assignmentContext: { assessmentId: 'lv' } },
          { id: 'o2', text: 'Other work', created: '2026-10-05T10:00:00Z', assignmentContext: { assessmentId: 'x' } },
        ],
        s2: [
          {
            id: 'o3',
            text: 'Newer',
            sentiment: 'growth',
            created: '2026-10-09T10:00:00Z',
            assignmentContext: { assessmentId: 'lv' },
          },
        ],
      },
    });
    const list = ClassResults.assessmentObservations(CID, a);
    expect(list.map(o => o.id)).toEqual(['o3', 'o1']);
    expect(list[0]).toMatchObject({ studentId: 's2', sentiment: 'growth', date: '2026-10-09' });
  });
});

describe('ClassResults.cardHtml (the Class Average card)', () => {
  it('shows the average, the counts, the median and range and the status chips, escaped', () => {
    const a = level('lv', { title: '<b>Lab</b>' });
    seed({
      gradingSystem: 'letter',
      assessments: [a],
      scores: { s1: [entry('lv', 3)], s2: [entry('lv', 2)], s3: [entry('lv', 4)], s4: [], s5: [] },
      statuses: { 's4:lv': 'NS', 's5:lv': 'EXC', 's2:lv': 'LATE' },
    });
    const html = ClassResults.cardHtml(CID, STUDENTS, a);
    expect(html).toContain('Class Average');
    expect(html).toContain('3 of 5 scored');
    expect(html).toContain('Median');
    expect(html).toContain('1 missing');
    expect(html).toContain('1 excused');
    expect(html).toContain('1 late');
    expect(html).toContain('View Class Results');
    expect(html).not.toContain('<b>Lab</b>');
  });

  it('is empty for DIBELS work', () => {
    const d = { id: 'dib', title: 'DIBELS', scoreMode: 'dibels', tagIds: [] };
    seed({ assessments: [d] });
    expect(ClassResults.cardHtml(CID, STUDENTS, d)).toBe('');
  });
});
