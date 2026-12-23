// The teacher's classes and their reporting terms.
import { kept, noteChoice, onChange } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import {
  _classBundleEnabled,
  _classFresh,
  _classStateText,
  _isUuid,
  _refreshState,
  _useSupabase,
  courseLoadFailed,
  COURSES,
  courseDisplayName,
  courseGradeMode,
  getActiveTerm,
  getPickerCourses,
  getReportingTerms,
  isClassLoaded,
  isCourseArchived,
  isSupabaseDegraded,
  setActiveTerm,
} from './layer.ts';
import { isLocked } from './open.ts';
import { isOffline } from './saving.ts';

/** How the class shows a grade. */
type GradingStyle = 'proficiency' | 'letter' | 'both';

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

/** Why the class could not be opened, which is not the same as empty. '' when it could. */
export const readClassProblem = (classId: ClassId): string => _classStateText(classId);

/** What is known of a class. A page shows what it has in every one of these, and only `here` may say there is none.
 * coming: on its way, or its saved copy is being checked and the page is locked (3 seconds at most).
 * here: the server has said so, or there is no server to ask.
 * unchecked: the copy saved on this device, and the server is slow to answer.
 * offline: that copy, with no internet to check it.
 * failed: the last load failed. There may be a saved copy. `trySavingAgain` asks again. */
export type ClassState = 'coming' | 'here' | 'unchecked' | 'offline' | 'failed';

/** The id it had first. A class just made takes the server's a moment later, and is still the same class. */
export const firstIdOf = (classId: ClassId): string =>
  textOf(fieldsOf(fieldsOf(COURSES)[classId])['__pendingLocalId']) || classId;

/** Whether a load of it has ended, however it went. What was read of a class just made still stands once it is named. */
export const isClassRead = (classId: ClassId): boolean => isClassLoaded(classId) || isClassLoaded(firstIdOf(classId));

/** As `ensureClassFresh` has it (shared/data-class-bundle.ts), without asking the server. */
function isChecked(classId: ClassId): boolean {
  if (isSupabaseDegraded()) return _classFresh[classId] === true;
  if (!_useSupabase || !_classBundleEnabled()) return true;
  // One made here has nothing on the server to check, until it is opened again.
  return _classFresh[classId] ?? (!_isUuid(classId) || firstIdOf(classId) !== classId);
}

function stateOf(classId: ClassId): ClassState {
  if (_classStateText(classId) || courseLoadFailed(classId)) return 'failed';
  if (isLocked() || !isClassRead(classId)) return 'coming';
  if (isChecked(classId)) return 'here';
  return isOffline() ? 'offline' : 'unchecked';
}

const answered = new Map<ClassId, ClassState>();
const awaited = new WeakSet<Promise<void>>();

// Losing the internet, or a retry that works, is told as `saving`. For a page it is a change to the data.
onChange(({ data }) => {
  if (data || [...answered].every(([classId, was]) => stateOf(classId) === was)) return;
  answered.clear();
  noteChoice();
});

export function readClassState(classId: ClassId): ClassState {
  const state = stateOf(classId);
  answered.set(classId, state);
  const check = _refreshState[classId]?.running;
  if (state !== 'here' && check && !awaited.has(check)) {
    awaited.add(check);
    check.then(noteChoice, noteChoice); // nothing else says that the copy was current
  }
  return state;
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
