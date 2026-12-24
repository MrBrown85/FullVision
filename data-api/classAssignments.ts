// A class's assessments as the Assignments page lists them: Drafts too, in the teacher's own order, with what each card
// counts. The Gradebook's are in assessments.ts, which leaves Drafts out.
import type { Scoring, Together } from './assessments.ts';
import { scoringOf } from './assessments.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, CategoryId, ClassId, ModuleId, StudentId } from './ids.ts';
import { toAssessmentId, toCategoryId, toModuleId } from './ids.ts';
import './layer.ts';
import { getAssessmentWeight, pieceTotal } from '../shared/calc.ts';
import {
  categoryTintByIndex,
  CORE_COMPETENCIES,
  formatFactor,
  formatPoints,
  isDibelsScored,
  isScoreEntered,
  NEEDS_CATEGORY_LABEL,
  NEEDS_CATEGORY_TIP,
  scoreTagIds,
  tintText,
} from '../shared/constants.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { assessmentNeedsCategory, getCategories } from '../shared/data-categories.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { getTagById } from '../shared/data-learning-map.ts';
import { _safeParseLS } from '../shared/data-local-copies.ts';
import { getRubricById } from '../shared/data-rubrics.ts';
import { getAssignmentStatus, isScoreLocked } from '../shared/data-scoring.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { getModuleById } from '../shared/data-student-records.ts';
import { refreshStudentWork } from '../shared/data-student-work.ts';
import { getDashboardPrefs, saveDashboardPrefs } from '../shared/data-term-ratings.ts';
import { formatDate, formatShortDate } from '../shared/data-utilities.ts';
import { GradeState } from '../shared/grade-state.ts';
import { GraderWork } from '../shared/grader.ts';
import { isLocked } from './open.ts';
import { everyone } from './students.ts';
import { holdsGrades, lookForQuizzes } from './waiting.ts';

type Fields = Readonly<Record<string, unknown>>;

/** The pill of its category. `weight` is its share of the grade, null when it has none or the one it had is gone. */
interface CategoryPill {
  readonly name: string;
  readonly fill: string;
  readonly words: string;
  readonly weight: number | null;
  readonly isGone: boolean;
}

interface CoreCompetency {
  readonly code: string;
  readonly name: string;
  readonly colour: string;
  readonly words: string;
}

/** How many students, of the whole class. */
interface CardCounts {
  /** Labelled Missing, whatever the due date. */
  readonly missing: number;
  /** Work in and not graded. A pair or group graded together counts once. */
  readonly toGrade: number;
  /** Graded, and not returned. Only in a class that holds grades, as `returned` is. */
  readonly toReturn: number;
  readonly returned: number;
}

export interface Assignment {
  readonly id: AssessmentId;
  readonly title: string;
  readonly description: string;
  /** Only the teacher sees it until it is assigned. */
  readonly isDraft: boolean;
  readonly moduleId: ModuleId | null;
  /** The day it was assigned, as YYYY-MM-DD. '' when not set. */
  readonly assigned: string;
  /** The day it is due, the same way. */
  readonly due: string;
  /** Null when the class has categories and this needs one. */
  readonly category: CategoryPill | null;
  readonly scoring: Scoring;
  /** What points work is out of: "20". */
  readonly points: string;
  /** Its rubric's name. Null with none. */
  readonly rubric: string | null;
  /** "2×" and "2", when it counts more or less than once. '' when it counts once, and on a reading benchmark. */
  readonly factor: string;
  readonly factorTimes: string;
  readonly coreCompetencies: readonly CoreCompetency[];
  /** As it is set, before any pairs or groups are made too. */
  readonly together: Together | null;
  readonly counts: CardCounts;
  /** Null where it has none, though it may need one. */
  readonly categoryId: CategoryId | null;
  /** What Search looks in: the title, the description, the competencies and the module, in small letters. */
  readonly seek: string;
  /** Someone it was given to has something on it not scored: on a rubric, even one row. */
  readonly isUngraded: boolean;
}

/** What a card says of work that needs a category, and why. */
export const NEEDS_CATEGORY = { name: NEEDS_CATEGORY_LABEL, tip: NEEDS_CATEGORY_TIP } as const;

function categoryOf(classId: ClassId, piece: Fields): CategoryPill | null {
  if (assessmentNeedsCategory(classId, piece)) return null;
  const id = piece['categoryId'] || piece['category_id'];
  const all = listOf(getCategories(classId)).map(fieldsOf);
  const at = id ? all.findIndex(category => category['id'] === id) : -1;
  const name = id ? textOf(all[at]?.['name']) || 'Unknown Category' : 'No Category';
  const { bg, fg } = categoryTintByIndex(at, name);
  return {
    name,
    fill: bg,
    words: fg,
    weight: at < 0 ? null : (numberOf(all[at]?.['weight']) ?? 0),
    isGone: at < 0 && !!id,
  };
}

function countsOf(classId: ClassId, piece: Fields, studentIds: StudentId[], holds: boolean): CardCounts {
  const id = textOf(piece['id']);
  // A reading benchmark is never returned: GradeState.stateOf gives it no state, so both counts are 0 on it.
  const returned = studentIds.filter(sid => GradeState.stateOf(classId, sid, id) === GradeState.RETURNED);
  return {
    missing: studentIds.filter(sid => getAssignmentStatus(classId, sid, id) === 'NS').length,
    toGrade: GraderWork.workOn(classId, piece) ? GraderWork.workCounts(classId, id, studentIds).tograde : 0,
    toReturn: holds ? GraderWork.draftsIn(classId, id, studentIds).length : 0,
    returned: holds ? returned.length : 0,
  };
}

function seekOf(classId: ClassId, piece: Fields): string {
  const competencies = listOf(piece['tagIds']).flatMap(id => {
    const { label, code } = fieldsOf(getTagById(classId, textOf(id)));
    return [textOf(label), textOf(code)];
  });
  const module = piece['moduleId'] ? fieldsOf(getModuleById(classId, textOf(piece['moduleId']))) : {};
  const words = [piece['title'], piece['description'], module['name']].map(textOf);
  return [...words, ...competencies].join('\n').toLowerCase();
}

function isUngraded(classId: ClassId, piece: Fields, studentIds: readonly StudentId[]): boolean {
  const rows = listOf(scoreTagIds(piece, classId)).map(textOf);
  const scores = fieldsOf(getScores(classId));
  const [id, leftOut] = [textOf(piece['id']), listOf(piece['excludedStudents'])];
  return studentIds.some(studentId => {
    if (leftOut.includes(studentId) || isScoreLocked(classId, studentId, id)) return false;
    const own = listOf(scores[studentId])
      .map(fieldsOf)
      .filter(entry => entry['assessmentId'] === id && isScoreEntered(piece, entry));
    return !rows.every(row => own.some(entry => entry['tagId'] === row));
  });
}

function toAssignment(classId: ClassId, piece: Fields, studentIds: StudentId[], holds: boolean): Assignment {
  const factor = isDibelsScored(piece) ? 1 : getAssessmentWeight(piece);
  const rubric: unknown = piece['rubricId'] ? getRubricById(classId, textOf(piece['rubricId'])) : null;
  return {
    id: toAssessmentId(piece['id']),
    title: textOf(piece['title']),
    description: textOf(piece['description']),
    isDraft: Boolean(piece['isDraft']),
    moduleId: piece['moduleId'] ? toModuleId(piece['moduleId']) : null,
    assigned: textOf(piece['dateAssigned'] || piece['date']).slice(0, 10),
    due: textOf(piece['dueDate']).slice(0, 10),
    category: categoryOf(classId, piece),
    scoring: scoringOf(piece),
    points: formatPoints(pieceTotal(piece) || 100),
    rubric: rubric ? textOf(fieldsOf(rubric)['name']) : null,
    factor: factor === 1 ? '' : formatFactor(factor),
    factorTimes: formatPoints(factor),
    coreCompetencies: listOf(piece['coreCompetencyIds']).flatMap(code => {
      const found = CORE_COMPETENCIES.find(each => each.id === code);
      return found ? [{ code: found.id, name: found.label, colour: found.color, words: tintText(found.color) }] : [];
    }),
    together: oneOf(piece['collaboration'], ['pair', 'group']),
    counts: countsOf(classId, piece, studentIds, holds),
    categoryId:
      piece['categoryId'] || piece['category_id'] ? toCategoryId(piece['categoryId'] || piece['category_id']) : null,
    seek: seekOf(classId, piece),
    isUngraded: isUngraded(classId, piece, studentIds),
  };
}

/** A teacher's drag gives each a place from 1. One never placed has 0, and sits on top, the newest first. */
function inTheirOrder(pieces: readonly Fields[]): readonly Fields[] {
  const placeOf = (piece: Fields) => numberOf(piece['display_order']) ?? 0;
  return [...pieces].sort((a, b) => placeOf(a) - placeOf(b) || textOf(b['date']).localeCompare(textOf(a['date'])));
}

export const readAssignments = kept((classId: ClassId): readonly Assignment[] => {
  const studentIds = everyone(classId).map(({ id }) => id);
  const holds = holdsGrades(classId);
  const pieces = listOf(getAssessments(classId)).map(fieldsOf);
  return inTheirOrder(pieces).map(piece => toAssignment(classId, piece, studentIds, holds));
});

/** Asks the server what students have sent since the class was read, which a hand-in doesn't bring by itself, and counts it
 * as it comes. A refused read leaves the counts as they were. It may be asked often: the data layer reads the work at most
 * every 30 seconds, and a quiz every two minutes. Nothing is asked while the page is locked.
 * The Dashboard's `lookForWork` (data-api/work.ts) replaces it once both are on main. */
export async function askForSentWork(classId: ClassId): Promise<void> {
  if (isLocked()) return;
  const work = refreshStudentWork(classId);
  lookForQuizzes(classId);
  await work;
}

/** The module folders the teacher left closed in this class, kept with their settings. '__none__' is Ungrouped's. Until
 * the first is kept there, they are the ones an older FullVision kept on this device, as in today's page. */
export const readClosedModules = kept((classId: ClassId): readonly string[] => {
  const saved = fieldsOf(fieldsOf(getDashboardPrefs())['closedModules'])[classId];
  if (Array.isArray(saved)) return saved.map(textOf);
  const older = fieldsOf(_safeParseLS(`gb-assign-modules-closed-${classId}`, {}));
  return Object.keys(older).filter(key => older[key]);
});

/** Keeps a folder closed, or lets it open again, with the teacher's settings. Today's page keeps the same list. */
export function keepFolderClosed(classId: ClassId, key: string, isClosed: boolean): void {
  const others = readClosedModules(classId).filter(each => each !== key);
  const all = fieldsOf(fieldsOf(getDashboardPrefs())['closedModules']);
  const closedModules = { ...all, [classId]: isClosed ? [...others, key] : others };
  saveDashboardPrefs({ closedModules }, { closedModules: { [classId]: true } });
  noteChoice(); // on a full disk the data layer keeps the choice, and says nothing
}

/** Whether the class's students have their page, so work dated ahead is not yet seen. */
export const readStudentsHavePage = (classId: ClassId): boolean => Boolean(getReturnSettings(classId).student_page);

/** "Nov 20", with the year in another school year than `today`'s. Both as YYYY-MM-DD. */
export const shortDay = (day: string, today: string): string => textOf(formatShortDate(day, today));

/** "Nov 20, 2026", for a day as YYYY-MM-DD. */
export const longDay = (day: string): string => textOf(formatDate(day));
