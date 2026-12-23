import { beforeEach, expect, it, vi } from 'vitest';
import { may } from '../../../data-api/access.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import { readModules } from '../../../data-api/competencies.ts';
import {
  toAssessmentId,
  toCategoryId,
  toClassId,
  toCompetencyId,
  toModuleId,
  toRubricId,
} from '../../../data-api/ids.ts';
import type { NewScoring, Rubric } from '../../../data-api/newAssessment.ts';
import { newAssessmentId, readChoosable, readFormStart, readRubrics } from '../../../data-api/newAssessment.ts';
import { isFilledIn } from '../model/draft.ts';
import type { AssessmentForm } from '../model/form.ts';
import { goneWords, openForm, withDraft, withNews } from '../model/form.ts';

vi.mock('../../../data-api/access.ts', () => ({ may: vi.fn() }));
vi.mock('../../../data-api/assessments.ts', () => ({ readCategories: vi.fn() }));
vi.mock('../../../data-api/competencies.ts', () => ({ readModules: vi.fn() }));
vi.mock('../../../data-api/newAssessment.ts', () => ({
  newAssessmentId: vi.fn(),
  readChoosable: vi.fn(),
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
      storedAs: id,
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
  });
}
/** What the teacher does. */
const change = (form: AssessmentForm, changes: Partial<AssessmentForm['draft']>) =>
  withDraft(form, { ...form.draft, ...changes });

let ids = 0;
beforeEach(() => {
  vi.mocked(may).mockReturnValue(true);
  vi.mocked(newAssessmentId).mockImplementation(() => toAssessmentId(`new${(ids += 1)}`));
  has({});
});

it('takes the competencies a rubric scores, and only those, each time it is what scores the work (K37, T19)', () => {
  const ruled = change(change(openForm(CLASS, []), { competencyIds: [plan] }), { rubricId: lab.id });
  expect(ruled.draft.competencyIds).toEqual([ask]);
  const edited = change(change(ruled, { scoring: 'points' }), { competencyIds: [plan, listen] });
  expect(edited.draft.competencyIds).toEqual([plan, listen]);
  expect(change(edited, { scoring: 'rubric' }).draft.competencyIds).toEqual([ask]);
  expect(change(ruled, { rubricId: null }).draft.competencyIds).toEqual([ask]);
  expect(change(edited, { scoring: 'rubric', rubricId: effort.id }).draft.competencyIds).toEqual([plan, listen]);
});

it('takes a rubric’s competencies again when it is edited meanwhile (T19)', () => {
  const ruled = change(openForm(CLASS, []), { rubricId: lab.id });
  has({ rubrics: [{ ...lab, competencyIds: [plan, listen] }] });
  expect(withNews(ruled, [])).toMatchObject({ draft: { competencyIds: [plan, listen] }, gone: [] });
});

it('takes off what has left the class, and names each once', () => {
  const chosen = { categoryId: toCategoryId('tests'), moduleId: toModuleId('unit'), competencyIds: [plan, listen] };
  const form = change(openForm(CLASS, []), { title: 'Lab', ...chosen });
  has({ competencies: ['plan'], others: false });
  const after = withNews(form, []);
  expect(after.draft).toMatchObject({ title: 'Lab', categoryId: null, moduleId: null, competencyIds: [plan] });
  expect(goneWords(after.gone)).toBe('No longer in this class, so taken off here: Tests, Unit 1, L listen.');
  expect(withNews(after, []).gone).toEqual(after.gone);
  expect(goneWords([])).toBe('');
});

it('goes back to Rubric when the class has no competencies left to score each of', () => {
  const form = change(openForm(CLASS, []), { title: 'Lab', scoring: 'competencies', competencyIds: [plan] });
  has({ competencies: [] });
  expect(withNews(form, []).draft).toMatchObject({ scoring: 'rubric', competencyIds: [] });
});

it('follows the class until the teacher touches it, and a linked competency is not lost (A4)', () => {
  has({ competencies: [], scoring: 'points' });
  const opened = openForm(CLASS, [plan]);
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
    { from: 'sci8', to: 'real' },
  ];
  const linked = change(change(openForm(CLASS, [plan]), { title: 'L' }), { title: '' });
  const ruled = change(linked, { rubricId: effort.id });
  has({ competencies: ['plan2'], rubrics: [{ ...effort, id: toRubricId('effort2') }] });
  const moved = withNews(ruled, moves);
  expect(moved).toMatchObject({ classId: 'real', gone: [], draft: { rubricId: 'effort2', competencyIds: ['plan2'] } });
  const untyped = withNews(linked, moves);
  expect(isFilledIn(untyped.draft, untyped.first)).toBe(false);
});

it('keeps what is typed when the class itself is gone', () => {
  const form = change(openForm(CLASS, []), { title: 'Lab', categoryId: toCategoryId('tests') });
  vi.mocked(may).mockReturnValue(false);
  has({ others: false });
  expect(withNews(form, [])).toBe(form);
});
