/**
 * A rubric criterion's level over several assessments (shared/calc.ts, rubricCriterionAverage): each counts its Factor
 * times, and one with no score, Missing or Excused doesn't count. Worked out by hand.
 */
import './setup.js';
import { afterEach, expect, it } from 'vitest';
import { rubricCriterionAverage } from '../shared/calc.ts';
import { readRubricLevels } from '../data-api/studentRubrics.ts';
import { noteChoice } from '../data-api/changes.ts';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';

const CID = 'criterion';
const criterion = { id: 'cr', name: 'Evidence', tagIds: ['line'], levels: { 4: '', 3: '', 2: '', 1: '' }, weight: 1 };
const piece = (id, date, weight) => ({
  id,
  title: id,
  date,
  scoreMode: 'proficiency',
  rubricId: 'r',
  tagIds: [],
  weight,
});

const LEVELS = { early: 2, twice: 4, none: null, missing: 1, excused: 1 };
afterEach(() => clearClass(CID));

it('counts each assessment by its Factor, and only the scored ones (R6)', () => {
  const assessments = [
    piece('early', '2026-09-10'),
    piece('twice', '2026-10-01', 2),
    piece('none', '2026-10-08'),
    piece('missing', '2026-10-15', 5),
    piece('excused', '2026-10-20', 5),
  ];
  const scores = Object.entries(LEVELS).flatMap(([id, score]) =>
    score ? [{ id: `s-${id}`, assessmentId: id, tagId: 'line', score, date: '2026-10-01', type: 'summative' }] : [],
  );
  seedClass(CID, {
    students: [{ id: 'ana', firstName: 'Ana', lastName: 'Adams' }],
    assessments,
    rubrics: [{ id: 'r', name: 'Lab', criteria: [criterion] }],
    scores: { ana: scores },
    statuses: { 'ana:missing': 'NS', 'ana:excused': 'EXC' },
  });
  noteChoice();
  // (2 + 4 + 4) ÷ 3
  expect(rubricCriterionAverage(CID, 'ana', assessments, criterion)).toBeCloseTo(10 / 3, 10);
  const [table] = readRubricLevels(CID, 'ana');
  expect(table.criteria[0].average).toMatchObject({ text: '3.3', level: 3, word: 'Proficient' });
  expect(table.criteria[0].cells.map(({ full }) => full)).toEqual(['2.0', '4.0', '', '', '']);
  expect(rubricCriterionAverage(CID, 'ana', [assessments[2]], criterion)).toBe(0);
});
