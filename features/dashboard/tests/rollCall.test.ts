import { expect, it } from 'vitest';
import { toAssessmentId } from '../../../data-api/ids.ts';
import { pickedFrom } from '../model/rollCall.ts';

it('starts on the one last picked, else the newest with work to grade, else the newest (L2)', () => {
  const list = [0, 2, 1].map((toGrade, i) => ({ id: toAssessmentId(`a${i}`), title: '', toGrade }));
  expect(pickedFrom(list, 'a2')?.id).toBe('a2');
  expect(pickedFrom(list, 'gone')?.id).toBe('a1');
  expect(pickedFrom(list.slice(0, 1), '')?.id).toBe('a0');
  expect(pickedFrom([], '')).toBe(null);
});
