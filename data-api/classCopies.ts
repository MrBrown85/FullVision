// The same work in several classes: a copy is planned first, so what has no match in the other class is shown before
// anything is saved. Nothing here copies a score. The rules are today's (teacher/assessment-copy.ts); that a copy brings
// its handouts and links is Colin's (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 1).
import { may } from './access.ts';
import type { Category } from './assessments.ts';
import { readCategories } from './assessments.ts';
import { storedPiece, writePiece } from './assessmentFields.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { readClass } from './classes.ts';
import { readModules } from './competencies.ts';
import { copyHandouts } from './handouts.ts';
import type { AssessmentId, CategoryId, ClassId, LinkedTagId, RubricId } from './ids.ts';
import { assessmentIdNow, toAssessmentId, toClassId, toLinkedTagId, toRubricId } from './ids.ts';
import './layer.ts';
import { matchTags, sameNamed } from './matching.ts';
import { newAssessmentId, offersDibels, readRubrics } from './newAssessment.ts';
import { readOtherClasses } from './otherClasses.ts';
import { clonedTo } from './rubricElsewhere.ts';
import { saveRubricBehind } from './rubricSave.ts';
import { readWholeRubric } from './wholeRubric.ts';
import { getAssessmentWeight } from '../shared/calc.ts';
import { isDibelsScored } from '../shared/constants.ts';
import { getAssessments, saveAssessments } from '../shared/data-assessments.ts';
import { withEachStudentRows } from '../shared/data-group-rows-set.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';
import { copyQuiz } from '../shared/data-quizzes.ts';
import { _safeLSSet } from '../shared/data-local-copies.ts';

/** One of the classes work is being given to, with its own dates. */
export interface Target {
  readonly classId: ClassId;
  /** Days as YYYY-MM-DD. */
  readonly assigned: string;
  readonly due: string;
}

/** What a copy would be in the other class, whose work has loaded. */
export interface CopyPlan {
  readonly to: Target;
  readonly className: string;
  /** What it is listed by, where several pieces go to one class: the piece's title. */
  readonly heading?: string;
  /** The category of the same name there. */
  readonly categoryId: CategoryId | null;
  /** '' when the first has none. */
  readonly categoryWas: string;
  readonly categories: readonly Category[];
  /** A reading benchmark may go in with none. */
  readonly needsCategory: boolean;
  readonly tagIds: readonly LinkedTagId[];
  /** The names of the competencies left off. */
  readonly dropped: readonly string[];
  readonly rubricId: RubricId | null;
  /** The name of a rubric that has to be copied there. '' for none. */
  readonly rubricCopied: string;
  /** The name of its module, when there is none by that name there. '' otherwise. */
  readonly moduleLost: string;
  /** Pair or group work: the copy has no pairs or groups. */
  readonly losesTeams: boolean;
}

const rememberedAt = (classId: ClassId): string => `gb-copy-targets-${classId}`;

/** The classes ticked the last time work was made in this class, on this device. */
export function readTargets(classId: ClassId): readonly ClassId[] {
  try {
    const ids = listOf(JSON.parse(textOf(getViewPref(rememberedAt(classId))) || '[]')).map(toClassId);
    return readOtherClasses(classId).flatMap(({ id }) => (ids.includes(id) && may(id, 'edit') ? id : []));
  } catch {
    return [];
  }
}

export const rememberTargets = (classId: ClassId, ids: readonly ClassId[]): void =>
  void _safeLSSet(rememberedAt(classId), JSON.stringify(ids));

/** A reading benchmark goes only to a class that takes one. */
export const takesWork = (to: ClassId, work: Fields): boolean => !isDibelsScored(work) || offersDibels(to);

/** Changes nothing. */
export function planCopy(from: ClassId, piece: Fields, to: Target): CopyPlan {
  const { classId } = to;
  const own = textOf(piece['categoryId']) || textOf(piece['category_id']);
  const categoryWas = readCategories(from).find(({ id }) => id === own)?.name ?? '';
  const categories = readCategories(classId);
  const { ids, dropped } = matchTags(from, classId, listOf(piece['tagIds']).map(toLinkedTagId));
  const rubric = readRubrics(from).find(({ id }) => id === piece['rubricId']);
  const module = readModules(from).find(({ id }) => id === piece['moduleId'])?.name ?? '';
  const there = rubric ? sameNamed(readRubrics(classId), rubric.name) : null;
  return {
    to,
    className: readClass(classId)?.name ?? '',
    categoryId: sameNamed(categories, categoryWas)?.id ?? null,
    categoryWas,
    categories,
    needsCategory: categories.length > 0 && !isDibelsScored(piece),
    tagIds: ids,
    dropped,
    rubricId: there?.id ?? null,
    rubricCopied: rubric && !there ? rubric.name : '',
    moduleLost: sameNamed(readModules(classId), module) ? '' : module,
    losesTeams: piece['collaboration'] === 'pair' || piece['collaboration'] === 'group',
  };
}

/** The rubric to go with a copy: the one of its name there, or a copy of it, saved first. */
function rubricFor({ to, rubricId, rubricCopied }: CopyPlan, from: ClassId, piece: Fields): RubricId | null {
  const rubric = rubricCopied && piece['rubricId'] ? readWholeRubric(from, toRubricId(piece['rubricId'])) : null;
  if (!rubric) return rubricId;
  const copy = clonedTo(to.classId, from, rubric);
  saveRubricBehind(to.classId, copy);
  return copy.id;
}

/** What of the piece goes to another class: not its students, its groups, its Student Work or its scores. */
function carried(piece: Fields): Fields {
  const mode = textOf(piece['scoreMode']);
  const core = listOf(piece['coreCompetencyIds']);
  const maxPoints = numberOf(piece['maxPoints']);
  const weight = getAssessmentWeight(piece);
  return {
    title: piece['title'],
    type: piece['type'] || 'summative',
    evidenceType: piece['evidenceType'],
    description: textOf(piece['description']),
    notes: '',
    ...(core.length && { coreCompetencyIds: [...core] }),
    ...(mode && mode !== 'proficiency' && { scoreMode: mode, ...(maxPoints !== null && { maxPoints }) }),
    ...(weight !== 1 && { weight }),
    ...(Boolean(piece['studentsSeeFactored']) && { studentsSeeFactored: true }),
    ...(Boolean(piece['isDraft']) && { isDraft: true }), // each class assigns its own
  };
}

export type QuizCopied = { readonly className: string; readonly unmatched: number; readonly isRefused: boolean } | null;

/** Adds the copy, linked to the first by its copy group. Its quiz, handouts and links go behind it: once the first has
    all its own (`whole`). Answers with what became of the quiz. */
export async function addCopy(
  from: ClassId,
  piece: Fields,
  plan: CopyPlan,
  whole: Promise<unknown>,
): Promise<QuizCopied> {
  const { classId, assigned, due } = plan.to;
  if (!may(classId, 'edit')) return null;
  const module = readModules(from).find(({ id }) => id === piece['moduleId'])?.name ?? '';
  const moduleId = sameNamed(readModules(classId), module)?.id;
  const rubricId = rubricFor(plan, from, piece);
  const id = newAssessmentId();
  const copy = {
    ...carried(piece),
    id: String(id),
    date: assigned,
    dateAssigned: assigned,
    tagIds: [...plan.tagIds],
    created: new Date().toISOString(),
    copyGroup: textOf(piece['copyGroup']),
    ...(due && { dueDate: due }),
    ...(plan.categoryId && { categoryId: plan.categoryId, category_id: plan.categoryId }),
    ...(moduleId && { moduleId }),
    ...(rubricId && { rubricId }),
  };
  const ready: unknown = withEachStudentRows(from, piece, classId, copy);
  saveAssessments(classId, [...listOf(getAssessments(classId)), fieldsOf(ready)]);
  return bringAlong({ classId: from, id: toAssessmentId(piece['id']) }, { classId, id }, plan, whole);
}

interface Place {
  readonly classId: ClassId;
  readonly id: AssessmentId;
}

async function bringAlong(
  from: Place,
  to: Place,
  { tagIds, className }: Pick<CopyPlan, 'tagIds' | 'className'>,
  whole: Promise<unknown>,
): Promise<QuizCopied> {
  await whole;
  const first = { ...from, id: assessmentIdNow(from.id) };
  const tagOf = (id: string): string | null =>
    from.classId === to.classId ? id : (matchTags(from.classId, to.classId, [toLinkedTagId(id)]).ids[0] ?? null);
  const quiz = copyQuiz(first.classId, first.id, to.classId, to.id, tagOf, [...tagIds]);
  const [answer] = await Promise.all([quiz?.catch(() => null), copyHandouts(first, to)]);
  return answer ? { className, unmatched: answer.unmatched, isRefused: answer.notOffered } : null;
}

/** A second one in the same class: new work, linked to nothing, with its rubric, students, quiz, handouts and links.
    Null when it is gone, or can't be made here. */
export function duplicateWork(classId: ClassId, id: AssessmentId): AssessmentId | null {
  const first = storedPiece(classId, id);
  if (!first || !may(classId, 'edit')) return null;
  const { copyGroup: _link, ...piece } = structuredClone(first);
  const copyId = newAssessmentId();
  const copy = {
    ...piece,
    id: String(copyId),
    title: `${textOf(piece['title'])} (Copy)`,
    created: new Date().toISOString(),
  };
  saveAssessments(classId, [...listOf(getAssessments(classId)), copy]);
  const tagIds = listOf(piece['tagIds']).map(toLinkedTagId);
  bringAlong({ classId, id }, { classId, id: copyId }, { tagIds, className: '' }, Promise.resolve()).catch(() => {}); // the sync dot says so
  return copyId;
}

/** What links a piece to its copies, given to it when it has none. */
export function linkCopies(classId: ClassId, id: AssessmentId): Fields | null {
  const piece = storedPiece(classId, id);
  if (!piece || piece['copyGroup']) return piece;
  const linked = { ...piece, copyGroup: crypto.randomUUID() };
  writePiece(classId, id, linked);
  return linked;
}
