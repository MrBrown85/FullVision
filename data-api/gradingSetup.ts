// The Grading tab's own settings: the class's grading style, and how a competency's proficiency comes from its scores.
// shared/calc.ts works out every example and every count of who would change.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { GradingStyle } from './classes.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import {
  calcMethodExample,
  courseSubjectIds,
  formatLevelAs,
  getCoursesCountEqually,
  getRecentScoreLimit,
  previewCalcMethodChange,
  previewCoursesEqualChange,
} from '../shared/calc.ts';
import { levelOrderFor } from '../shared/constants.ts';
import { getCourseConfig, saveCourseConfig } from '../shared/data-config-settings.ts';
import { updateCourse } from '../shared/data-courses-terms.ts';
import { getSubjects } from '../shared/data-learning-map.ts';
import { COURSES } from '../shared/data.ts';

const METHODS = ['mostRecent', 'highest', 'decayingAvg', 'average', 'median', 'mode'] as const;
export type Method = 'mostRecent' | 'highest' | 'decayingAvg' | 'average' | 'median' | 'mode';
/** first: Emerging First. last: Extending First. */
export type LevelOrder = 'asc' | 'desc';

export interface GradingSetup {
  readonly canChange: boolean;
  readonly style: GradingStyle;
  readonly levels: LevelOrder;
  readonly method: Method;
  /** How much a newer score counts in a Decaying Average, as a percent. */
  readonly newer: number;
  /** Only a competency's last so many scores count. Null for all of them. */
  readonly recent: number | null;
  /** The courses of a combined class that have competencies. Empty for a class of one. */
  readonly courses: readonly string[];
  readonly areCoursesEqual: boolean;
}

const rowOf = (classId: ClassId) => fieldsOf(fieldsOf(COURSES)[classId]);

/** What a class with no style saved shows: letters from grade 10. */
export function styleFor(grade: string): GradingStyle {
  const level = Number.parseInt(grade, 10);
  return level >= 10 && level <= 12 ? 'letter' : 'proficiency';
}

export const readGradingSetup = kept((classId: ClassId): GradingSetup => {
  const [row, settings] = [rowOf(classId), fieldsOf(getCourseConfig(classId))];
  const named = settings['calcMethod'] ?? row['calcMethod'] ?? 'average';
  const share = numberOf(settings['decayWeight']) ?? (numberOf(row['decayWeight']) || 0.65);
  const ids = listOf(courseSubjectIds(classId));
  const subjects = listOf(getSubjects(classId)).map(fieldsOf);
  return {
    canChange: may(classId, 'manage'),
    style: oneOf(row['gradingSystem'], ['proficiency', 'letter', 'both']) ?? styleFor(textOf(row['gradeLevel'])),
    levels: levelOrderFor(classId)[0] === 1 ? 'asc' : 'desc',
    // calc.ts counts a method it doesn't know as Most Recent.
    method: oneOf(named, METHODS) ?? 'mostRecent',
    newer: Math.round(share * 100),
    recent: numberOf(getRecentScoreLimit(classId)),
    courses: ids.length < 2 ? [] : subjects.filter(({ id }) => ids.includes(id)).map(({ name }) => textOf(name)),
    areCoursesEqual: Boolean(getCoursesCountEqually(classId)),
  };
});

/** What a method makes of these scores, the oldest first: "2.4". */
export const methodExample = (
  scores: readonly number[],
  method: Method,
  newer: number,
  recent: number | null,
): string => textOf(formatLevelAs(null, calcMethodExample([...scores], method, newer / 100, recent), 'proficiency'));

/** How many students' overall would change, and one of them. */
export interface GradeCount {
  readonly changed: number;
  readonly total: number;
  readonly example: { readonly name: string; readonly before: string; readonly after: string } | null;
  /** Letter classes: it changes the competencies' proficiency, not the %. */
  readonly isLetter: boolean;
}

function countOf(classId: ClassId, answer: unknown): GradeCount {
  const { changed, total, example } = fieldsOf(answer);
  const { name, before, after } = fieldsOf(example);
  return {
    changed: numberOf(changed) ?? 0,
    total: numberOf(total) ?? 0,
    example: example ? { name: textOf(name), before: textOf(before), after: textOf(after) } : null,
    isLetter: readGradingSetup(classId).style === 'letter',
  };
}

/** One choice of the tab, as it would be. */
export type SetupChange =
  | { readonly method: Method }
  | { readonly newer: number }
  | { readonly recent: number | null }
  | { readonly areCoursesEqual: boolean };

/** What it would do to the class. Nothing is saved. */
export function countSetup(classId: ClassId, change: SetupChange): GradeCount {
  const { method } = readGradingSetup(classId);
  if ('areCoursesEqual' in change) return countOf(classId, previewCoursesEqualChange(classId, change.areCoursesEqual));
  if ('method' in change) return countOf(classId, previewCalcMethodChange(classId, change.method));
  if ('newer' in change) return countOf(classId, previewCalcMethodChange(classId, method, change.newer / 100));
  return countOf(classId, previewCalcMethodChange(classId, method, undefined, change.recent));
}

/** Saves these settings of a class and leaves the rest. */
export function saveSettings(classId: ClassId, settings: Readonly<Record<string, unknown>>): boolean {
  if (!may(classId, 'manage')) return false;
  saveCourseConfig(classId, { ...fieldsOf(getCourseConfig(classId)), ...settings });
  return true;
}

export function saveSetup(classId: ClassId, change: SetupChange): boolean {
  if ('areCoursesEqual' in change) return saveSettings(classId, { coursesCountEqually: change.areCoursesEqual });
  if ('recent' in change) return saveSettings(classId, { recentScoreLimit: change.recent });
  // The class's own row has these two as well.
  const row = 'method' in change ? { calcMethod: change.method } : { decayWeight: change.newer / 100 };
  if (!saveSettings(classId, row)) return false;
  updateCourse(classId, row);
  return true;
}

/** Every page shows the grade that way at once. No score changes. */
export function saveGradingStyle(classId: ClassId, style: GradingStyle): void {
  if (may(classId, 'manage')) updateCourse(classId, { gradingSystem: style });
}

export const saveLevelOrder = (classId: ClassId, levels: LevelOrder): boolean =>
  saveSettings(classId, { levelOrder: levels });
