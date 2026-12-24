import { expect, it } from 'vitest';
import { boxOf, insertAt, placeFor } from '../model/parts.ts';
import { typedRow } from '../model/rows.ts';

const inStep = (step: string) => typedRow(step, { step });

it('puts a new sentence after its box’s last, or a box before it, and takes no other’s place (E19)', () => {
  const rows = ['grade', 'habits', 'closer'].map(inStep);
  expect(placeFor(rows, 'strength')).toBe(1);
  expect(placeFor(rows, 'habits')).toBe(2);
  expect(placeFor([], 'next')).toBe(0);
  expect(insertAt(rows, 1, inStep('overall')).map(boxOf)).toEqual(['grade', 'strength', 'habits', 'class']);
});

it('keeps the teacher’s own sentence in the box it was written in', () => {
  expect([typedRow('Mine.', { box: 'missing' }), typedRow('Mine.')].map(boxOf)).toEqual(['missing', 'yours']);
});
