import { expect, it } from 'vitest';
import { counted, LABELS, listed } from '../model/labels.ts';

it('counts and lists as a sentence does', () => {
  expect([counted(1, 'Criterion', 'Criteria'), counted(3, 'Criterion', 'Criteria')]).toEqual([
    '1 Criterion',
    '3 Criteria',
  ]);
  expect(listed(['Block A', 'Block B', 'Block C'])).toBe('Block A, Block B and Block C');
  expect(new Set(Object.values(LABELS)).size).toBe(Object.values(LABELS).length);
});
