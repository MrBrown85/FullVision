// A class's assessments as the Assignments page lists them: Drafts too, in the teacher's own order, with what each card
// counts. The Gradebook's are in assessments.ts, which leaves Drafts out.
import type { Assignment } from '../data-api/classAssignments.ts';
import { keysOf } from '../layer/grades/graded-class.ts';
import { isMissing, isWithheld } from '../layer/limits.ts';
import {
  categoryTintByIndex,
  CORE_COMPETENCIES,
  formatFactor,
  formatPoints,
  NEEDS_CATEGORY_LABEL,
  NEEDS_CATEGORY_TIP,
  tintText,
} from '../shared/constants.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { scoringIn } from './assessments.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { ClassId, StudentId } from './ids.ts';
import { gradedPiece } from './movesGrade.ts';
import { isLocked } from './open.ts';
import { layer } from './parts.ts';
import { sendNow } from './sending.ts';
import { markOn } from './separate.ts';
import { standOf } from './standing.ts';
import { everyone } from './students.ts';
import { draftsAmong, holdsGrades, takesWork, thoseAt, unitsOf } from './waiting.ts';

export type { Assignment } from '../data-api/classAssignments.ts';

type Work = ReturnType<ReturnType<typeof layer>['work']['list']>[number];

/** What a card says of work that needs a category, and why. */
export const NEEDS_CATEGORY = { name: NEEDS_CATEGORY_LABEL, tip: NEEDS_CATEGORY_TIP } as const;

/** One since deleted is not on the work any more, so none is ever gone. */
function categoryOf(classId: ClassId, { category, scoring }: Work): Assignment['category'] {
  const all = layer().things.list(classId, 'category');
  const at = all.findIndex(({ id }) => id === category);
  const own = all[at];
  if (!own && all.length && scoring !== 'reading') return null;
  const name = own ? own.name || 'Unknown Category' : 'No Category';
  const { bg, fg } = categoryTintByIndex(at, name);
  return { name, fill: bg, words: fg, weight: own?.weight ?? null, isGone: false };
}

function countsOf(classId: ClassId, { id }: Work, students: readonly StudentId[]): Assignment['counts'] {
  const cellOf = (studentId: StudentId) => ({ classId, studentId, assessmentId: id });
  const holds = holdsGrades(classId);
  return {
    missing: students.filter(student => isMissing(markOn(cellOf(student)))).length,
    toGrade: takesWork(classId, id) ? unitsOf(classId, id, thoseAt(classId, id, students, 'toGrade')) : 0,
    toReturn: holds ? draftsAmong(classId, id, students).length : 0,
    returned: holds ? students.filter(student => standOf(cellOf(student)) === 'returned').length : 0,
  };
}

function seekOf(classId: ClassId, { title, description, unit, competencies }: Work): string {
  const { things } = layer();
  const about = competencies.flatMap(id => {
    const { name, code } = things.read(classId, 'competency', id) ?? {};
    return [name ?? '', code ?? ''];
  });
  const module = unit ? (things.read(classId, 'unit', unit)?.name ?? '') : '';
  return [title, description, module, ...about].join('\n').toLowerCase();
}

function isUngraded(classId: ClassId, { id, leftOut }: Work, students: readonly StudentId[]): boolean {
  const [grades, at] = [classGrades(classId), gradedPiece(classId, id)];
  if (!grades || !at) return false;
  return students.some(student => {
    if (leftOut.includes(student) || isWithheld(markOn({ classId, studentId: student, assessmentId: id })))
      return false;
    const { score, levels } = grades.mark(student, at.piece);
    return score === null && !keysOf(at.piece).every(key => levels.has(key));
  });
}

function toAssignment(classId: ClassId, work: Work, students: readonly StudentId[]): Assignment {
  const factor = work.scoring === 'reading' ? 1 : work.factor;
  const { id, title, description, isDraft, assigned, rubric, way } = work;
  return {
    id,
    title,
    description,
    isDraft,
    moduleId: work.unit,
    assigned,
    due: work.due ?? '',
    category: categoryOf(classId, work),
    scoring: scoringIn(work),
    points: formatPoints(gradedPiece(classId, id)?.piece.outOf || 100),
    rubric: rubric ? (layer().rubrics.read(classId, rubric)?.name ?? null) : null,
    factor: factor === 1 ? '' : formatFactor(factor),
    factorTimes: formatPoints(factor),
    coreCompetencies: work.core.flatMap(code => {
      const found = CORE_COMPETENCIES.find(each => each.id === code);
      return found ? [{ code: found.id, name: found.label, colour: found.color, words: tintText(found.color) }] : [];
    }),
    together: way === 'alone' ? null : way,
    counts: countsOf(classId, work, students),
    categoryId: work.category,
    seek: seekOf(classId, work),
    isUngraded: isUngraded(classId, work, students),
  };
}

/** A teacher's drag gives each a place from 1. One never placed has 0, and sits on top, the newest first. */
export const readAssignments = kept((classId: ClassId): readonly Assignment[] => {
  const students = everyone(classId).map(({ id }) => id);
  return [...layer().work.list(classId)]
    .sort((one, other) => one.position - other.position || other.assigned.localeCompare(one.assigned))
    .map(work => toAssignment(classId, work, students));
});

/** Asks the server what students have sent since the class was read. With no answer the counts stay as they were. Nothing
 * is asked while the page is locked. */
export async function askForSentWork(classId: ClassId): Promise<void> {
  if (!isLocked()) await sendNow(classId).catch(() => undefined); // the sync dot says so
}

const closedIn = (classId: ClassId): string => `closedModules/${classId}`;

/** The module folders the teacher left closed in this class, kept with their settings. '__none__' is Ungrouped's. */
export const readClosedModules = kept((classId: ClassId): readonly string[] => {
  const closed = layer().own?.choice(closedIn(classId));
  return Array.isArray(closed) ? closed.filter(key => typeof key === 'string') : [];
});

/** Keeps a folder closed, or lets it open again, with the teacher's settings. */
export function keepFolderClosed(classId: ClassId, key: string, isClosed: boolean): void {
  const others = readClosedModules(classId).filter(each => each !== key);
  layer().own?.choose(closedIn(classId), isClosed ? [...others, key] : others);
}

/** Whether the class's students have their page, so work dated ahead is not yet seen. */
export const readStudentsHavePage = (classId: ClassId): boolean =>
  layer().things.read(classId, 'class', classId)?.studentPage ?? false;

/** "Nov 20", with the year in another school year than `today`'s. Both as YYYY-MM-DD. */
export const shortDay = (day: string, today: string): string => formatShortDate(day, today);
