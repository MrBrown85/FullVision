// The teacher's classes and their reporting terms.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import {
  _classStateText,
  COURSES,
  courseDisplayName,
  courseGradeMode,
  courseLoadFailed,
  getActiveTerm,
  getPickerCourses,
  getReportingTerms,
  isCourseArchived,
  setActiveTerm,
} from './layer.ts';
import { isLocked } from './open.ts';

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

/** here: all that is known of. coming: a class is opening. failed: it could not be loaded. */
export type ClassState = 'here' | 'coming' | 'failed';

/** Whether what the class holds is here. Until it is, having none says nothing. `trySavingAgain` asks for it again. */
export function readClassState(classId: ClassId): ClassState {
  if (_classStateText(classId) || courseLoadFailed(classId)) return 'failed';
  return isLocked() ? 'coming' : 'here';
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
