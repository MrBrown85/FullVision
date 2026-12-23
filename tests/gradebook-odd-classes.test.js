/**
 * The rebuild's Gradebook reads (data-api/) against today's page (teacher/page-gradebook.ts) on classes fast-check makes
 * up: every cell, every Overall and every Class Average must say the same thing in the same colour. The Demo-like class
 * is tests/gradebook-old-vs-new.test.js; this is the odd ones. FC_RUNS sets how many (a nightly run can try thousands).
 * It goes when the old page does.
 */
import './setup.js';
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { mount, unmount } from './helpers/gradebook-dom.js';
import { readAssessments } from '../data-api/assessments.ts';
import { readCellShown } from '../data-api/grades.ts';
import { readClassAverage, readClassOverall, readOverall } from '../data-api/overall.ts';
import { readStudents } from '../data-api/students.ts';

const RUNS = Number(process.env.FC_RUNS) || 200;

/* One student's mark on one assessment: nothing, a level or points, and perhaps a status over it. `part` is the share of
   the total a points mark is; above 1 is bonus. */
const mark = fc.record({
  level: fc.option(fc.integer({ min: 1, max: 4 })),
  mod: fc.constantFrom(-1, 0, 1),
  part: fc.option(fc.oneof(fc.constantFrom(0, 1, 1.2, 2), fc.double({ min: 0, max: 1, noNaN: true }))),
  status: fc.constantFrom(null, null, null, 'NS', 'EXC', 'LATE'),
});

const assessment = fc.record({
  scoreMode: fc.constantFrom('proficiency', 'points', 'complete'),
  maxPoints: fc.integer({ min: 1, max: 100 }),
  tagIds: fc.subarray(['T1', 'T2']),
  date: fc.constantFrom('', '2026-10-01', '2026-10-01', '2026-11-05'),
  weight: fc.constantFrom(undefined, 0.5, 2, 3),
  category: fc.nat(3), // past the class's last category: none
  marks: fc.array(mark, { minLength: 6, maxLength: 6 }),
});

const madeUpClass = fc.record({
  gradingSystem: fc.constantFrom('proficiency', 'letter', 'both'),
  calcMethod: fc.constantFrom('average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'),
  students: fc.nat(6),
  categories: fc.array(fc.integer({ min: 0, max: 100 }), { maxLength: 3 }),
  assessments: fc.array(assessment, { maxLength: 6 }),
});

function seed(cid, made) {
  const { gradingSystem, calcMethod, categories } = made;
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem, calcMethod };
  const tag = id => ({ id, code: id, label: id });
  _cache.learningMaps[cid] = {
    subjects: [{ id: 'SUB', name: 'Science' }],
    sections: ['T1', 'T2'].map(id => ({ id: 'sec' + id, subject: 'SUB', name: 'Group ' + id, tags: [tag(id)] })),
  };
  const students = Array.from({ length: made.students }, (_, i) => 's' + i);
  _cache.students[cid] = students.map((id, i) => ({ id, firstName: 'Student', lastName: 'Number ' + i }));
  _cache.categories[cid] = categories.map((weight, i) => ({ id: 'c' + i, name: 'Cat ' + i, weight, displayOrder: i }));
  const work = made.assessments.map(({ category, marks, maxPoints, scoreMode, ...a }, i) => ({
    ...a,
    id: 'a' + i,
    title: 'Work ' + i,
    scoreMode,
    maxPoints: scoreMode === 'points' ? maxPoints : 1,
    categoryId: category < categories.length ? 'c' + category : null,
    marks,
  }));
  _cache.assessments[cid] = work.map(({ marks, ...a }) => a);
  _cache.scores[cid] = {};
  _cache.statuses[cid] = {};
  _cache.courseConfigs[cid] = {};
  students.forEach((sid, s) => {
    _cache.scores[cid][sid] = work.flatMap(({ id, scoreMode, maxPoints, tagIds, date, marks }) => {
      const { level, mod, part, status } = marks[s];
      if (status) _cache.statuses[cid][sid + ':' + id] = status;
      // Points are kept to a quarter. Complete work is 1 or 0.
      let score = level;
      if (scoreMode === 'points') score = part === null ? null : Math.round(part * maxPoints * 4) / 4;
      if (scoreMode === 'complete') score = part === null ? null : Number(part >= 0.5);
      if (score === null) return [];
      const keys = tagIds.length ? tagIds : [UNLINKED_TAG_ID];
      const sign = scoreMode === 'proficiency' ? normalizeScoreMod(score, mod) : 0;
      return keys.map(tagId => ({ assessmentId: id, tagId, score, mod: sign, date, note: '' }));
    });
  });
}

const said = el => (el ? el.textContent.trim() : '');
const styleOf = el => (el ? el.getAttribute('style') || '' : '');
/* The level a colour stands for: 0 for the grey of nothing scored. */
const levelIn = style => Math.max(0, ...[1, 2, 3, 4].filter(l => style.includes(PROF_COLORS[l])));
const all = selector => [...document.querySelectorAll(selector)];

function sameCells(cid) {
  for (const cell of all('.gb-scores-cell')) {
    const { sid, aid } = cell.dataset;
    const shown = readCellShown(cid, sid, aid);
    const marks = (shown.late && shown.kind !== 'status' ? 'L' : '') + (shown.separate ? 'S' : '');
    const where = `${sid} on ${aid}`;
    expect((shown.lines.join('') || '—') + (shown.kind === 'none' ? '' : marks), where).toBe(said(cell));
    if (shown.kind === 'level' || shown.kind === 'points')
      expect(styleOf(cell), where).toContain(PROF_COLORS[shown.level]);
    expect(shown.outOfRange, where).toBe(cell.classList.contains('gb-scores-warning'));
    if (shown.word) expect(cell.getAttribute('aria-label'), where).toContain(', ' + shown.word);
  }
}

function sameOveralls(cid) {
  const heads = all('#gb-rowheads .gb-grid-rowhead-grade');
  if (!heads.length) return; // an empty page draws no rows
  const students = readStudents(cid, 'lastName');
  const overall = readClassOverall(cid);
  // The last row is the class's own, drawn only when someone has a grade.
  expect(heads).toHaveLength(students.length + (overall.text ? 1 : 0));
  students.forEach(({ id }, i) => {
    const { grades, word } = readOverall(cid, id);
    const parts = [...heads[i].querySelectorAll('.gb-grade-text')];
    expect(grades.map(g => g.text)).toEqual(parts.map(said));
    expect(grades.map(g => g.level)).toEqual(parts.map(p => levelIn(styleOf(p))));
    expect(word).toBe(said(heads[i].querySelector('.gb-grade-word')));
  });
  const foot = document.querySelector('.gb-class-overall');
  expect(overall).toEqual({ text: said(foot), level: levelIn(styleOf(foot)) });
}

function sameAverages(cid) {
  for (const cell of all('.gb-scores-avg')) {
    const value = cell.querySelector('.gb-avg-val');
    const aid = cell.dataset.aid;
    const { text, level } = readClassAverage(cid, aid);
    expect(text.replace(' · ', '') || '—', aid).toBe(said(value));
    expect(level, aid).toBe(text ? levelIn(styleOf(value)) : 0);
  }
}

let classes = 0;
const same = fc.property(madeUpClass, made => {
  const cid = 'odd' + classes++; // a new class each time: nothing kept from the last one
  mount(() => seed(cid, made), { course: cid });
  try {
    PageGradebook.render();
    // The grid is there whenever there is someone and something to mark: an empty page would compare nothing.
    const cells = readStudents(cid, 'lastName').length * readAssessments(cid).length;
    expect(all('.gb-scores-cell')).toHaveLength(cells);
    expect(all('.gb-scores-avg')).toHaveLength(cells ? readAssessments(cid).length : 0);
    sameCells(cid);
    sameOveralls(cid);
    sameAverages(cid);
  } finally {
    unmount();
  }
});

it(`says the same as today's page on ${RUNS} made-up classes`, { timeout: 20000 + RUNS * 200 }, async () => {
  await fc.assert(same, { numRuns: RUNS });
});
