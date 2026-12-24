// An assessment as it is filled in: what it starts with, what each choice changes and what stops a save.
import { readCategories } from '../../../data-api/assessments.ts';
import type { WorkChoices, NewAssessment } from '../../../data-api/assessmentFields.ts';
import { ALONE, FIRST_KIND } from '../../../data-api/assessmentFields.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId, CompetencyId, RubricId } from '../../../data-api/ids.ts';
import type { Rubric } from '../../../data-api/newAssessment.ts';
import { newAssessmentId, readFormStart, readToday } from '../../../data-api/newAssessment.ts';
import { isSame } from '../../../data-api/same.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { HandInAsked } from '../../../data-api/workAsked.ts';
import { FIRST_WORK } from '../../../data-api/workAsked.ts';
import type { Handout } from '../../../data-api/handouts.ts';
import type { ClassesDraft } from './classes.ts';
import { firstClasses, JUST_HERE } from './classes.ts';
import type { HandoutsDraft } from './handouts.ts';
import { handoutProblem, NO_HANDOUTS } from './handouts.ts';
import { LABELS } from './labels.ts';
import { pointsFrom } from './points.ts';
import { readinessOf } from './ready.ts';
import type { BlankRubric, MadeRubric } from './rubricChosen.ts';
import { isWritten } from './rubricChosen.ts';
import { isCloseEarly } from './studentWork.ts';

export interface AssessmentDraft extends WorkChoices {
  /** The last day `assigned` held, which `due` follows. */
  readonly followed: string;
  /** Still on the scoring the last assessment had. */
  readonly isAsLast: boolean;
  /** Max Points as typed. Kept, like the rubric, while another scoring is chosen. */
  readonly points: string;
  /** The Factor while it is being typed, null when the box shows the one it has. */
  readonly factorTyped: string | null;
  /** What students are asked to send. */
  readonly work: HandInAsked;
  readonly handouts: HandoutsDraft;
  /** A rubric made for this work, saved with it. It is chosen while `rubricId` is its own. */
  readonly made: MadeRubric | null;
  /** The one being written, open or folded away. */
  readonly blank: BlankRubric | null;
  /** The classes it goes to beside this one. */
  readonly classes: ClassesDraft;
  /** Rows of pair or group work the teacher ticked or cleared, by row: graded for each student. */
  readonly each: Readonly<Record<string, boolean>>;
}

/** What a link to the form already chose. Days as YYYY-MM-DD, '' for none. */
export interface FormLink {
  /** A rubric of the class's to start on: Use in New Assessment. */
  readonly rubricId?: RubricId | null;
  readonly competencyIds: readonly CompetencyId[];
  readonly assigned: string;
  readonly due: string;
  /** New Quiz: titled Quiz, of that type, on the scoring a quiz starts with in this class. */
  readonly quizScoring?: 'points' | 'competencies';
}

export const NO_LINK: FormLink = { competencyIds: [], assigned: '', due: '' };

function weekAfter(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 7);
  return date.toISOString().slice(0, 10);
}

/** The form as it opens. */
export function firstDraft(classId: ClassId, link: FormLink): AssessmentDraft {
  const { scoring } = readFormStart(classId);
  const assigned = link.assigned || readToday(classId);
  const { rubricId = null } = link;
  return {
    id: newAssessmentId(),
    title: link.quizScoring ? 'Quiz' : '',
    description: '',
    categoryId: null,
    moduleId: null,
    assigned,
    due: link.due || weekAfter(assigned),
    followed: assigned,
    scoring: rubricId ? 'rubric' : (link.quizScoring ?? scoring ?? 'rubric'),
    isAsLast: scoring !== null && !rubricId && !link.quizScoring,
    points: '100',
    rubricId,
    competencyIds: readChoosable(classId).flatMap(({ id }) => (link.competencyIds.includes(id) ? id : [])),
    kind: link.quizScoring ? 'quiz' : FIRST_KIND,
    core: [],
    factor: 1,
    factorTyped: null,
    showsFactored: false,
    together: ALONE,
    work: FIRST_WORK,
    handouts: NO_HANDOUTS,
    made: null,
    blank: null,
    each: {},
    classes: firstClasses(classId),
  };
}

/** The form for work that is already there. */
export function draftOf(
  { outOf, ...choices }: NewAssessment,
  work: HandInAsked = FIRST_WORK,
  list: readonly Handout[] = [],
): AssessmentDraft {
  const points = String((choices.scoring === 'points' && outOf) || 100);
  const typed = { points, followed: choices.assigned, isAsLast: false, factorTyped: null };
  const own = { made: null, blank: null, each: {}, classes: JUST_HERE };
  return { ...choices, ...typed, work, handouts: { ...NO_HANDOUTS, list }, ...own };
}

/** What the draft would be saved as. */
export function workOf(draft: AssessmentDraft): NewAssessment {
  const { points, isAsLast: _isAsLast, followed: _followed, factorTyped: _typed, ...rest } = draft;
  const {
    work: _work,
    handouts: _handouts,
    made: _made,
    blank: _blank,
    each: _each,
    classes: _classes,
    ...choices
  } = rest;
  return { ...choices, outOf: pointsFrom(points) };
}

/** The due date stays a week after, until the teacher sets one of their own. `mayFill`: one with none is given one. */
export function withAssigned(draft: AssessmentDraft, assigned: string, mayFill = true): AssessmentDraft {
  if (!assigned) return { ...draft, assigned };
  const follows = draft.due ? draft.due === weekAfter(draft.followed) : mayFill;
  return { ...draft, assigned, followed: assigned, due: follows ? weekAfter(assigned) : draft.due };
}

/** Whether the rubric decides the competencies, so they can't be changed here. */
export const isFromRubric = (draft: AssessmentDraft, rubrics: readonly Rubric[]): boolean =>
  draft.scoring === 'rubric' && Boolean(rubrics.find(({ id }) => id === draft.rubricId)?.competencyIds);

/** Whether leaving would lose anything. */
export function isFilledIn(draft: AssessmentDraft, first: AssessmentDraft): boolean {
  const { isAsLast, followed, factorTyped } = first;
  const link = draft.handouts.link?.address.trim() ? draft.handouts.link : null; // an empty row for one is nothing
  const { blank } = isWritten(draft.blank) ? draft : first;
  return !isSame({ ...draft, isAsLast, followed, factorTyped, blank, handouts: { ...draft.handouts, link } }, first);
}

export interface DiscardQuestion {
  readonly title: string;
  readonly message: string;
}

/** Before it is left. `isEdit`: only the changes are lost. */
export function discardQuestion(draft: AssessmentDraft, isEdit: boolean): DiscardQuestion {
  const title = draft.title.trim();
  if (isEdit)
    return { title: LABELS.discardChanges, message: `Your changes to ${title || 'this assessment'} aren’t saved.` };
  const lost = draft.made ? ' The rubric you made for it isn’t kept either.' : '';
  return { title: LABELS.discardTitle, message: `${title || 'This assessment'} hasn’t been created.${lost}` };
}

export const isDueEarly = (draft: AssessmentDraft): boolean =>
  Boolean(draft.assigned && draft.due && draft.due < draft.assigned);

/** The day students first see it, while the class's Student Page is on. '' while it is off. Days as YYYY-MM-DD. */
export function seenFrom(classId: ClassId, draft: AssessmentDraft): string {
  const { assigned } = draft;
  if (!readFormStart(classId).studentsSee) return '';
  if (!assigned || assigned <= readToday(classId)) return 'Students see it as soon as you create it.';
  const day = new Date(`${assigned}T12:00:00Z`);
  const words = day.toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return `Students first see it on ${words}.`;
}

/** A level counts through a competency. In a class graded on letters alone it counts without one. */
export const countsTowardNone = (classId: ClassId, draft: AssessmentDraft): boolean =>
  !draft.competencyIds.length && readChoosable(classId).length > 0 && readClass(classId)?.gradingStyle !== 'letter';

/** A reading benchmark counts toward no grade, so it needs none. */
export const needsCategory = (classId: ClassId, draft: AssessmentDraft): boolean =>
  !draft.categoryId && draft.scoring !== 'dibels' && readCategories(classId).length > 0;

/** Everyone in the class is left out. */
function isForNobody(classId: ClassId, { together }: AssessmentDraft): boolean {
  const students = together.leftOut.length ? readStudents(classId, 'lastName') : [];
  return students.length > 0 && students.every(({ id }) => together.leftOut.includes(id));
}

/** What stops a save, and the part of the form it is about. */
export interface Stop {
  readonly at:
    'title' | 'handouts' | 'students' | 'category' | 'rubric' | 'points' | 'each' | 'competencies' | 'close' | 'form';
  readonly words: string;
}

/** `opened` is the draft as it was, for work already there: one with no competencies is saved as it was, unless its
    scoring or its competencies change. */
export function stopOf(classId: ClassId, draft: AssessmentDraft, opened: AssessmentDraft | null = null): Stop | null {
  if (!draft.title.trim()) return { at: 'title', words: 'Title is required' };
  const unread = handoutProblem(draft.handouts);
  if (unread) return { at: 'handouts', words: unread };
  if (needsCategory(classId, draft))
    return {
      at: 'category',
      words: LABELS.needsCategory,
    };
  if (isForNobody(classId, draft)) return { at: 'students', words: LABELS.noStudents };
  if (draft.scoring === 'points' && pointsFrom(draft.points) === null)
    return { at: 'points', words: 'Max Points is a number above 0, up to 9,999.' };
  const isAsOpened =
    opened?.scoring === draft.scoring && isSame([...opened.competencyIds].sort(), [...draft.competencyIds].sort());
  if (draft.scoring === 'competencies' && !draft.competencyIds.length && !isAsOpened)
    return { at: 'competencies', words: 'Choose at least one competency to score.' };
  if (isCloseEarly(draft)) return { at: 'close', words: LABELS.closeEarly };
  if (readinessOf(classId) !== 'ready') return { at: 'form', words: LABELS.notWhole };
  return null;
}
