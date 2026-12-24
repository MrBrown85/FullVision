// Whether a class can take new work, or may only look as if it holds nothing.
import { readCategories } from '../../../data-api/assessments.ts';
import { readClassState } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';

/** Whether what this device has of the class is all there is, so a list with nothing in it means there is none. */
export function isWhole(classId: ClassId): boolean {
  const state = readClassState(classId);
  return state === 'here' || state === 'offline';
}

export type Readiness = 'ready' | 'coming' | 'failed';

/** Work made in a class with no categories needs none, so that must be known first. */
export function readinessOf(classId: ClassId): Readiness {
  if (isWhole(classId) || readCategories(classId).length) return 'ready';
  return readClassState(classId) === 'failed' ? 'failed' : 'coming';
}
