import { beforeEach, expect, it, vi } from 'vitest';
import { readCategories } from '../../../data-api/assessments.ts';
import { readClass } from '../../../data-api/classes.ts';
import { toCategoryId, toClassId, toCompetencyId, toRubricId } from '../../../data-api/ids.ts';
import type { FormStart, Rubric } from '../../../data-api/newAssessment.ts';
import { createAssessment, readChoosable, readFormStart } from '../../../data-api/newAssessment.ts';
import {
  countsTowardNone,
  discardMessage,
  draftCreated,
  firstDraft,
  isDueEarly,
  isFilledIn,
  isFromRubric,
  seenFrom,
  stopOf,
  withAssigned,
  withMoved,
  withRubric,
} from '../model/draft.ts';

vi.mock('../../../data-api/assessments.ts', () => ({ readCategories: vi.fn() }));
vi.mock('../../../data-api/classes.ts', () => ({ readClass: vi.fn() }));
vi.mock('../../../data-api/newAssessment.ts', () => ({
  createAssessment: vi.fn(),
  readChoosable: vi.fn(),
  readFormStart: vi.fn(),
}));

const CLASS = toClassId('sci8');
const plan = toCompetencyId('plan');
const ask = toCompetencyId('ask');
const START: FormStart = { today: '2026-10-28', scoring: null, lastRubricId: null, studentsSee: true };
const scored: Rubric = { id: toRubricId('lab'), name: 'Lab', criteria: 2, competencyIds: [ask] };
const effort: Rubric = { id: toRubricId('effort'), name: 'Effort', criteria: 1, competencyIds: null };
const start = () => firstDraft(CLASS, []);

beforeEach(() => {
  vi.mocked(createAssessment).mockReset().mockReturnValue('created');
  vi.mocked(readFormStart).mockReturnValue(START);
  vi.mocked(readCategories).mockReturnValue([
    { id: toCategoryId('tests'), name: 'Tests', colour: '', pill: { fill: '', words: '' }, weight: 100 },
  ]);
  vi.mocked(readClass).mockReturnValue({ id: CLASS, name: 'Science 8', gradingStyle: 'both', archived: false });
  vi.mocked(readChoosable).mockReturnValue(
    [plan, ask].map(id => ({ id, storedAs: id, code: id, name: id, wording: '', colour: '' })),
  );
});

it('starts today, due in a week, on the last assessment’s scoring or a rubric (K14, K18)', () => {
  expect(start()).toMatchObject({ assigned: '2026-10-28', due: '2026-11-04', scoring: 'rubric', isAsLast: false });
  vi.mocked(readFormStart).mockReturnValue({ ...START, scoring: 'points' });
  expect(start()).toMatchObject({ scoring: 'points', isAsLast: true, points: '100' });
});

it('starts with the competencies a link names that the class has, and that alone is nothing to lose (A4)', () => {
  const linked = firstDraft(CLASS, [ask, toCompetencyId('gone')]);
  expect(linked.competencyIds).toEqual([ask]);
  expect(isFilledIn(linked, linked)).toBe(false);
});

it('moves the due date with Date Assigned until the teacher sets their own (K15, K16)', () => {
  const moved = withAssigned(start(), '2026-12-28');
  expect(moved.due).toBe('2027-01-04');
  expect(withAssigned(withAssigned(moved, ''), '2026-11-02').due).toBe('2026-11-09');
  expect(withAssigned({ ...moved, due: '2027-01-05' }, '2026-11-02').due).toBe('2027-01-05');
  expect(withAssigned({ ...moved, due: '' }, '2026-11-02').due).toBe('2026-11-09');
  expect(isDueEarly({ ...moved, due: '2026-12-27' })).toBe(true);
  expect(isDueEarly({ ...moved, due: '2026-12-28' })).toBe(false);
});

it('says the day students first see it, while the Student Page is on', () => {
  const on = (assigned: string) => seenFrom({ ...start(), assigned }, START);
  expect(on('2026-10-29')).toMatch(/^Students first see it on October 29, 2026\.$/);
  for (const day of ['2026-10-28', '2026-10-01', '']) expect(on(day)).toBe('Students see it as soon as you create it.');
  expect(seenFrom(start(), { ...START, studentsSee: false })).toBe('');
});

it('takes the competencies a rubric scores, and only those (K37, T19)', () => {
  const ticked = { ...start(), competencyIds: [plan] };
  const ruled = withRubric(ticked, scored);
  expect(ruled.competencyIds).toEqual([ask]);
  expect(isFromRubric(ruled, [scored])).toBe(true);
  expect(isFromRubric({ ...ruled, scoring: 'points' }, [scored])).toBe(false);
  expect(withRubric(ruled, null)).toMatchObject({ rubricId: null, competencyIds: [ask] });
  const free = withRubric(ticked, effort);
  expect(free.competencyIds).toEqual([plan]);
  expect(isFromRubric(free, [effort])).toBe(false);
});

it('says when it counts toward no proficiency, except in a class on letters (K38)', () => {
  expect(countsTowardNone(CLASS, start())).toBe(true);
  expect(countsTowardNone(CLASS, { ...start(), competencyIds: [plan] })).toBe(false);
  vi.mocked(readClass).mockReturnValue({ id: CLASS, name: '', gradingStyle: 'letter', archived: false });
  expect(countsTowardNone(CLASS, start())).toBe(false);
});

it('stops Create at the first thing missing, from the top (K4, K6, K22, K23)', () => {
  const titled = { ...start(), title: 'Lab' };
  expect(stopOf(CLASS, { ...start(), title: ' ' })?.at).toBe('title');
  expect(stopOf(CLASS, titled)?.at).toBe('category');
  const placed = { ...titled, categoryId: toCategoryId('tests') };
  expect(stopOf(CLASS, { ...placed, scoring: 'points', points: '0' })?.at).toBe('points');
  expect(stopOf(CLASS, { ...placed, points: '0' })).toBeNull();
  expect(stopOf(CLASS, { ...placed, scoring: 'competencies' })?.at).toBe('competencies');
  vi.mocked(readCategories).mockReturnValue([]);
  expect(stopOf(CLASS, titled)).toBeNull();
  expect(createAssessment).not.toHaveBeenCalled();
});

it('creates it from what was filled in, or says why not', () => {
  const draft = { ...start(), title: 'Lab', categoryId: toCategoryId('tests'), points: '12.5' };
  expect(draftCreated(CLASS, draft)).toBeNull();
  expect(createAssessment).toHaveBeenCalledWith(CLASS, expect.objectContaining({ title: 'Lab', outOf: 12.5 }));
  vi.mocked(createAssessment).mockReturnValue('not found');
  expect(draftCreated(CLASS, draft)?.words).toMatch(/no longer in this class/);
  vi.mocked(createAssessment).mockReturnValue('not allowed');
  expect(draftCreated(CLASS, draft)?.words).toMatch(/can’t add/);
});

it('knows when something would be lost, and names it (M8)', () => {
  expect(isFilledIn(start(), start())).toBe(false);
  expect(isFilledIn({ ...start(), isAsLast: true, followed: '' }, start())).toBe(false);
  for (const change of [{ title: 'L' }, { due: '' }, { competencyIds: [plan] }])
    expect(isFilledIn({ ...start(), ...change }, start())).toBe(true);
  expect(discardMessage({ ...start(), title: ' Lab ' })).toBe('Lab hasn’t been created.');
  expect(discardMessage(start())).toBe('This assessment hasn’t been created.');
});

it('takes the server’s id for a category, rubric or competency just made', () => {
  const draft = { ...withRubric(start(), scored), categoryId: toCategoryId('c1') };
  const moved = withMoved(draft, [
    { from: 'c1', to: 'real' },
    { from: 'lab', to: 'lab2' },
    { from: 'ask', to: 'ask2' },
  ]);
  expect(moved).toMatchObject({ categoryId: 'real', moduleId: null, rubricId: 'lab2', competencyIds: ['ask2'] });
});
