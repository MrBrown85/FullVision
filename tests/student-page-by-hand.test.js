/**
 * What the rebuilt Student page says of one student on a real class (data-api/ and features/student/model/, nothing
 * replaced), against answers worked out by hand:
 *   Tests 60%: quiz 16/20 and a missing essay 0/20 = 40%. Labs 40%: a rubric of 3+ and 2 is 5.33 of 8, and a skill at 2
 *   is 2 of 4: 7.33 of 12 = 61.1%. Course: 24 + 24.4 = 48.4%. With the essay left out, Tests is 80%: 48 + 24.4 = 72.4%.
 *   Ask: (3.33 + 2) ÷ 2 = 2.7. Plan: 2.0. Their folder: 2.3.
 * The trip is Excused, the draft isn't assigned yet, and December's test is still to come.
 */
import './setup.js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { readPieceFeedback } from '../data-api/pieceFeedback.ts';
import { readLevelByHand } from '../data-api/setLevel.ts';
import { readCompetenciesTab } from '../features/student/model/competencies.ts';
import { readCompetencyInside } from '../features/student/model/evidence.ts';
import { readGradesTab } from '../features/student/model/grades.ts';
import { readOverview } from '../features/student/model/overview.ts';
import { ANA, CID, seedStudentClass } from './helpers/student-class.js';

beforeAll(() => vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(new Date('2026-11-09T20:00:00Z')));
afterAll(() => vi.useRealTimers());
const inStyle = (style, config) => {
  seedStudentClass(style, config);
  noteChoice();
};
beforeEach(() => inStyle('both'));
const overview = () => readOverview(CID, ANA, 'whole');
const grades = (by = 'category') => readGradesTab(CID, ANA, by, 'all', '', 'whole');
const [folder, others] = [0, 1].map(at => () => readCompetenciesTab(CID, ANA, 'map', 'whole').groups[at]);

it('says the grade as each class shows it (E2)', () => {
  expect(overview().now).toMatchObject({ big: 'IE', beside: '48.4%', pill: { text: '2.3 · 58% Developing' } });
  inStyle('letter');
  expect(overview().now).toMatchObject({ big: 'IE', beside: '48.4%', pill: null });
  inStyle('proficiency');
  expect(overview().now).toMatchObject({ big: '2.3', beside: 'Developing', pill: null });
  _cache.scores[CID] = {};
  _cache.statuses[CID] = {};
  clearProfCache();
  noteChoice();
  expect(overview().now).toMatchObject({ big: '', beside: 'No grade yet' });
});

it('says where the grade goes with the missing work in, by the category weights (E3)', () => {
  expect(overview().withAll).toMatchObject({ big: 'C+', beside: '72.4%', change: 'IE → C+' });
  expect(overview().missing).toMatchObject({ count: 1, cost: 'Costing you 24%' });
});

it('draws the grade on the day of each piece assessed or missing, then today, and no other day (F1)', () => {
  expect(overview().chart.points.map(({ said }) => said)).toEqual([
    'Sep 14: B 80%. quiz 80%',
    'Oct 12: B 74.7% Proficient. lab 2.7 · 67%',
    'Oct 20: C- 50.7% Proficient. essay 0%',
    'Nov 3: IE 48.4% Developing. skill 2.0 · 50%',
    'Today: IE 48.4% Developing',
  ]);
});

it('gives each bar its level, its word and which way it moved (G4)', () => {
  const bars = overview().competencies.groups.flatMap(group => group.bars);
  expect(bars.map(({ said }) => said)).toEqual([
    'I can ask: 2.7 · 67% Proficient, ↓ Down from 3.3 · 83%',
    'I can plan: 2.0 · 50% Developing, Steady at 2.0 · 50%',
  ]);
});

it('leaves a draft out of every list and grade (A9)', () => {
  const ids = by => grades(by).groups.flatMap(group => group.rows.map(({ title }) => title));
  for (const by of ['category', 'type', 'date'])
    expect(ids(by).sort()).toEqual(['ahead', 'essay', 'lab', 'quiz', 'skill', 'trip']);
  expect(overview().missing.handedIn).toBe('4 of 5 handed in'); // the trip is excused
});

it('holds no private note and nothing of another student (E1)', () => {
  const before = JSON.stringify(overview());
  expect(before).not.toMatch(/Kept back|Ben|Blake/);
  _cache.scores[CID].ben[0].score = 20;
  clearProfCache();
  noteChoice();
  expect(JSON.stringify(overview())).toBe(before);
});

it('gives feedback its criteria, their own levels and what they count as, and none on Missing or Excused work (J2 J3 J6)', () => {
  const rows = id => readPieceFeedback(CID, ANA, id).rows.map(({ name, score, comment }) => [name, score, comment]);
  expect(rows('lab')).toEqual([
    ['Asks', '5 Proficient · Proficient +', 'Ask why, too'],
    ['Plans', '3 Barely Adequate · Developing', ''],
  ]);
  expect(rows('skill')).toEqual([
    ['I can ask', 'Developing', ''],
    ['I can plan', 'Developing', ''],
  ]);
  for (const id of ['essay', 'trip']) {
    expect(getScoreComment(CID, ANA, id)).toBe(`Kept back: ${id}`);
    expect(readPieceFeedback(CID, ANA, id)).toEqual({ comment: '', isSinglePoint: false, rows: [] });
  }
});

it('gives each folder and row its level, and says when each competency counts on its own (L4 L5 M6)', () => {
  expect(folder()).toMatchObject({ name: 'Inquiry', note: '', badge: { text: '2.3 · 58% Developing' } });
  const [ask, plan] = folder().rows;
  expect([ask.name, ask.wording, ask.badge.text]).toEqual(['Questioning', 'I can ask', '2.7 · 67% Proficient']);
  expect(ask.scale.cells.map(Math.round)).toEqual([100, 100, 67, 0]);
  expect(plan.badge.text).toBe('2.0 · 50% Developing');
  expect(ask.facts.map(({ name, value, note }) => [name, value, note])).toEqual([
    ['Level', '2.7 · 67% · Proficient', 'Average of all scores · 2 scores'],
    ['Latest', '2 on skill, Nov 3', ''],
    ['Since the Start', '3.3 · 83% → 2.0 · 50%', 'The first four weeks to the last four'],
    ['Override', 'None', 'The level is calculated'],
  ]);
  expect(others()).toMatchObject({ name: 'Other Competencies', badge: null });
  expect(others().rows).toMatchObject([{ name: 'Safety', canOpen: false, badge: { text: 'Not yet' } }]);
  inStyle('both', { foldersCountAsOne: false });
  expect(folder().note).toBe('Each competency counts on its own.');
});

it('compares the kinds of work a competency was scored on, the highest first (M5)', () => {
  const { byType } = readCompetencyInside(CID, ANA, 'secA', 'Proficient');
  expect(byType.map(({ name, text }) => [name, text])).toEqual([
    ['Lab', '3.3 · 83%'],
    ['Performance', '2.0 · 50%'],
  ]);
});

it('says the calculated level whatever is set, and the four in the class’s order (P2)', () => {
  setSectionOverride(CID, ANA, 'secA', 4, 'Seen in class');
  noteChoice();
  const { set, workedOut, choices } = readLevelByHand(CID, ANA, 'secA');
  expect([set.level, workedOut.text, workedOut.word]).toEqual([4, '2.7 · 67%', 'Proficient']);
  expect(choices.map(({ level }) => level)).toEqual([4, 3, 2, 1]);
  expect(choices.filter(({ isWorkedOut }) => isWorkedOut).map(({ level }) => level)).toEqual([3]);
  inStyle('letter', { levelOrder: 'asc' });
  expect(readLevelByHand(CID, ANA, 'secA').choices.map(({ level }) => level)).toEqual([1, 2, 3, 4]);
  expect(readLevelByHand(CID, ANA, 'secA').workedOut.text).toBe('67%');
  expect(readLevelByHand(CID, ANA, 'secC').workedOut.text).toBe('—');
});

it('gives Course Grade the same percent as the header, whatever the class shows, and — with none (Q2)', () => {
  const said = style => (inStyle(style), grades().grade.text);
  expect(['letter', 'proficiency', 'both'].map(said)).toEqual(['IE 48.4%', '2.3 Developing', '2.3 · IE 48.4%']);
  _cache.scores[CID] = {};
  _cache.statuses[CID] = {};
  clearProfCache();
  noteChoice();
  expect(grades().grade.text).toBe('—');
});

it('puts work with no unit, category or type in a group of its own, last (R2)', () => {
  const { assessments } = _cache;
  assessments[CID].find(({ id }) => id === 'essay').categoryId = null;
  noteChoice();
  const groups = by => grades(by).groups.map(({ name, rows }) => [name, rows.map(({ title }) => title)]);
  expect(groups('module')).toEqual([['No Unit', ['ahead', 'skill', 'trip', 'essay', 'lab', 'quiz']]]);
  _cache.modules[CID] = [{ id: 'unit', name: '' }];
  assessments[CID].find(({ id }) => id === 'quiz').moduleId = 'unit';
  noteChoice();
  expect(groups('module')[0]).toEqual(['Untitled Unit', ['quiz']]);
  expect(groups('category').at(-1)).toEqual(['No Category', ['essay']]);
  expect(groups('type').at(-1)).toEqual(['No Type', ['ahead', 'trip', 'essay']]);
});
