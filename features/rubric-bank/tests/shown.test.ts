import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { readShown } from '../model/shown.ts';
import { LAB, openMade, OTHER } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});

it('shows another class’s rubric with no stats of its scores, as somewhere to copy from (P3)', () => {
  const shown = readShown(OTHER, { from: classId, rubricId: LAB, only: '' });
  expect(shown?.soFar).toBeNull();
  expect(shown?.about).toBe('From Made 8 · 2 Criteria · Used in 2 Made 8 Assessments');
});
