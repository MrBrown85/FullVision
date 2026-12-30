// What is saved of one student's report comment, and saving it: the words and their approval, the six work habits, what
// the student is reported on, and attendance. The words and what they were built from are one save.
import type { Attendance, CommentChange, CommentPlace, CommentRecord, SavedComment } from '../data-api/commentSaved.ts';
import { plainText } from '../data-api/commentShown.ts';
import { passOn } from '../data-api/passOn.ts';
import { may } from './access.ts';
import { dataVersion, reportChanges } from './changes.ts';
import type { ClassId } from './ids.ts';
import { openClassId } from './open.ts';
import { layer } from './parts.ts';
import { attendanceOf, readTotals } from './termAttendance.ts';

export { BASES } from '../data-api/commentSaved.ts';
export type * from '../data-api/commentSaved.ts';

type Reports = ReturnType<typeof layer>['reports'];
type Change = Parameters<Reports['save']>[2];

const at = ({ studentId, report }: CommentPlace) => ({ student: studentId, report });

export function readSavedComment(place: CommentPlace): SavedComment {
  const { words, approvedAt, basis, deadline, habits, piece, record } = layer().reports.read(place.classId, at(place));
  return {
    words: plainText(words),
    approvedAt: approvedAt ?? '',
    basis,
    deadline: deadline ?? '',
    habits: Object.fromEntries(
      Object.entries(habits).flatMap(([key, value]) => (value === null ? [] : [[key, value]])),
    ),
    piece,
    focus: '',
    record: record as CommentRecord | null,
  };
}

let totals: ReturnType<typeof readTotals> | null = null;
let ofTotals = 0;
/** Goes up at every change but one to a report's own words, so what rests on the marks isn't worked out again as the teacher
    types. */
export function marksVersion(): number {
  const open = openClassId();
  const now = open && readTotals(open);
  if (now !== totals) ofTotals += 1;
  totals = now;
  return dataVersion() - reportChanges() + ofTotals;
}

/** The set last changed wins whole, so one not rated is saved as not rated. */
const NOT_RATED = { completes: null, ready: null, others: null, part: null, feedback: null, devices: null };

/** Saves only what is given, so a rating made here undoes no comment typed on another device. False when it may not. */
export function saveCommentChange(place: CommentPlace, change: CommentChange): boolean {
  const { classId, studentId, report } = place;
  if (!may(classId, 'edit')) return false;
  passOn('saveCommentChange', { classId, studentId, report }, change);
  const { words, approvedAt, habits, basis, deadline, piece, record } = change;
  layer().reports.save(classId, at(place), {
    ...(words !== undefined && { words }),
    ...(approvedAt !== undefined && { isApproved: approvedAt !== '', ...(approvedAt && { approvedAt }) }),
    ...(habits && { habits: { ...NOT_RATED, ...habits } }),
    ...(basis && { basis }),
    ...(deadline !== undefined && { deadline: deadline || null }),
    ...(piece && { piece }),
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- plain data, made by the engine
    ...(record && { record: record as NonNullable<Change['record']> }),
  });
  return true;
}

export function readAttendance(place: CommentPlace): Attendance {
  const { absences, lates } = attendanceOf(place);
  return {
    absences: absences.total,
    lates: lates.total,
    before: { absences: absences.before, lates: lates.before, absencesIn: absences.beforeIn, latesIn: lates.beforeIn },
  };
}

/** Both totals are one save. */
export function saveAttendance(place: CommentPlace, absences: number | null, lates: number | null): boolean {
  if (!may(place.classId, 'edit')) return false;
  layer().reports.save(place.classId, at(place), { absences, lates });
  return true;
}

/** They come with the class. */
export const loadAttendance = async (_classId: ClassId): Promise<void> => undefined;
