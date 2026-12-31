// The same work in several classes: a copy is planned first, so what has no match in the other class is shown before
// anything is saved. Nothing here copies a score. A copy brings its handouts and links
// (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 1).
import type { Fields as Opaque } from '../data-api/check.ts';
import type { Fields } from '../layer/fields.ts';
import { may } from './access.ts';
import { pieceFrom, storedPiece } from './assessmentFields.ts';
import type { Category } from './assessments.ts';
import { readCategories } from './assessments.ts';
import { readClass } from './classes.ts';
import { readModules } from './competencies.ts';
import { copyQuiz } from './copiedQuiz.ts';
import { keepHere, readHere } from './device.ts';
import { copyHandouts } from './handouts.ts';
import type { AssessmentId, ClassId, CompetencyId, LinkedTagId, RubricId, CategoryId } from './ids.ts';
import { toAssessmentId, toCompetencyId, toLinkedTagId } from './ids.ts';
import { matchTags, sameNamed } from './matching.ts';
import { newAssessmentId, offersDibels, readRubrics } from './newAssessment.ts';
import { readOtherClasses } from './otherClasses.ts';
import { layer } from './parts.ts';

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

export type QuizCopied = { readonly className: string; readonly unmatched: number; readonly isRefused: boolean } | null;

type Piece = Fields<'assessment'>;

const rememberedAt = (classId: ClassId): string => `gb-copy-targets-${classId}`;

/** The classes ticked the last time work was made in this class, on this device. */
export function readTargets(classId: ClassId): readonly ClassId[] {
  const ids = (readHere(rememberedAt(classId)) ?? '').split(' ');
  return readOtherClasses(classId).flatMap(({ id }) => (ids.includes(id) && may(id, 'edit') ? id : []));
}

export const rememberTargets = (classId: ClassId, ids: readonly ClassId[]): void =>
  keepHere(rememberedAt(classId), ids.join(' '));

/** A reading benchmark goes only to a class that takes one. */
export const takesWork = (to: ClassId, work: Opaque): boolean =>
  pieceFrom(work).scoring !== 'reading' || offersDibels(to);

/** Changes nothing. */
export function planCopy(from: ClassId, piece: Opaque, to: Target): CopyPlan {
  const { classId } = to;
  const work = pieceFrom(piece);
  const categoryWas = readCategories(from).find(({ id }) => id === work.category)?.name ?? '';
  const categories = readCategories(classId);
  const { ids, dropped } = matchTags(from, classId, work.competencies.map(toLinkedTagId));
  const rubric = readRubrics(from).find(({ id }) => id === work.rubric);
  const module = moduleName(from, work);
  const there = rubric ? sameNamed(readRubrics(classId), rubric.name) : null;
  return {
    to,
    className: readClass(classId)?.name ?? '',
    categoryId: sameNamed(categories, categoryWas)?.id ?? null,
    categoryWas,
    categories,
    needsCategory: categories.length > 0 && work.scoring !== 'reading',
    tagIds: ids,
    dropped,
    rubricId: there?.id ?? null,
    rubricCopied: rubric && !there ? rubric.name : '',
    moduleLost: sameNamed(readModules(classId), module) ? '' : module,
    losesTeams: work.way !== 'alone',
  };
}

const moduleName = (classId: ClassId, { unit }: Pick<Piece, 'unit'>): string =>
  readModules(classId).find(({ id }) => id === unit)?.name ?? '';

/** The rubric to go with a copy: the one of its name there, or a copy of it, saved first. */
function rubricFor({ to: { classId }, rubricId, rubricCopied }: CopyPlan, from: ClassId, was: Piece): RubricId | null {
  const { rubrics } = layer();
  const rubric = rubricCopied && was.rubric ? rubrics.read(from, was.rubric) : null;
  if (!rubric) return rubricId;
  const match = (ids: readonly CompetencyId[]) =>
    matchTags(from, classId, ids.map(toLinkedTagId)).ids.map(toCompetencyId);
  const copy = rubrics.copy(rubric, rubric.name, 'another class');
  rubrics.save(classId, {
    ...copy,
    competencies: match(copy.competencies),
    rows: copy.rows.map(row => ({ ...row, competencies: match(row.competencies) })),
  });
  return copy.id;
}

/** What a piece is graded by, in order: its rubric's rows, or its competencies. By what their marks are kept under. */
function rowsOf(classId: ClassId, { rubric, competencies }: Pick<Piece, 'rubric' | 'competencies'>) {
  const { rubrics, things } = layer();
  const rows = (rubric && rubrics.read(classId, rubric)?.rows) || [];
  if (rows.length) return rows.map(({ origin, name }) => ({ id: String(origin), name }));
  return competencies.map(id => ({
    id: String(id),
    name: things.read(classId, 'competency', id)?.name ?? '',
  }));
}

/** The rows graded for each student, as they are in the copy: those of the same name, or the same place in as many. */
function eachStudentIn(from: ClassId, was: Piece, to: ClassId, copy: Pick<Piece, 'rubric' | 'competencies'>) {
  const [here, there] = [rowsOf(from, was), rowsOf(to, copy)];
  const matched = was.eachStudent.flatMap(id => {
    const at = here.findIndex(row => row.id === id);
    const row = here[at];
    if (!row) return [];
    return (sameNamed(there, row.name) ?? (here.length === there.length ? there[at] : null))?.id ?? [];
  });
  return [...new Set(matched)];
}

/** What of the piece goes to another class: not its students, its groups, its Student Work or its scores. */
const carried = (was: Piece) => ({
  title: was.title,
  description: was.description,
  kind: was.kind,
  core: was.core,
  scoring: was.scoring,
  outOf: was.outOf,
  factor: was.factor,
  showsFactored: was.showsFactored,
  isDraft: was.isDraft, // each class assigns its own
});

/** Adds the copy, linked to the first by its copy group. Its quiz, handouts and links go behind it: once the first has
    all its own (`whole`). Answers with what became of the quiz. */
export async function addCopy(
  from: ClassId,
  piece: Opaque,
  plan: CopyPlan,
  whole: Promise<unknown>,
): Promise<QuizCopied> {
  const { classId, assigned, due } = plan.to;
  if (!may(classId, 'edit')) return null;
  const was = pieceFrom(piece);
  const rubric = rubricFor(plan, from, was);
  const competencies = plan.tagIds.map(toCompetencyId);
  const id = newAssessmentId();
  layer().work.make(classId, {
    ...carried(was),
    id,
    assigned,
    due: due || null,
    competencies,
    rubric,
    copyGroup: was.copyGroup,
    category: plan.categoryId,
    unit: sameNamed(readModules(classId), moduleName(from, was))?.id ?? null,
    eachStudent: eachStudentIn(from, was, classId, { rubric, competencies }),
  });
  return bringAlong({ classId: from, id: toAssessmentId(piece['id']) }, { classId, id }, plan, whole);
}

interface Place {
  readonly classId: ClassId;
  readonly id: AssessmentId;
}

async function bringAlong(
  from: Place,
  to: Place,
  { tagIds, className }: { readonly tagIds: readonly LinkedTagId[]; readonly className: string },
  whole: Promise<unknown>,
): Promise<QuizCopied> {
  await whole;
  const [unmatched] = await Promise.all([copyQuiz(from, to, tagIds), copyHandouts(from, to)]);
  return unmatched === null ? null : { className, unmatched, isRefused: false };
}

/** A second one in the same class: new work, linked to nothing, with its rubric, students, quiz, handouts and links.
    Null when it is gone, or can't be made here. */
export function duplicateWork(classId: ClassId, id: AssessmentId): AssessmentId | null {
  const was = layer().work.read(classId, id);
  if (!was || !may(classId, 'edit')) return null;
  const { category, unit, assigned, due, competencies, rubric, position } = was;
  const { way, groups, groupCount, leftOut, eachStudent } = was;
  const placed = { category, unit, assigned, due, competencies, rubric, position };
  const shared = { way, groups, groupCount, leftOut, eachStudent };
  const copyId = newAssessmentId();
  layer().work.make(classId, {
    ...carried(was),
    ...placed,
    ...shared,
    id: copyId,
    title: `${was.title} (Copy)`,
  });
  const along = { tagIds: competencies.map(toLinkedTagId), className: '' };
  bringAlong({ classId, id }, { classId, id: copyId }, along, Promise.resolve()).catch(reportError);
  return copyId;
}

/** What links a piece to its copies, given to it when it has none. */
export function linkCopies(classId: ClassId, id: AssessmentId): Opaque | null {
  const work = layer().work.read(classId, id);
  if (work && !work.copyGroup) layer().work.set(classId, id, { copyGroup: crypto.randomUUID() });
  return storedPiece(classId, id);
}
