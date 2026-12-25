// Copy Grading Setup: what a class's setup is, whose grades it would change in another class, and copying it there. The
// classes are not linked afterwards, and no score changes.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { Term } from './classes.ts';
import { readClass, readClassState, readOtherClasses, readTerms } from './classes.ts';
import type { ClassChange, GradeMove } from './classMoves.ts';
import { asIf, gradeMoves, hasSettings } from './classMoves.ts';
import type { GradingSetup } from './gradingSetup.ts';
import { readGradingSetup, saveSettings } from './gradingSetup.ts';
import type { CategoryId, ClassId } from './ids.ts';
import './layer.ts';
import { getCoursesCountEqually, getFoldersCountAsOne } from '../shared/calc.ts';
import { _assessmentSaveQueue, saveAssessments } from '../shared/data-assessments.ts';
import { _categorySaveQueue, noteCategoriesNotCopied, saveCategories } from '../shared/data-categories.ts';
import { initData } from '../shared/data-class-loading.ts';
import { getReportingTerms, saveReportingTerms, updateCourse } from '../shared/data-courses-terms.ts';
import { COURSES } from '../shared/data.ts';
import type { CategorizedWork, PercentSetup, WeightedCategory } from './percentSetup.ts';
import { categoryRows, movedWork, readPercentSetup, storedScale } from './percentSetup.ts';
import { isDemo } from './open.ts';
import { isOffline } from './saving.ts';

export type SetupPart =
  | 'gradingSystem'
  | 'categories'
  | 'calcMethod'
  | 'gradingScale'
  | 'roundPercent'
  | 'levelOrder'
  | 'lateWorkPolicy'
  | 'reportingTerms';

/** All of a class's grading setup that can be copied. */
export interface SetupToCopy extends GradingSetup, PercentSetup {
  readonly areFoldersOne: boolean;
  readonly lateWork: string;
  readonly terms: readonly Term[];
}

export const readSetupToCopy = kept((classId: ClassId): SetupToCopy => ({
  ...readGradingSetup(classId),
  ...readPercentSetup(classId),
  areCoursesEqual: Boolean(getCoursesCountEqually(classId)),
  areFoldersOne: Boolean(getFoldersCountAsOne(classId)),
  lateWork: textOf(fieldsOf(fieldsOf(COURSES)[classId])['lateWorkPolicy']).trim(),
  terms: readTerms(classId),
}));

/** Reads a class from the server without opening it. False when it couldn't be read. */
export async function readForCopy(classId: ClassId): Promise<boolean> {
  try {
    await initData(classId);
  } catch {
    return false;
  }
  return ['here', 'offline'].includes(readClassState(classId)) && hasSettings(classId);
}

/** What is copied into one class. */
export interface SetupCopy {
  readonly from: ClassId;
  readonly to: ClassId;
  readonly parts: readonly SetupPart[];
  /** Its new list, when that is copied: a category it has already keeps its id, so its work stays in it. */
  readonly categories: readonly WeightedCategory[];
  /** Categories that go once their work has moved. */
  readonly removed: readonly WeightedCategory[];
  readonly moves: readonly CategorizedWork[];
}

function settingsOf({ from, parts }: SetupCopy) {
  const setup = readSetupToCopy(from);
  const has = (part: SetupPart) => parts.includes(part);
  return {
    ...(has('calcMethod') && {
      calcMethod: setup.method,
      decayWeight: setup.newer / 100,
      recentScoreLimit: setup.recent,
      foldersCountAsOne: setup.areFoldersOne,
      coursesCountEqually: setup.areCoursesEqual,
    }),
    ...(has('gradingScale') && { gradingScale: storedScale(from, setup.scale) }),
    ...(has('roundPercent') && { roundPercent: setup.isWhole }),
    ...(has('levelOrder') && { levelOrder: setup.levels }),
    ...(has('reportingTerms') && { reportingTerms: getReportingTerms(from) }),
  };
}

function rowOf({ from, parts }: SetupCopy) {
  const { style, method, newer, lateWork } = readSetupToCopy(from);
  return {
    ...(parts.includes('gradingSystem') && { gradingSystem: style }),
    ...(parts.includes('calcMethod') && { calcMethod: method, decayWeight: newer / 100 }),
    ...(parts.includes('lateWorkPolicy') && { lateWorkPolicy: lateWork || null }),
  };
}

/** Whose grade the copy would change. A new grading system shows every grade another way, which is not counted. */
export function movesOfCopy(copy: SetupCopy): readonly GradeMove[] | null {
  const { to, parts } = copy;
  const { gradingSystem, ...course } = rowOf(copy);
  const change: ClassChange = {
    course,
    settings: settingsOf(copy),
    lists: {
      ...(parts.includes('categories') && {
        categories: categoryRows(copy.categories),
        assessments: movedWork(to, copy.moves),
      }),
    },
  };
  return asIf(to, gradingSystem ? { course: { gradingSystem } } : {}, () => gradeMoves(to, change));
}

const landed = (queue: unknown, classId: ClassId): Promise<unknown> =>
  Promise.resolve(fieldsOf(queue)[classId]).catch(() => {}); // the sync dot says if it can't

/** The server deletes no category that still has work. So one that has some stays at 0% until its work has moved. */
async function copyCategories(copy: SetupCopy): Promise<void> {
  const { from, to, categories, removed, moves } = copy;
  const note = { from: readClass(from)?.name ?? '', rest: copy.parts.length > 1 };
  // A move to a category the server hasn't named waits for its answer, so none is begun without a connection.
  if (!isDemo() && isOffline() && moves.length) return noteCategoriesNotCopied(to, { ...note, why: 'offline' });
  const holding = removed.map(each => ({ ...each, weight: 0 }));
  saveCategories(to, categoryRows([...categories, ...(moves.length ? holding : [])]), { copy: note });
  if (!moves.length) return undefined;
  await landed(_categorySaveQueue, to);
  const now = readPercentSetup(to).categories;
  // The server has named the new ones by now, in the order they were sent.
  const named = new Map<CategoryId | null, CategoryId>(
    categories.flatMap((each, at) => (now[at] ? [[each.id, now[at].id] as const] : [])),
  );
  const there = moves.map(({ id, categoryId }) => ({ id, categoryId: named.get(categoryId) ?? categoryId }));
  saveAssessments(to, movedWork(to, there));
  await landed(_assessmentSaveQueue, to);
  const last = categories.map(each => ({ ...each, id: named.get(each.id) ?? each.id }));
  saveCategories(to, categoryRows(last), { copy: note });
  return undefined;
}

/** False when it was refused. If another device changed the class's categories first, they are left alone, and the class
    says so when next opened (`readCategoryNotice`). */
export async function copySetup(copy: SetupCopy): Promise<boolean> {
  const { to, parts } = copy;
  if (!may(to, 'manage')) return false;
  const [row, { reportingTerms, ...settings }] = [rowOf(copy), settingsOf(copy)];
  if (Object.keys(row).length) updateCourse(to, row);
  if (Object.keys(settings).length) saveSettings(to, settings);
  if (reportingTerms) saveReportingTerms(to, reportingTerms);
  if (parts.includes('categories')) await copyCategories(copy);
  return true;
}

export interface ClassToCopy {
  readonly id: ClassId;
  readonly name: string;
}

/** The teacher's other classes in use: those that teach the same course first. */
export const readClassesToCopy = kept((classId: ClassId): readonly ClassToCopy[] => {
  const rowOfClass = (id: ClassId) => fieldsOf(fieldsOf(COURSES)[id]);
  const nameOf = (id: ClassId) => textOf(rowOfClass(id)['name']).trim().toLowerCase();
  const coursesOf = (id: ClassId) => listOf(rowOfClass(id)['curriculumTags']);
  const others = [...readOtherClasses(classId)].sort((one, other) => one.name.localeCompare(other.name));
  const isSame = ({ id }: { readonly id: ClassId }) => {
    const [ours, theirs] = [coursesOf(classId), coursesOf(id)];
    return ours.length && theirs.length ? ours.some(each => theirs.includes(each)) : nameOf(id) === nameOf(classId);
  };
  return [...others.filter(isSame), ...others.filter(each => !isSame(each))];
});
