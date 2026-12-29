// What Add Work keeps on this device: Column or Grid, and how the last scan was split.
import type { SplitSetup } from '../data-api/addWorkKept.ts';
import { lastSetup } from '../data-api/addWorkKept.ts';
import { layer } from './parts.ts';

export { keepLayout, keepSetup, readLayout } from '../data-api/addWorkKept.ts';
export type { Layout, SplitSetup } from '../data-api/addWorkKept.ts';

/** The last one, and the assessment it was for, '' when that is gone. Null when none is kept. */
export function readLastSetup(): (SplitSetup & { readonly title: string }) | null {
  const last = lastSetup();
  if (!last) return null;
  const { classId, assessmentId, ...setup } = last;
  const from = layer().work.read(classId, assessmentId);
  return { ...setup, title: from?.title ?? '' };
}
