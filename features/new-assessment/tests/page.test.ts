import { expect, it, vi } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { openForm } from '../model/form.ts';
import { readForm } from '../model/page.ts';

vi.mock('../../../data-api/changes.ts', async load => ({ ...(await load<object>()), onChange: () => () => {} }));

/** As it comes back from the Mac: the same words, and nothing the same object. */
const crossed = <T>(value: T): T => structuredClone(value);

it('is one assessment however often the Mac asks, and a due date still follows the day it is assigned', () => {
  const opened = openForm(toClassId('none'), []);
  const once = readForm(crossed(opened), crossed(opened.draft)).form;
  const twice = readForm(crossed(once), crossed(once.draft)).form;
  expect(twice.draft).toEqual(opened.draft);

  const moved = readForm(crossed(twice), { ...twice.draft, title: 'Lab', assigned: '2026-10-05' });
  expect(moved.form.draft).toMatchObject({ id: opened.draft.id, title: 'Lab', due: '2026-10-12' });
});
