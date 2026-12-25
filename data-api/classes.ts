// The teacher's classes and their reporting terms.
import { kept, noteChoice, onChange } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';
import { courseGradeMode, getActiveTerm, setActiveTerm } from '../shared/calc.ts';
import { _classStateText, _classUnavailable } from '../shared/class-state.ts';
import { _classBundleEnabled, _classFresh } from '../shared/data-class-bundle.ts';
import { courseLoadFailed, isClassLoaded } from '../shared/data-class-loading.ts';
import { isCourseArchived } from '../shared/data-course-list.ts';
import { courseDisplayName, getPickerCourses, getReportingTerms } from '../shared/data-courses-terms.ts';
import { _refreshState } from '../shared/data-server-changes.ts';
import { _useSupabase } from '../shared/data-state.ts';
import { isSupabaseDegraded } from '../shared/data-sync-status.ts';
import { _isUuid } from '../shared/data-utilities.ts';
import { COURSES } from '../shared/data.ts';
import type { NotRead } from './notRead.ts';
import { couldNotOpen, isLocked } from './open.ts';
import { hasSavedCopy } from './readAgain.ts';
import { isOffline } from './saving.ts';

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

export const readClass = kept((classId: ClassId): SchoolClass | null => {
  const row = fieldsOf(COURSES)[classId];
  if (!row) return null;
  return {
    id: classId,
    name: textOf(courseDisplayName(fieldsOf(row))),
    gradingStyle: courseGradeMode(classId),
    archived: isCourseArchived(classId),
  };
});

/** Why the class could not be opened, which is not the same as empty. Null when it could. */
export const readClassProblem = (classId: ClassId): NotRead | null => _classUnavailable[classId] ?? null;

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

/** The id it had first. A class just made takes the server's a moment later, and is still the same class. */
export const firstIdOf = (classId: ClassId): string =>
  textOf(fieldsOf(fieldsOf(COURSES)[classId])['__pendingLocalId']) || classId;

/** The id a class goes by now, for a screen or a link that took it before the server named it. */
export const classIdNow = (classId: ClassId): ClassId => {
  const classes = fieldsOf(COURSES);
  const named = Object.keys(classes).find(id => textOf(fieldsOf(classes[id])['__pendingLocalId']) === classId);
  return classes[classId] || !named ? classId : toClassId(named);
};

/** Whether a load of it has ended, however it went. What was read of a class just made still stands once it is named. */
export const isClassRead = (classId: ClassId): boolean => isClassLoaded(classId) || isClassLoaded(firstIdOf(classId));

/** As `ensureClassFresh` has it (shared/data-class-bundle.ts), without asking the server. */
function isChecked(classId: ClassId): boolean {
  if (isSupabaseDegraded()) return _classFresh[classId] === true;
  if (!_useSupabase || !_classBundleEnabled()) return true;
  // One made here has nothing on the server to check, until it is opened again.
  return _classFresh[classId] ?? isMadeHere(classId);
}

const isMadeHere = (classId: ClassId): boolean => !_isUuid(classId) || firstIdOf(classId) !== classId;

/** Pages drawn over a copy of the class (previewMemory.ts) load nothing, so only the app they are part of knows this. */
const toldOf = new Map<ClassId, ClassState>();
export const tellClassState = (classId: ClassId, state: ClassState): void => void toldOf.set(classId, state);

function stateOf(classId: ClassId): ClassState {
  const told = toldOf.get(classId);
  if (told) return told;
  // The server can't load a class it hasn't named yet, which says nothing of the class.
  const isUnnamed = fieldsOf(fieldsOf(COURSES)[classId])['__pendingLocalId'] === classId;
  const isLost =
    !isUnnamed &&
    (_classStateText(classId) !== '' || courseLoadFailed(classId) || (couldNotOpen(classId) && !isClassRead(classId)));
  if (!isLost && (isLocked() || !isClassRead(classId))) return 'coming';
  if (!isLost && isChecked(classId)) return 'here';
  if (isOffline() && hasSavedCopy(classId)) return 'offline';
  return !isLost && _refreshState[classId]?.running ? 'unchecked' : 'failed';
}

const answered = new Map<ClassId, ClassState>();
const awaited = new WeakSet<Promise<void>>();

// Losing the internet, or a retry that works, is told as `saving`. For a page it is a change to the data.
onChange(({ data }) => {
  if (data || [...answered].every(([classId, was]) => stateOf(classId) === was)) return;
  answered.clear();
  noteChoice();
});

// Being back online starts a check without saying so. Its own listener has run by then, whichever was added first.
window.addEventListener('online', () =>
  setTimeout(() => {
    if ([...answered.values()].some(was => was !== 'here')) noteChoice();
  }),
);

/** Unlike the other reads, it notes who asked and listens to the running check: an answer that nothing changed is told by
 * nothing else, and the page would wait for good. */
export function readClassState(classId: ClassId): ClassState {
  const state = stateOf(classId);
  answered.set(classId, state);
  const check = _refreshState[classId]?.running;
  if (state !== 'here' && check && !awaited.has(check)) {
    awaited.add(check);
    check.then(noteChoice, noteChoice);
  }
  return state;
}

export const BEST: readonly ClassState[] = ['here', 'unchecked', 'offline', 'failed', 'coming'];

/** The same for what the server sends with any class, such as the teacher's starters, and whether a copy of that is on
 * this device. A class made here that the server hasn't sent yet brought none of it, so the others answer for it. */
export function readTeacherState(open: ClassId): { readonly state: ClassState; readonly hasCopy: boolean } {
  const hasServer = _useSupabase || isSupabaseDegraded() === true;
  const isSent = (id: ClassId) => !hasServer || _classFresh[id] === true || !isMadeHere(id);
  const sent = Object.keys(COURSES).map(toClassId).filter(isSent);
  const states = isSent(open) ? [] : sent.map(readClassState);
  return { state: BEST.find(each => states.includes(each)) ?? readClassState(open), hasCopy: sent.some(hasSavedCopy) };
}

interface ClassChoice {
  readonly id: ClassId;
  readonly name: string;
}

/** What the class picker lists, in block order: the classes in use, and `open` even when it is archived. */
export const readPicker = kept((open: ClassId): readonly ClassChoice[] =>
  listOf(getPickerCourses(open)).map(row => {
    const { id, name } = fieldsOf(row);
    return { id: toClassId(id), name: textOf(name) };
  }),
);

/** The teacher's other classes in use, in the class list's order, for giving them what this one has. 'none' for all of them. */
export const readOtherClasses = kept((classId: ClassId | 'none'): readonly ClassChoice[] =>
  Object.keys(COURSES)
    .map(toClassId)
    .filter(id => id !== classId && !isCourseArchived(id))
    .map(id => ({ id, name: readClass(id)?.name ?? '' })),
);

export const readTerms = kept((classId: ClassId): readonly Term[] =>
  listOf(getReportingTerms(classId)).map(row => {
    const term = fieldsOf(row);
    return {
      number: numberOf(term['ordinal']) ?? 0,
      name: textOf(term['label']),
      starts: textOf(term['starts_on']),
      ends: textOf(term['ends_on']),
    };
  }),
);

/** The term every grade is worked out for, or null for the whole year. Kept while the app is open, not saved. */
export const readTermShown = (classId: ClassId): number | null => numberOf(fieldsOf(getActiveTerm(classId))['ordinal']);

export function showTerm(classId: ClassId, term: number | null): void {
  setActiveTerm(classId, term);
  noteChoice();
}

/** For a page that is always the year so far: a term chosen in Reports does not carry over to it. */
export function showYear(classId: ClassId, door = { readTermShown, showTerm }): void {
  if (door.readTermShown(classId) !== null) door.showTerm(classId, null);
}
