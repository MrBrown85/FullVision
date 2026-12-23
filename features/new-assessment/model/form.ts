// The form while it is open: what is filled in, kept to what its class has, whoever changes the class meanwhile.
import { may } from '../../../data-api/access.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import type { Moved } from '../../../data-api/changes.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { toCategoryId, toClassId, toCompetencyId, toModuleId, toRubricId } from '../../../data-api/ids.ts';
import { readChoosable, readRubrics } from '../../../data-api/newAssessment.ts';
import type { AssessmentDraft } from './draft.ts';
import { firstDraft } from './draft.ts';

interface ClassOffer {
  readonly id: string;
  readonly name: string;
}

export interface AssessmentForm {
  readonly classId: ClassId;
  /** What a link to it already chose. */
  readonly linked: readonly CompetencyId[];
  /** As it opened, to tell what would be lost. */
  readonly first: AssessmentDraft;
  /** `first` itself until the teacher touches it. */
  readonly draft: AssessmentDraft;
  /** Everything the class had to choose from, for the name of one that leaves it. */
  readonly offers: readonly ClassOffer[];
  /** The names of what was chosen and has left the class. */
  readonly gone: readonly string[];
}

const offersOf = (classId: ClassId): readonly ClassOffer[] => [
  ...readCategories(classId),
  ...readModules(classId),
  ...readRubrics(classId),
  ...readChoosable(classId).map(({ id, code, name }) => ({ id, name: `${code} ${name}` })),
];

export function openForm(classId: ClassId, linked: readonly CompetencyId[]): AssessmentForm {
  const first = firstDraft(classId, linked);
  return { classId, linked, first, draft: first, offers: offersOf(classId), gone: [] };
}

/** Without what the class doesn't have. */
function onClass(classId: ClassId, draft: AssessmentDraft): AssessmentDraft {
  const held = <Id>(rows: readonly { readonly id: Id }[], id: Id | null) =>
    rows.some(row => row.id === id) ? id : null;
  const choosable = readChoosable(classId);
  return {
    ...draft,
    categoryId: held(readCategories(classId), draft.categoryId),
    moduleId: held(readModules(classId), draft.moduleId),
    rubricId: held(readRubrics(classId), draft.rubricId),
    competencyIds: draft.competencyIds.filter(id => held(choosable, id)),
    // The form offers Competencies only in a class that has some.
    ...(draft.scoring === 'competencies' && !choosable.length && { scoring: 'rubric', isAsLast: false }),
  };
}

/** With what the teacher changed. A rubric that scores competencies ticks exactly those as it is chosen, and never again:
    not on a return to Rubric, and not when it is edited, which would undo the teacher's own ticks. */
export function withDraft(form: AssessmentForm, changed: AssessmentDraft): AssessmentForm {
  const draft = onClass(form.classId, changed);
  const isChosen = draft.rubricId !== form.draft.rubricId;
  const own = isChosen && readRubrics(form.classId).find(({ id }) => id === draft.rubricId)?.competencyIds;
  return { ...form, draft: own ? { ...draft, competencyIds: own } : draft };
}

/** With the server's ids in place of the local ones it has just named. */
function withMoved(draft: AssessmentDraft, now: (id: string) => string): AssessmentDraft {
  const { categoryId, moduleId, rubricId, competencyIds } = draft;
  return {
    ...draft,
    categoryId: categoryId && toCategoryId(now(categoryId)),
    moduleId: moduleId && toModuleId(now(moduleId)),
    rubricId: rubricId && toRubricId(now(rubricId)),
    competencyIds: competencyIds.map(id => toCompetencyId(now(id))),
  };
}

/** After a change to the class. Until the teacher touches the form it follows the class; after that, what they chose
    stays for as long as the class has it. */
export function withNews(form: AssessmentForm, moves: readonly Moved[]): AssessmentForm {
  const now = (id: string) => moves.find(({ from }) => from === id)?.to ?? id;
  const classId = toClassId(now(form.classId));
  if (!may(classId, 'view')) return form;
  if (form.draft === form.first)
    return openForm(
      classId,
      form.linked.map(id => toCompetencyId(now(id))),
    );
  const draft = withMoved(form.draft, now);
  const offers = offersOf(classId);
  const left = [draft.categoryId, draft.moduleId, draft.rubricId, ...draft.competencyIds].filter(
    id => id && !offers.some(offer => offer.id === id),
  );
  const names = form.offers.filter(({ id }) => left.some(gone => gone === now(id))).map(({ name }) => name);
  return {
    ...form,
    classId,
    first: onClass(classId, withMoved(form.first, now)),
    draft: onClass(classId, draft),
    offers,
    gone: [...form.gone, ...names],
  };
}

/** What was taken off, '' for nothing. */
export const goneWords = (gone: readonly string[]): string =>
  gone.length ? `No longer in this class, so taken off here: ${gone.join(', ')}.` : '';
