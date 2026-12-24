import { expect, it, vi } from 'vitest';
import { createAssessment } from '../../../data-api/newAssessment.ts';
import { toClassId } from '../../../data-api/ids.ts';
import { saveRubricBehind } from '../../../data-api/rubricSave.ts';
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
}));
vi.mock('../model/ready.ts', () => ({ isWhole: () => true, readinessOf: () => 'ready' }));
vi.mock('../../../data-api/access.ts', () => ({ may: () => true }));

const { start, now } = newBlank();
const written = { start, now: { ...now, style: 'advanced' as const } };
const opened = openForm(toClassId('sci8'));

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
