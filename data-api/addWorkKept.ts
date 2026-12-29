// What Add Work keeps on this device: Column or Grid, and how the last scan was split. Never a student, a file's name or the
// order of a pile. Today's page keeps the same (teacher/add-work-class.ts, add-work-split-setup.ts).
import { MOST_PAGES } from './addWork.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { toAssessmentId, toClassId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';
import type { WorkPlace } from './sameAssessment.ts';

export type Layout = 'column' | 'grid';
const LAYOUT = 'fv-add-work-class-layout';
const SETUP = 'fv-add-work-split-setup';

export const readLayout = (): Layout => (getViewPref(LAYOUT) === 'grid' ? 'grid' : 'column');
export const keepLayout = (layout: Layout): void => void _safeLSSet(LAYOUT, layout);

/** How a scan was split. */
export interface SplitSetup {
  readonly perStudent: number;
  readonly leavesBlanksOut: boolean;
}

/** The last one, and where it was. Null when none is kept. */
export function lastSetup(): (SplitSetup & WorkPlace) | null {
  const { cid, aid, per, leaveOut } = fieldsOf(_safeParseLS(SETUP, null));
  const perStudent = Math.round(numberOf(per) ?? 0);
  if (perStudent < 1 || perStudent > MOST_PAGES || typeof leaveOut !== 'boolean') return null;
  return {
    perStudent,
    leavesBlanksOut: leaveOut,
    classId: toClassId(textOf(cid)),
    assessmentId: toAssessmentId(textOf(aid)),
  };
}

/** The last one, and the assessment it was for, '' when that is gone. Null when none is kept. */
export function readLastSetup(): (SplitSetup & { readonly title: string }) | null {
  const last = lastSetup();
  if (!last) return null;
  const { classId, assessmentId, ...setup } = last;
  const from = listOf(getAssessments(classId)).find(piece => fieldsOf(piece)['id'] === assessmentId);
  return { ...setup, title: textOf(fieldsOf(from)['title']) };
}

export function keepSetup({ classId, assessmentId }: WorkPlace, { perStudent, leavesBlanksOut }: SplitSetup): void {
  _safeLSSet(SETUP, JSON.stringify({ cid: classId, aid: assessmentId, per: perStudent, leaveOut: leavesBlanksOut }));
}
