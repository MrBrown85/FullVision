import { expect, it, vi } from 'vitest';
import { createAssessment } from '../../../data-api/newAssessment.ts';
import { toAssessmentId, toClassId, toRubricId } from '../../../data-api/ids.ts';
import { saveEdit } from '../../../data-api/assessmentEdit.ts';
import { saveHandouts } from '../../../data-api/handouts.ts';
import { moveScoresTo, saveRubric, saveRubricBehind } from '../../../data-api/rubricSave.ts';
import { readWorkAsked, saveWorkAsked } from '../../../data-api/workAsked.ts';
import type { AssessmentForm } from '../model/form.ts';
import { openForm, withDraft } from '../model/form.ts';
import { newBlank } from '../model/rubricChosen.ts';
import { formSaved, settled } from '../model/saving.ts';

vi.mock('../../../data-api/newAssessment.ts', async actual => ({
  ...(await actual<object>()),
  createAssessment: vi.fn(),
  readFormStart: () => ({ scoring: 'rubric', lastRubricId: null, studentsSee: false, ownKinds: [] }),
}));
vi.mock('../../../data-api/rubricSave.ts', async actual => ({
  ...(await actual<object>()),
  saveRubricBehind: vi.fn(),
  saveRubric: vi.fn(),
  moveScoresTo: vi.fn(),
}));
vi.mock('../../../data-api/assessmentEdit.ts', async actual => ({
  ...(await actual<object>()),
  saveEdit: vi.fn(() => 'saved'),
}));
vi.mock('../../../data-api/handouts.ts', async actual => ({
  ...(await actual<object>()),
  saveHandouts: vi.fn(async () => []),
}));
vi.mock('../../../data-api/workAsked.ts', async actual => ({
  ...(await actual<object>()),
  readWorkAsked: vi.fn(),
  saveWorkAsked: vi.fn(),
}));
vi.mock('../model/ready.ts', () => ({ isWhole: () => true, readinessOf: () => 'ready' }));
vi.mock('../../../data-api/access.ts', () => ({ may: () => true }));

const { start, now } = newBlank();
const written = { start, now: { ...now, style: 'advanced' as const } };
const opened = openForm(toClassId('sci8'));
const LAB = toAssessmentId('lab');
/** The form on work the class has, with its title in. */
const editing: AssessmentForm = {
  ...opened,
  editing: { id: LAB, isDraft: false, scored: 4 },
  first: { ...opened.first, title: 'Lab' },
  draft: { ...opened.draft, title: 'Lab' },
};

it('saves a rubric written on the form before the work that is scored on it (M11)', async () => {
  const order: string[] = [];
  vi.mocked(saveRubricBehind).mockImplementation(() => void order.push('rubric'));
  vi.mocked(createAssessment).mockImplementation((_class, { rubricId }) => {
    order.push(rubricId === now.id ? 'work on it' : 'work without it');
    return 'created';
  });
  const form = settled(withDraft(opened, { ...opened.draft, title: 'Lab', blank: written }));
  expect((await formSaved(form, 'create')).stop).toBeNull();
  expect(order).toEqual(['rubric', 'work on it']);
});

it('says why it wasn’t created', async () => {
  vi.mocked(createAssessment).mockReturnValue('not found');
  const form = withDraft(opened, { ...opened.draft, title: 'Lab' });
  expect((await formSaved(form, 'create')).stop?.words).toMatch(/no longer in this class/);
  expect((await formSaved(opened, 'create')).stop?.at).toBe('title');
});

it('keeps Save as Draft a Draft, which no student sees, and creates the rest assigned (M2)', async () => {
  vi.mocked(createAssessment).mockReset().mockReturnValue('created');
  const form = withDraft(opened, { ...opened.draft, title: 'Lab' });
  await formSaved(form, 'draft');
  await formSaved(form, 'create');
  expect(vi.mocked(createAssessment).mock.calls.map(([, , more]) => more?.isDraft)).toEqual([true, false]);
});

it('moves the students’ scores to a copied rubric’s rows, once the server has named them (T24)', async () => {
  const from = { rows: {}, boxes: {} };
  const saved = { ...now, id: toRubricId('named') };
  vi.mocked(saveRubric).mockResolvedValue(saved);
  const draft = { ...editing.draft, rubricId: now.id, made: { rubric: now, from, keepsEach: true } };
  await formSaved({ ...editing, draft }, 'save');
  expect(vi.mocked(saveEdit).mock.calls.at(-1)?.[1].now.rubricId).toBe('named');
  expect(moveScoresTo).toHaveBeenCalledExactlyOnceWith('sci8', LAB, { rubric: now, from }, saved);
});

it('keeps the handouts added, a link typed and not added too (K44)', async () => {
  const handouts = { ...editing.draft.handouts, link: { address: 'example.com/lab', name: 'Lab Guide' } };
  await formSaved({ ...editing, draft: { ...editing.draft, handouts } }, 'save');
  const [, id, was, list] = vi.mocked(saveHandouts).mock.calls.at(-1) ?? [];
  expect([id, was, list?.map(({ title }) => title)]).toEqual([LAB, [], ['Lab Guide']]);
});

it('leaves how students hand it in as it is now, when only something else was changed (L2)', async () => {
  const elsewhere = { ...editing.draft.work, takes: !editing.draft.work.takes };
  vi.mocked(readWorkAsked).mockReturnValue(elsewhere);
  await formSaved({ ...editing, draft: { ...editing.draft, title: 'Lab 2' } }, 'save');
  expect(vi.mocked(saveWorkAsked).mock.calls.at(-1)?.[2]).toEqual(elsewhere);
});
