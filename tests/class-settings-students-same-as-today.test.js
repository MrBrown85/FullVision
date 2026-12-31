/**
 * The new Class Settings' Students tab (features/class-settings/, data-api/classStudents.ts) against today's
 * (teacher/cm-students.ts): made-up classes through both give the same rows, order, words and counts, and the same
 * typing leaves the same class stored. Today's table also has three email columns, which the new app does not
 * (decided Dec 23, 2026). It goes when the old page does.
 */
import './setup.js';
import { afterEach, expect, it, vi } from 'vitest';
import { readDesignations } from '../data-api/classStudents.ts';

afterEach(() => vi.restoreAllMocks());

it('offers the Ministry’s twelve designations, in today’s order and words (D11)', () => {
  const designations = readDesignations();
  expect(designations.map(({ code, name, needsIep, isModified }) => [code, name, needsIep, isModified])).toEqual(
    Object.entries(BC_DESIGNATIONS).map(([code, is]) => [code, is.name, is.iep, is.modified]),
  );
  expect(designations).toHaveLength(12);
});
