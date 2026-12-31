// The teacher's classes and their reporting terms.
import '../data-api/layer.ts';
import { coursePickerName, courseDisplayName, sortCoursesByBlock } from '../shared/data-courses-terms.ts';
import { kept, noteChoice } from './changes.ts';
import type { ClassId } from './ids.ts';
import type { NotRead } from '../data-api/notRead.ts';
import { couldNotOpen, isHere } from './open.ts';
import { layer } from './parts.ts';
import { isOffline } from './saving.ts';
import { readLine } from './sending.ts';

export { BEST } from '../data-api/classStates.ts';

/** How the class shows a grade. */
export type GradingStyle = 'proficiency' | 'letter' | 'both';

export interface SchoolClass {
  readonly id: ClassId;
  /** "Block A · Philosophy 12" */
  readonly name: string;
  readonly gradingStyle: GradingStyle;
  readonly archived: boolean;
}

export interface Term {
  readonly number: number;
  readonly name: string;
  /** Days as YYYY-MM-DD, '' when not set. */
  readonly starts: string;
  readonly ends: string;
}

/** What is known of a class. A page shows what it has in every one of these, and only `here` and
 * `offline` may say there is none.
 * coming: on its way, or its saved copy is being checked and the page is locked (3 seconds at most).
 * here: the server has said so, or there is no server to ask.
 * unchecked: the copy saved on this device, and a check is running that the server is slow to answer.
 * offline: that copy, with no internet to check it. As today, the page shows it as it is, none included: the offline bar
 *   and the sync dot say the rest.
 * failed: the last load failed, or its check ended with no answer. `hasSavedCopy` says if there is anything to show.
 *   `readClassAgain` asks again. */
export type ClassState = 'coming' | 'here' | 'unchecked' | 'offline' | 'failed';

/** One that is open here is read as it is here: a change to it shows at once. */
const listed = () => layer().classes.read();

export const readClass = kept((classId: ClassId): SchoolClass | null => {
  const row = listed().find(({ id }) => id === classId);
  if (!row) return null;
  return { id: classId, name: courseDisplayName(row), gradingStyle: row.gradingStyle, archived: row.isArchived };
});

/** Why the class could not be opened, which is not the same as empty. Null when it could. */
export const readClassProblem = (classId: ClassId): NotRead | null =>
  couldNotOpen(classId) && !isHere(classId) ? (isOffline() ? 'offline' : 'failed') : null;

/** An id never changes here. */
export const firstIdOf = (classId: ClassId): string => classId;

export const classIdNow = (classId: ClassId): ClassId => classId;

/** Whether it has been read, from this device or the server. */
export const isClassRead = (classId: ClassId): boolean => isHere(classId);

const toldOf = new Map<ClassId, ClassState>();

export const tellClassState = (classId: ClassId, state: ClassState): void => void toldOf.set(classId, state);

/** What is on this device can be marked while the server is asked, so a copy that nothing is wrong with is `here`. */
export function readClassState(classId: ClassId): ClassState {
  const told = toldOf.get(classId);
  if (told) return told;
  if (!isHere(classId)) return couldNotOpen(classId) ? 'failed' : 'coming';
  if (readLine() === 'fine') return 'here';
  return isOffline() ? 'offline' : 'failed';
}

/** The same for what comes with the teacher's account, such as their starters. */
export const readTeacherState = (open: ClassId): { readonly state: ClassState; readonly hasCopy: boolean } => ({
  state: readClassState(open),
  hasCopy: isHere(open),
});

/** What the class picker lists, in block order: the classes in use, and `open` even when it is archived. */
export const readPicker = kept((open: ClassId) =>
  sortCoursesByBlock(listed().filter(({ id, isArchived }) => !isArchived || id === open)).map(row => ({
    id: row.id,
    name: coursePickerName(row),
  })),
);

/** The teacher's other classes in use, for giving them what this one has. 'none' for all of them. */
export const readOtherClasses = kept((classId: ClassId | 'none') =>
  listed()
    .filter(({ id, isArchived }) => id !== classId && !isArchived)
    .map(({ id }) => ({ id, name: readClass(id)?.name ?? '' })),
);

export const readTerms = kept((classId: ClassId): readonly Term[] =>
  [...(layer().things.read(classId, 'class', classId)?.terms ?? [])].sort((one, other) => one.number - other.number),
);

const termShown = new Map<ClassId, number>();

/** The term every grade is worked out for, or null for the whole year. Kept while the app is open, not saved. */
export const readTermShown = (classId: ClassId): number | null => termShown.get(classId) ?? null;

export function showTerm(classId: ClassId, term: number | null): void {
  const isTerm = term !== null && readTerms(classId).some(({ number }) => number === term);
  if (isTerm) termShown.set(classId, term);
  else termShown.delete(classId);
  noteChoice();
}

/** For a page that is always the year so far: a term chosen in Reports does not carry over to it. */
export function showYear(classId: ClassId, door = { readTermShown, showTerm }): void {
  if (door.readTermShown(classId) !== null) door.showTerm(classId, null);
}
