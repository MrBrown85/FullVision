// The form while it is open: what is filled in, kept to what its class has, whoever changes the class meanwhile.
import { may } from '../../../data-api/access.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import type { Moved } from '../../../data-api/changes.ts';
import { classIdNow } from '../../../data-api/classes.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { toCategoryId, toCompetencyId, toModuleId, toRubricId } from '../../../data-api/ids.ts';
import { readChoosable, readRubrics } from '../../../data-api/newAssessment.ts';
import type { AssessmentDraft, Stop } from './draft.ts';
import { draftCreated, firstDraft, stopOf } from './draft.ts';
import { isWhole } from './ready.ts';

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
  /** Its rubric was deleted elsewhere, no other is chosen, and Create has not stopped for it yet. */
  readonly isRubricLost: boolean;
}

const offersOf = (classId: ClassId): readonly ClassOffer[] => [
  ...readCategories(classId),
  ...readModules(classId),
  ...readRubrics(classId),
  ...readChoosable(classId).map(({ id, code, name }) => ({ id, name: `${code} ${name}` })),
];

export function openForm(classId: ClassId, linked: readonly CompetencyId[]): AssessmentForm {
  const first = firstDraft(classId, linked);
  return { classId, linked, first, draft: first, offers: offersOf(classId), gone: [], isRubricLost: false };
}

/** Without what the class doesn't have, once all it has is known. How it is scored stays: with nothing left to score,
    Create stops and says so. */
function onClass(classId: ClassId, draft: AssessmentDraft): AssessmentDraft {
  if (!isWhole(classId)) return draft;
  const held = <Id>(rows: readonly { readonly id: Id }[], id: Id | null) =>
    rows.some(row => row.id === id) ? id : null;
  const choosable = readChoosable(classId);
  return {
    ...draft,
    scoring: draft.scoring === 'competencies' && !choosable.length ? 'rubric' : draft.scoring,
    categoryId: held(readCategories(classId), draft.categoryId),
    moduleId: held(readModules(classId), draft.moduleId),
    rubricId: held(readRubrics(classId), draft.rubricId),
    competencyIds: draft.competencyIds.filter(id => held(choosable, id)),
  };
}

/** With what the teacher changed. A rubric that scores competencies ticks exactly those as it is chosen, and never again:
    not on a return to Rubric, and not when it is edited, which would undo the teacher's own ticks. */
export function withDraft(form: AssessmentForm, changed: AssessmentDraft): AssessmentForm {
  const draft = onClass(form.classId, changed);
  const isChosen = draft.rubricId !== form.draft.rubricId;
  const own = isChosen && readRubrics(form.classId).find(({ id }) => id === draft.rubricId)?.competencyIds;
  return {
    ...form,
    draft: own ? { ...draft, competencyIds: own } : draft,
    isRubricLost: form.isRubricLost && !draft.rubricId,
  };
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
  const classId = classIdNow(form.classId);
  if (!may(classId, 'view')) return form;
  if (form.draft === form.first)
    return openForm(
      classId,
      form.linked.map(id => toCompetencyId(now(id))),
    );
  const draft = withMoved(form.draft, now);
  const known = offersOf(classId);
  const before = form.offers.map(offer => ({ ...offer, id: now(offer.id) }));
  if (!isWhole(classId)) {
    // On its way, or empty because its load failed: nothing has left it.
    const unseen = before.filter(({ id }) => !known.some(offer => offer.id === id));
    return { ...form, classId, first: withMoved(form.first, now), draft, offers: [...known, ...unseen] };
  }
  const left = [draft.categoryId, draft.moduleId, draft.rubricId, ...draft.competencyIds].filter(
    id => id && !known.some(offer => offer.id === id),
  );
  const names = before.filter(({ id }) => left.some(gone => gone === id)).map(({ name }) => name);
  return {
    ...form,
    classId,
    first: onClass(classId, withMoved(form.first, now)),
    draft: onClass(classId, draft),
    offers: known,
    gone: [...form.gone, ...names],
    isRubricLost: form.isRubricLost || left.some(id => id === draft.rubricId),
  };
}

/** What was taken off, '' for nothing. */
export const goneWords = (gone: readonly string[]): string =>
  gone.length ? `No longer in this class, so taken off here: ${gone.join(', ')}.` : '';

export interface Asked {
  readonly form: AssessmentForm;
  /** Null once it is created. */
  readonly stop: Stop | null;
}

/** Creates it, or says what stopped it. A rubric deleted meanwhile stops it once: the teacher chooses another, or goes on
    without one (docs/decisions/2026-12-23-new-assessment-form.md). */
export function formCreated(form: AssessmentForm): Asked {
  const { classId, draft } = form;
  const stop = stopOf(classId, draft);
  if (stop || !form.isRubricLost || draft.scoring !== 'rubric')
    return { form, stop: stop ?? draftCreated(classId, draft) };
  return { form: { ...form, isRubricLost: false }, stop: { at: 'rubric', words: goneWords(form.gone) } };
}
