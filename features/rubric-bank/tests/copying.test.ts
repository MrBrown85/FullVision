import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { toLinkedTagId, toRubricId } from '../../../data-api/ids.ts';
import { copyRubricTo, duplicateRubric } from '../../../data-api/linkedRubrics.ts';
import { saveRubricBehind } from '../../../data-api/rubricSave.ts';
import { newBoxId, readStudentsScored } from '../../../data-api/wholeRubric.ts';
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

it('a copy keeps everything written, takes a number where its name is taken, and never a score (P9 P11 O19)', async () => {
  const levels = [1, 2, 3].map(k => ({ k, name: `Step ${k}`, level: k, mod: 0 }));
  const plain = rubricIn(classId);
  const box = { id: newBoxId(), level: 3, label: 'Two sources' };
  const comment = { level: 3, text: 'Clear evidence.' };
  const rows = plain.rows.map((row, at) =>
    at
      ? row
      : {
          ...row,
          tagIds: ['made-plan', 'ask'].map(toLinkedTagId),
          weight: 2,
          points: { 1: 1, 2: 2, 3: 5, 4: 8 },
          boxes: [box],
          comments: [comment],
        },
  );
  saveRubricBehind(classId, { ...plain, levels, rows, comments: ['Good work.'] });
  const first = rubricIn(classId);
  const written = ({ name: _name, id: _id, copyGroup: _group, rows: list, ...rubric }: typeof first) => ({
    ...rubric,
    rows: list.map(({ id: _row, tagIds: _tags, boxes, ...row }) => ({
      ...row,
      boxes: boxes.map(({ level, label }) => [level, label]),
    })),
  });
  // The class already has one of that name.
  saveRubricBehind(OTHER, { ...first, id: toRubricId('theirs'), copyGroup: '' });
  const there = (await copyRubricTo(classId, LAB, [OTHER]))[OTHER];
  const here = duplicateRubric(classId, LAB);
  if (!there || !here) throw new Error('No copy was made.');
  expect(rubricIn(OTHER, there)).toMatchObject({ name: 'Lab Report (2)', copyGroup: rubricIn(classId).copyGroup });
  expect(rubricIn(OTHER, toRubricId('theirs')).name).toBe('Lab Report');
  expect(rubricIn(classId, here)).toMatchObject({ name: 'Lab Report (2)', copyGroup: '' });
  for (const copy of [rubricIn(OTHER, there), rubricIn(classId, here)]) expect(written(copy)).toEqual(written(first));
  expect(copyChoices(classId, rubricIn(classId, here))[0]?.says).toContain(
    'Other 8 already has a rubric with this name; the copy will be called Lab Report (3).',
  );
  expect(rubricIn(OTHER, there).rows[0]?.tagIds).toEqual(['other-plan']);
  expect(rubricIn(classId, here).rows[0]?.tagIds).toEqual(['made-plan', 'ask']);
  expect([
    readStudentsScored(classId, LAB),
    readStudentsScored(OTHER, there),
    readStudentsScored(classId, here),
  ]).toEqual([3, 0, 0]);
});
