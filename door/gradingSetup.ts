// The Grading tab's own settings: the class's grading style, and how a competency's proficiency comes from its scores.
import type { Fields } from '../layer/fields.ts';
import { exampleOf } from '../layer/grades/evidence.ts';
import { figure, NONE } from '../layer/grades/words.ts';
import { may } from './access.ts';
import { classEdits, saveEdits } from './asIf.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { GradingStyle } from './classes.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { readStudents } from './students.ts';

export { styleFor } from '../data-api/gradeStyle.ts';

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

/** How many students' overall would change, and one of them. */
export interface GradeCount {
  readonly changed: number;
  readonly total: number;
  readonly example: { readonly name: string; readonly before: string; readonly after: string } | null;
  /** Letter classes: it changes the competencies' proficiency, not the %. */
  readonly isLetter: boolean;
}

/** One choice of the tab, as it would be. */
export type SetupChange =
  | { readonly method: Method }
  | { readonly newer: number }
  | { readonly recent: number | null }
  | { readonly areCoursesEqual: boolean };

/** 65%, where the class has chosen none. */
const DECAY = 0.65;

const BLANK: GradingSetup = {
  canChange: false,
  style: 'proficiency',
  levels: 'desc',
  method: 'average',
  newer: DECAY * 100,
  recent: null,
  courses: [],
  areCoursesEqual: false,
};

export const readGradingSetup = kept((classId: ClassId): GradingSetup => {
  const { things } = layer();
  const own = things.read(classId, 'class', classId);
  if (!own) return BLANK;
  const taught = new Set(things.list(classId, 'competency').map(({ course }) => course));
  const courses = things.list(classId, 'course').filter(({ id }) => taught.has(id));
  return {
    canChange: may(classId, 'manage'),
    style: own.gradingStyle,
    levels: own.levelOrder,
    method: own.method,
    newer: Math.round((own.decay || DECAY) * 100),
    recent: own.recentLimit,
    courses: courses.length < 2 ? [] : courses.map(({ name }) => name),
    areCoursesEqual: own.coursesEqual,
  };
});

/** What a method makes of these scores, the oldest first: "2.4". */
export function methodExample(scores: readonly number[], method: Method, newer: number, recent: number | null): string {
  const level = exampleOf(scores, { method, decay: newer / 100, recentLimit: recent });
  return level > 0 ? figure(level) : NONE;
}

function fieldsOfChange(change: SetupChange) {
  if ('areCoursesEqual' in change) return { coursesEqual: change.areCoursesEqual };
  if ('recent' in change) return { recentLimit: change.recent };
  return 'method' in change ? { method: change.method } : { decay: change.newer / 100 };
}

/** What it would do to the class. Nothing is saved. */
export function countSetup(classId: ClassId, change: SetupChange): GradeCount {
  const students = readStudents(classId, 'lastName');
  const [grades, isLetter] = [classGrades(classId), readGradingSetup(classId).style === 'letter'];
  const as = grades?.as({}, fieldsOfChange(change));
  const shown = (level: number): string => (level > 0 ? figure(level) : '');
  const changed = students.flatMap(({ id, name }) => {
    const [before, after] = [shown(grades?.overall(id) ?? 0), shown(as?.overall(id) ?? 0)];
    return before === after ? [] : [{ name, before, after }];
  });
  const example = changed.find(({ before, after }) => before && after) ?? null;
  return { changed: changed.length, total: students.length, example, isLetter };
}

const save = (classId: ClassId, puts: Partial<Fields<'class'>>): boolean =>
  saveEdits(classId, classEdits(classId, puts));

export const saveSetup = (classId: ClassId, change: SetupChange): boolean => save(classId, fieldsOfChange(change));

/** Every page shows the grade that way at once. No score changes. */
export function saveGradingStyle(classId: ClassId, style: GradingStyle): void {
  save(classId, { gradingStyle: style });
}

export const saveLevelOrder = (classId: ClassId, levels: LevelOrder): boolean => save(classId, { levelOrder: levels });
