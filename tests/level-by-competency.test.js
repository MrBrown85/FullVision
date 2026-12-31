/**
 * Grade by Competencies on rubric work, on the new data layer (data-api/byCompetency.ts): a level for a competency is saved on
 * every criterion that feeds it and on no other, and criteria that disagree show the lowest until it is given again.
 */
import { readFileSync } from 'node:fs';
import { beforeEach, expect, it } from 'vitest';
import { giveCompetencyLevel, readCompetencyMarks } from '../data-api/byCompetency.ts';
import { noteChoice } from '../data-api/changes.ts';
import { readMark } from '../data-api/marks.ts';
import { giveOnDoor, markOn, openOnDoor } from './helpers/kept-class-on-door.js';

const made = JSON.parse(readFileSync(new URL('./fixtures/old-answers/new-assessment.json', import.meta.url), 'utf8'));
const classId = made.class.id;
const [{ id: studentId }, { id: other }] = made.held.students;
const [, plan] = made.held.learningMaps.sections;
const words = { 1: 'd', 2: 'c', 3: 'b', 4: 'a' };
const criterion = (id, tagIds) => ({ id, name: id, tagIds, levels: words });
const rubric = {
  id: 'rubric',
  name: 'Lab',
  criteria: [criterion('steps', [plan.tags[0].id]), criterion('tools', [plan.tags[0].id]), criterion('effort', [])],
};
const lab = { id: 'lab', title: 'Lab', date: '2026-10-05', scoreMode: 'proficiency', rubricId: rubric.id, tagIds: [] };
const held = { ...made.held, rubrics: [rubric], assessments: [lab], scores: {} };
const cell = { classId, studentId, assessmentId: lab.id };

const saved = student =>
  Object.fromEntries(
    Object.entries(readMark({ ...cell, studentId: student }).levels).map(([row, { level, plusMinus }]) => [
      row,
      [level, plusMinus],
    ]),
  );
function give(level) {
  expect(giveCompetencyLevel(cell, plan.id, level).saved).toBe(true);
  noteChoice(); // the screens read again, as after every change
}
const shown = () => readCompetencyMarks(classId, studentId, lab.id)[plan.id];

beforeEach(() => openOnDoor(made.class, held));

it('is saved on each criterion that feeds it, for that student alone, and cleared from each', () => {
  give({ level: 3, plusMinus: 1 });
  expect([saved(studentId), saved(other)]).toEqual([{ steps: [3, 1], tools: [3, 1] }, {}]);
  give(null);
  expect(saved(studentId)).toEqual({});
});

it('shows the lowest where they disagree, and a level given then goes to both', () => {
  giveOnDoor(classId, [
    markOn(held, lab, studentId, 'steps', [2]),
    markOn(held, lab, studentId, 'tools', [4]),
    markOn(held, lab, studentId, 'effort', [1]),
  ]);
  expect(shown()).toEqual({ level: 2, plusMinus: 0, isMixed: true });
  give({ level: 2, plusMinus: 0 });
  expect(saved(studentId)).toEqual({ steps: [2, 0], tools: [2, 0], effort: [1, 0] });
  expect(shown()).toEqual({ level: 2, plusMinus: 0, isMixed: false });
});
