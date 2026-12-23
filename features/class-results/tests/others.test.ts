import { expect, it } from 'vitest';
import { toAssessmentId, toClassId } from '../../../data-api/ids.ts';
import { classLines } from '../model/others.ts';

const copy = (name: string) => ({
  classId: toClassId(name),
  assessmentId: toAssessmentId('work'),
  className: name,
});
const [own, other, empty] = [copy('8A'), copy('8B'), copy('8C')];
const figure = (text: string) => ({ text, level: 3, word: '', fill: 60 });

it('puts this class first, and leaves out one with no average (C8)', () => {
  const lines = classLines(own, [other, empty], ({ className }) => figure(className === '8C' ? '' : '3.0'));
  expect(lines.map(({ name, isThis }) => [name, isThis])).toEqual([
    ['This Class', true],
    ['8B', false],
  ]);
});

it('compares nothing when this class has no average', () => {
  expect(classLines(own, [other], ({ className }) => figure(className === '8A' ? '' : '3.0'))).toEqual([]);
});
