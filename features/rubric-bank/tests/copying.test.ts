import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { copyRubricTo } from '../../../data-api/linkedRubrics.ts';
import { copyButton, copyChoices } from '../model/copying.ts';
import { LAB, openMade, OTHER, rubricIn } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});

it('says what each class would get, and won’t make a second linked copy (P7 P10 P11 P12)', async () => {
  const [before] = copyChoices(classId, rubricIn(classId));
  expect(before).toMatchObject({ hasIt: false, says: ['2 criteria, no competencies'] });
  await copyRubricTo(classId, LAB, [OTHER]);
  expect(copyChoices(classId, rubricIn(classId))[0]?.hasIt).toBe(true);
  expect([copyButton(0), copyButton(2)]).toEqual(['Copy', 'Copy to 2 classes']);
});
