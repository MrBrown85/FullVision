import { beforeEach, expect, it, vi } from 'vitest';
import { may } from '../../../data-api/access.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import { classIdNow, readClassState } from '../../../data-api/classes.ts';
import { readModules } from '../../../data-api/competencies.ts';
import {
  toAssessmentId,
  toCategoryId,
  toClassId,
  toCompetencyId,
  toModuleId,
  toRubricId,
  toLinkedTagId,
} from '../../../data-api/ids.ts';
import type { NewScoring } from '../../../data-api/assessmentFields.ts';
import type { Rubric } from '../../../data-api/newAssessment.ts';
import { newAssessmentId, readFormStart, readRubrics } from '../../../data-api/newAssessment.ts';
import { isFilledIn, NO_LINK } from '../model/draft.ts';
import type { AssessmentForm } from '../model/form.ts';
import { goneWords, openForm, stopOfForm, withDraft, withNews } from '../model/form.ts';

vi.mock('../../../data-api/access.ts', () => ({ may: vi.fn() }));
vi.mock('../../../data-api/assessments.ts', () => ({ readCategories: vi.fn() }));
vi.mock('../../../data-api/assessmentEdit.ts', () => ({ readOpened: vi.fn() }));
vi.mock('../../../data-api/choosable.ts', () => ({ readChoosable: vi.fn() }));
vi.mock('../../../data-api/classes.ts', () => ({ classIdNow: vi.fn(), readClassState: vi.fn() }));
vi.mock('../../../data-api/competencies.ts', () => ({ readModules: vi.fn() }));
vi.mock('../../../data-api/newAssessment.ts', () => ({
  newAssessmentId: vi.fn(),
  readFormStart: vi.fn(),
  readRubrics: vi.fn(),
  readToday: () => '2026-10-28',
}));

const CLASS = toClassId('sci8');
const plan = toCompetencyId('plan');
const ask = toCompetencyId('ask');
const listen = toCompetencyId('listen');
const lab: Rubric = { id: toRubricId('lab'), name: 'Lab Rubric', criteria: 1, competencyIds: [ask] };
const effort: Rubric = { id: toRubricId('effort'), name: 'Effort', criteria: 1, competencyIds: null };

interface Has {
  readonly competencies?: readonly string[];
  readonly rubrics?: readonly Rubric[];
  /** Its category and its module. */
  readonly others?: boolean;
  readonly scoring?: NewScoring;
}

/** What the class has to choose from. */
function has({
  competencies = ['plan', 'ask', 'listen'],
  rubrics = [lab, effort],
  others = true,
  scoring = 'rubric',
}: Has) {
  vi.mocked(readChoosable).mockReturnValue(
    competencies.map(id => ({
      id: toCompetencyId(id),
      storedAs: toLinkedTagId(id),
      code: id.slice(0, 1).toUpperCase(),
      name: id,
      wording: '',
      colour: '',
    })),
  );
  vi.mocked(readRubrics).mockReturnValue(rubrics);
  vi.mocked(readCategories).mockReturnValue(
    others
      ? [{ id: toCategoryId('tests'), name: 'Tests', colour: '', pill: { fill: '', words: '' }, weight: 100 }]
      : [],
  );
  vi.mocked(readModules).mockReturnValue(others ? [{ id: toModuleId('unit'), name: 'Unit 1', colour: '' }] : []);
  vi.mocked(readFormStart).mockReturnValue({
    scoring: scoring,
    lastRubricId: null,
    studentsSee: false,
    ownKinds: [],
  });
}
/** What the teacher does. */
const change = (form: AssessmentForm, changes: Partial<AssessmentForm['draft']>) =>
  withDraft(form, { ...form.draft, ...changes });

let ids = 0;
beforeEach(() => {
  vi.mocked(may).mockReturnValue(true);
  vi.mocked(readClassState).mockReturnValue('here');
  vi.mocked(classIdNow).mockImplementation(id => id);
  vi.mocked(newAssessmentId).mockImplementation(() => toAssessmentId(`new${(ids += 1)}`));
  has({});
});

it('ticks the competencies a rubric scores, and only those, as it is chosen (K37, T19)', () => {
  const ruled = change(change(openForm(CLASS), { competencyIds: [plan] }), { rubricId: lab.id });
  expect(ruled.draft.competencyIds).toEqual([ask]);
  expect(change(ruled, { rubricId: null }).draft.competencyIds).toEqual([ask]);
  expect(change(ruled, { rubricId: effort.id }).draft.competencyIds).toEqual([ask]);
});

it('keeps the ticks changed after a rubric was chosen, on a return to Rubric and past it (T19)', () => {
  const ruled = change(openForm(CLASS), { rubricId: lab.id });
  const edited = change(change(ruled, { scoring: 'competencies' }), { competencyIds: [listen] });
  const back = change(edited, { scoring: 'rubric' });
  expect(back.draft).toMatchObject({ rubricId: lab.id, competencyIds: [listen] });
  expect(change(back, { title: 'Lab' }).draft.competencyIds).toEqual([listen]);
  expect(change(back, { scoring: 'competencies' }).draft.competencyIds).toEqual([listen]);
});

it('keeps the teacher’s ticks when the rubric is edited elsewhere to score something else', () => {
  const ticked = change(change(openForm(CLASS), { rubricId: effort.id }), { competencyIds: [plan, listen] });
  has({ rubrics: [lab, { ...effort, competencyIds: [ask] }] });
  const after = withNews(ticked, []);
  expect(after).toMatchObject({ draft: { competencyIds: [plan, listen] }, gone: [] });
  expect(change(after, { title: 'Lab' }).draft.competencyIds).toEqual([plan, listen]);
});

it('takes off what has left the class, and names each once', () => {
  const chosen = { categoryId: toCategoryId('tests'), moduleId: toModuleId('unit'), competencyIds: [plan, listen] };
  const form = change(openForm(CLASS), { title: 'Lab', ...chosen });
  has({ competencies: ['plan'], others: false });
  const after = withNews(form, []);
  expect(after.draft).toMatchObject({ title: 'Lab', categoryId: null, moduleId: null, competencyIds: [plan] });
  expect(goneWords(after.gone)).toBe('No longer in this class, so taken off here: Tests, Unit 1, L listen.');
  expect(withNews(after, []).gone).toEqual(after.gone);
  expect(goneWords([])).toBe('');
});

it('never changes how it is scored, and names the competencies that left', () => {
  const form = change(openForm(CLASS), { title: 'Lab', scoring: 'competencies', competencyIds: [plan] });
  has({ competencies: [] });
  expect(withNews(form, [])).toMatchObject({ draft: { scoring: 'competencies', competencyIds: [] }, gone: ['P plan'] });
});

it('follows the class until the teacher touches it, and a linked competency is not lost (A4)', () => {
  has({ competencies: [], scoring: 'points' });
  const opened = openForm(CLASS, { ...NO_LINK, competencyIds: [plan] });
  expect(opened.draft).toMatchObject({ scoring: 'points', competencyIds: [] });
  has({});
  const arrived = withNews(opened, []);
  expect(arrived.draft).toMatchObject({ scoring: 'rubric', competencyIds: [plan] });
  const touched = change(arrived, { description: 'x' });
  has({ scoring: 'points' });
  expect(withNews(touched, []).draft.scoring).toBe('rubric');
});

it('takes the server’s ids, and that alone is nothing to lose', () => {
  const moves = [
    { from: 'plan', to: 'plan2' },
    { from: 'effort', to: 'effort2' },
  ];
  const linked = change(change(openForm(CLASS, { ...NO_LINK, competencyIds: [plan] }), { title: 'L' }), { title: '' });
  const ruled = change(linked, { rubricId: effort.id });
  has({ competencies: ['plan2'], rubrics: [{ ...effort, id: toRubricId('effort2') }] });
  vi.mocked(classIdNow).mockReturnValue(toClassId('real')); // the news doesn't name the class itself
  const moved = withNews(ruled, moves);
  expect(moved).toMatchObject({ classId: 'real', gone: [], draft: { rubricId: 'effort2', competencyIds: ['plan2'] } });
  const untyped = withNews(linked, moves);
  expect(isFilledIn(untyped.draft, untyped.first)).toBe(false);
});

it('keeps a linked competency the server renames before the form is touched (A4)', () => {
  const opened = openForm(CLASS, { ...NO_LINK, competencyIds: [plan] });
  has({ competencies: ['plan2'] });
  expect(withNews(opened, [{ from: 'plan', to: 'plan2' }]).draft.competencyIds).toEqual(['plan2']);
});

it.each(['failed', 'coming'] as const)('takes nothing off while the class is %s', state => {
  const typed = change(openForm(CLASS), {
    categoryId: toCategoryId('tests'),
    rubricId: lab.id,
    competencyIds: [ask],
  });
  vi.mocked(readClassState).mockReturnValue(state);
  has({ competencies: [], rubrics: [] }); // its categories are there, its rubrics not yet
  expect(withNews(typed, [])).toEqual(typed);
  has({ competencies: [], rubrics: [], others: false });
  const empty = change(withNews(typed, []), { title: 'Lab' });
  expect(empty).toEqual({ ...typed, draft: { ...typed.draft, title: 'Lab' } });
  vi.mocked(readClassState).mockReturnValue('here');
  has({});
  expect(withNews(empty, [])).toMatchObject({ draft: empty.draft, gone: [] });
  has({ competencies: ['plan'] });
  expect(withNews(empty, []).gone).toEqual(['A ask']);
});

/** A form scored on the Lab Rubric, just after that was deleted elsewhere. */
function lost(): AssessmentForm {
  has({});
  const ruled = change(openForm(CLASS), { title: 'Lab', categoryId: toCategoryId('tests'), rubricId: lab.id });
  has({ rubrics: [effort] });
  return withNews(ruled, []);
}

it('stops once for a deleted rubric, whatever other news comes first', () => {
  const form = withNews(lost(), []);
  expect(stopOfForm(form)?.at).toBe('rubric');
  expect(stopOfForm(withNews({ ...form, isRubricLost: false }, []))).toBeNull();
});

it('does not stop for a deleted rubric once another is chosen, or it is scored another way', () => {
  expect(stopOfForm(change(lost(), { rubricId: effort.id }))).toBeNull();
  expect(stopOfForm(change(lost(), { scoring: 'competencies' }))).toBeNull();
});

it('keeps what is typed when the class itself is gone', () => {
  const form = change(openForm(CLASS), { title: 'Lab', categoryId: toCategoryId('tests') });
  vi.mocked(may).mockReturnValue(false);
  has({ others: false });
  expect(withNews(form, [])).toBe(form);
});
