// What Add Work keeps on this device: Column or Grid, and how the last scan was split.
import { keepHere, readHere, readJsonHere } from './device.ts';
import { layer } from './parts.ts';
import { MOST_PAGES } from './addWork.ts';
import { fieldsOf, numberOf, textOf } from './check.ts';
import { toAssessmentId, toClassId } from './ids.ts';
import type { WorkPlace } from './sameAssessment.ts';

export type Layout = 'column' | 'grid';

const LAYOUT = 'fv-add-work-class-layout';

const SETUP = 'fv-add-work-split-setup';

export const readLayout = (): Layout => (readHere(LAYOUT) === 'grid' ? 'grid' : 'column');

export const keepLayout = (layout: Layout): void => keepHere(LAYOUT, layout);

/** How a scan was split. */
export interface SplitSetup {
  readonly perStudent: number;
  readonly leavesBlanksOut: boolean;
}

/** The last one, and where it was. Null when none is kept. */
function lastSetup(): (SplitSetup & WorkPlace) | null {
  const { cid, aid, per, leaveOut } = fieldsOf(readJsonHere(SETUP));
  const perStudent = Math.round(numberOf(per) ?? 0);
  if (perStudent < 1 || perStudent > MOST_PAGES || typeof leaveOut !== 'boolean') return null;
  return {
    perStudent,
    leavesBlanksOut: leaveOut,
    classId: toClassId(textOf(cid)),
    assessmentId: toAssessmentId(textOf(aid)),
  };
}

export function keepSetup({ classId, assessmentId }: WorkPlace, { perStudent, leavesBlanksOut }: SplitSetup): void {
  keepHere(SETUP, JSON.stringify({ cid: classId, aid: assessmentId, per: perStudent, leaveOut: leavesBlanksOut }));
}

/** The last one, and the assessment it was for, '' when that is gone. Null when none is kept. */
export function readLastSetup(): (SplitSetup & { readonly title: string }) | null {
  const last = lastSetup();
  if (!last) return null;
  const { classId, assessmentId, ...setup } = last;
  const from = layer().work.read(classId, assessmentId);
  return { ...setup, title: from?.title ?? '' };
}
