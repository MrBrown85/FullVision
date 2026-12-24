// The Grader as the Mac app can draw it so far. It has no lines for a group's members yet, so on work with rows graded for
// each student a level there could go to the wrong one. Goes when the Mac has them.
import { readRowsApart } from '../../../data-api/rowsApart.ts';
import type { GraderShown } from './grader.ts';
import { readGrader } from './grader.ts';
import { LABELS } from './labels.ts';
import type { GraderPlace } from './queue.ts';

const DOOR = { readGrader, readRowsApart };

const NOTHING = {
  notHere: LABELS.rowsApart,
  work: null,
  workFailed: '',
  noWork: '',
  cards: [],
  score: null,
  comment: null,
  grade: null,
  group: null,
  separateFrom: '',
  mayRevise: false,
  returning: null,
  revision: null,
  reflections: [],
  reportNote: null,
} as const;

/** Work with rows graded for each student says so, and takes nothing. */
export function readGraderOnMac(place: GraderPlace, door: typeof DOOR = DOOR): GraderShown | null {
  const shown = door.readGrader(place);
  return shown && door.readRowsApart(place.classId, place.assessmentId) ? { ...shown, ...NOTHING } : shown;
}
