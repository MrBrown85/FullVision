// The form while it is open: what is filled in, kept to what its class has, whoever changes the class meanwhile.
import { may } from '../../../data-api/access.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import type { Moved } from '../../../data-api/changes.ts';
import { classIdNow } from '../../../data-api/classes.ts';
import { readModules } from '../../../data-api/competencies.ts';
import { readOpened } from '../../../data-api/assessmentEdit.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import {
  assessmentIdNow,
  toCategoryId,
  toCompetencyId,
  toModuleId,
  toRubricId,
  toStudentId,
} from '../../../data-api/ids.ts';
import { readRubrics } from '../../../data-api/newAssessment.ts';
import { readHandouts } from '../../../data-api/handouts.ts';
import { readWorkAsked } from '../../../data-api/workAsked.ts';
import type { AssessmentDraft, FormLink, Stop } from './draft.ts';
import { draftOf, firstDraft, NO_LINK, stopOf } from './draft.ts';
import { isEachHeld, NOT_LOADED } from './each.ts';
import { isWhole } from './ready.ts';
import { rubricsFor } from './rubricChosen.ts';

interface ClassOffer {
  readonly id: string;
  readonly name: string;
}

/** The work the form is changing. */
interface Editing {
  readonly id: AssessmentId;
  readonly isDraft: boolean;
  /** How many students have a score or feedback on it. */
  readonly scored: number;
}

export interface AssessmentForm {
  readonly classId: ClassId;
  /** Null for a new one. */
  readonly editing: Editing | null;
  /** What a link to it already chose. */
  readonly link: FormLink;
  /** As it opened, to tell what would be lost. */
  readonly first: AssessmentDraft;
  /** `first` itself until the teacher touches it. */
  readonly draft: AssessmentDraft;
  /** Everything the class had to choose from, for the name of one that leaves it. */
  readonly offers: readonly ClassOffer[];
  /** The names of what was chosen and has left the class. */
  readonly gone: readonly string[];
  /** After Create and Add Another: it keeps what a run of similar work shares. */
  readonly isAnother: boolean;
  /** Its rubric was deleted elsewhere, no other is chosen, and Create has not stopped for it yet. */
  readonly isRubricLost: boolean;
}

const offersOf = (classId: ClassId): readonly ClassOffer[] => [
  ...readCategories(classId),
  ...readModules(classId),
  ...readRubrics(classId),
  ...readChoosable(classId).map(({ id, code, name }) => ({ id, name: `${code} ${name}` })),
];

const opened = (classId: ClassId, first: AssessmentDraft, link: FormLink, editing: Editing | null): AssessmentForm => ({
  classId,
  editing,
  link,
  first,
  draft: first,
  offers: offersOf(classId),
  gone: [],
  isAnother: false,
  isRubricLost: false,
});

export const openForm = (classId: ClassId, link: FormLink = NO_LINK): AssessmentForm =>
  opened(classId, firstDraft(classId, link), link, null);

/** The form for work already in the class. Null when it isn't. */
export function openEdit(classId: ClassId, id: AssessmentId): AssessmentForm | null {
  const held = readOpened(classId, id);
  if (!held) return null;
  const { work, isDraft, scored } = held;
  return opened(classId, draftOf(work, readWorkAsked(classId, work.id), readHandouts(classId, work.id)), NO_LINK, {
    id: work.id,
    isDraft,
    scored,
  });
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
    categoryId: held(readCategories(classId), draft.categoryId),
    moduleId: held(readModules(classId), draft.moduleId),
    rubricId: held(rubricsFor(classId, draft), draft.rubricId),
    competencyIds: draft.competencyIds.filter(id => held(choosable, id)),
  };
}

/** With what the teacher changed. A rubric that scores competencies ticks exactly those as it is chosen, and never again:
    not on a return to Rubric, and not when it is edited, which would undo the teacher's own ticks. */
export function withDraft(form: AssessmentForm, changed: AssessmentDraft): AssessmentForm {
  const draft = onClass(form.classId, changed);
  const isChosen = draft.rubricId !== form.draft.rubricId;
  const own = isChosen && rubricsFor(form.classId, draft).find(({ id }) => id === draft.rubricId)?.competencyIds;
  return {
    ...form,
    draft: own ? { ...draft, competencyIds: own } : draft,
    isRubricLost: form.isRubricLost && !draft.rubricId,
  };
}

/** With the server's ids in place of the local ones it has just named. */
function withMoved(draft: AssessmentDraft, now: (id: string) => string): AssessmentDraft {
  const { categoryId, moduleId, rubricId, competencyIds, together } = draft;
  const people = (ids: AssessmentDraft['together']['leftOut']) => ids.map(id => toStudentId(now(id)));
  return {
    ...draft,
    each: Object.fromEntries(Object.entries(draft.each).map(([row, isOn]) => [now(row), isOn])),
    together: {
      ...together,
      leftOut: people(together.leftOut),
      pairs: together.pairs.map(people),
      groups: together.groups.map(people),
    },
    categoryId: categoryId && toCategoryId(now(categoryId)),
    moduleId: moduleId && toModuleId(now(moduleId)),
    rubricId: rubricId && toRubricId(now(rubricId)),
    competencyIds: competencyIds.map(id => toCompetencyId(now(id))),
  };
}

/** The form nobody has touched, as it opens now. */
function reopened(form: AssessmentForm, classId: ClassId, now: (id: string) => string): AssessmentForm {
  if (form.editing) return openEdit(classId, assessmentIdNow(form.editing.id)) ?? form;
  const competencyIds = form.link.competencyIds.map(id => toCompetencyId(now(id)));
  const fresh = openForm(classId, { ...form.link, competencyIds });
  return form.isAnother ? another(fresh, onClass(classId, withMoved(form.draft, now))) : fresh;
}

/** A fresh form with what a run of similar work shares, from the draft just created. */
export function another(fresh: AssessmentForm, draft: AssessmentDraft): AssessmentForm {
  const { moduleId, scoring, points, factor, assigned, due, followed } = draft;
  const first = { ...fresh.first, moduleId, scoring, points, factor, assigned, due, followed };
  return { ...fresh, isAnother: true, first, draft: first };
}

/** After a change to the class. Until the teacher touches the form it follows the class; after that, what they chose
    stays for as long as the class has it. */
export function withNews(form: AssessmentForm, moves: readonly Moved[]): AssessmentForm {
  const now = (id: string) => moves.find(({ from }) => from === id)?.to ?? id;
  const classId = classIdNow(form.classId);
  if (!may(classId, 'view')) return form;
  if (form.draft === form.first) return reopened(form, classId, now);
  const draft = withMoved(form.draft, now);
  const known = offersOf(classId);
  const before = form.offers.map(offer => ({ ...offer, id: now(offer.id) }));
  if (!isWhole(classId)) {
    // On its way, or empty because its load failed: nothing has left it.
    const unseen = before.filter(({ id }) => !known.some(offer => offer.id === id));
    return { ...form, classId, first: withMoved(form.first, now), draft, offers: [...known, ...unseen] };
  }
  const rubricId = draft.made?.rubric.id === draft.rubricId ? null : draft.rubricId; // one made here is in no class yet
  const left = [draft.categoryId, draft.moduleId, rubricId, ...draft.competencyIds].filter(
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

/** What stops a save of it. A rubric deleted meanwhile stops it once: the teacher chooses another, or goes on without one
    (docs/decisions/2026-12-23-new-assessment-form.md). */
export function stopOfForm(form: AssessmentForm): Stop | null {
  const stop = stopOf(form.classId, form.draft, form.editing && form.first);
  if (!stop && isEachHeld(form)) return { at: 'each', words: NOT_LOADED };
  if (stop || !form.isRubricLost || form.draft.scoring !== 'rubric') return stop;
  return { at: 'rubric', words: goneWords(form.gone) };
}
