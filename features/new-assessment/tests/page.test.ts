import { expect, it, vi } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { withAssigned } from '../model/draft.ts';
import { openForm } from '../model/form.ts';
import { changeHeld, heard, heldForm, holdForm } from '../model/page.ts';

vi.mock('../../../data-api/changes.ts', async load => ({ ...(await load<object>()), onChange: () => () => {} }));

it('is one assessment however often the Mac asks, and a due date still follows the day it is assigned', () => {
  const opened = openForm(toClassId('none'));
  holdForm(opened);
  changeHeld(() => ({ title: 'Lab' }));
  heard([]);
  expect(heldForm()?.form.draft).toMatchObject({ id: opened.draft.id, title: 'Lab' });

  changeHeld(draft => withAssigned(draft, '2026-10-05'));
  expect(heldForm()?.form.draft).toMatchObject({ id: opened.draft.id, title: 'Lab', due: '2026-10-12' });
});
