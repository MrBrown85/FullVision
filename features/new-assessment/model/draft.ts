// A new assessment as it is filled in: what it starts with, what each choice changes, what stops Create, and creating it.
import { readCategories } from '../../../data-api/assessments.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { AssessmentId, CategoryId, ClassId, CompetencyId, ModuleId, RubricId } from '../../../data-api/ids.ts';
import type { NewScoring, Rubric } from '../../../data-api/newAssessment.ts';
import {
  createAssessment,
  newAssessmentId,
  readChoosable,
  readFormStart,
  readToday,
} from '../../../data-api/newAssessment.ts';
import { isSame } from '../../../data-api/same.ts';
import { LABELS } from './labels.ts';
import { pointsFrom } from './points.ts';
import { readinessOf } from './ready.ts';

export interface AssessmentDraft {
  /** What it is made with, so that one form makes one assessment. */
  readonly id: AssessmentId;
  readonly title: string;
  readonly description: string;
  readonly categoryId: CategoryId | null;
  readonly moduleId: ModuleId | null;
  readonly assigned: string;
  readonly due: string;
  /** The last day `assigned` held, which `due` follows. */
  readonly followed: string;
  readonly scoring: NewScoring;
  /** Still on the scoring the last assessment had. */
  readonly isAsLast: boolean;
  /** Max Points as typed. Kept, like the rubric, while another scoring is chosen. */
  readonly points: string;
  readonly rubricId: RubricId | null;
  readonly competencyIds: readonly CompetencyId[];
}

function weekAfter(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 7);
  return date.toISOString().slice(0, 10);
}

/** The form as it opens. `linked` is what a link to it already chose. */
export function firstDraft(classId: ClassId, linked: readonly CompetencyId[]): AssessmentDraft {
  const { scoring } = readFormStart(classId);
  const today = readToday(classId);
  return {
    id: newAssessmentId(),
    title: '',
    description: '',
    categoryId: null,
    moduleId: null,
    assigned: today,
    due: weekAfter(today),
    followed: today,
    scoring: scoring ?? 'rubric',
    isAsLast: scoring !== null,
    points: '100',
    rubricId: null,
    competencyIds: readChoosable(classId).flatMap(({ id }) => (linked.includes(id) ? id : [])),
  };
}

/** The due date stays a week after, until the teacher sets one of their own. */
export function withAssigned(draft: AssessmentDraft, assigned: string): AssessmentDraft {
  if (!assigned) return { ...draft, assigned };
  const follows = !draft.due || draft.due === weekAfter(draft.followed);
  return { ...draft, assigned, followed: assigned, due: follows ? weekAfter(assigned) : draft.due };
}

/** Whether the rubric decides the competencies, so they can't be changed here. */
export const isFromRubric = (draft: AssessmentDraft, rubrics: readonly Rubric[]): boolean =>
  draft.scoring === 'rubric' && Boolean(rubrics.find(({ id }) => id === draft.rubricId)?.competencyIds);

/** Whether leaving would lose anything. */
export const isFilledIn = (draft: AssessmentDraft, first: AssessmentDraft): boolean =>
  !isSame({ ...draft, isAsLast: first.isAsLast, followed: first.followed }, first);

export const discardMessage = (draft: AssessmentDraft): string =>
  `${draft.title.trim() || 'This assessment'} hasn’t been created.`;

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

export const needsCategory = (classId: ClassId, draft: AssessmentDraft): boolean =>
  !draft.categoryId && readCategories(classId).length > 0;

/** What stops Create, and the part of the form it is about. */
export interface Stop {
  readonly at: 'title' | 'category' | 'rubric' | 'points' | 'competencies' | 'form';
  readonly words: string;
}

export function stopOf(classId: ClassId, draft: AssessmentDraft): Stop | null {
  if (!draft.title.trim()) return { at: 'title', words: 'Title is required' };
  if (needsCategory(classId, draft))
    return {
      at: 'category',
      words: 'This class has categories, so each assignment needs one to count toward the grade.',
    };
  if (draft.scoring === 'points' && pointsFrom(draft.points) === null)
    return { at: 'points', words: 'Max Points is a number above 0, up to 9,999.' };
  if (draft.scoring === 'competencies' && !draft.competencyIds.length)
    return { at: 'competencies', words: 'Choose at least one competency. Each one is what students are scored on.' };
  if (readinessOf(classId) !== 'ready') return { at: 'form', words: LABELS.notWhole };
  return null;
}

/** Creates it, or says what stopped it. */
export function draftCreated(classId: ClassId, draft: AssessmentDraft): Stop | null {
  const stop = stopOf(classId, draft);
  if (stop) return stop;
  const { points, isAsLast: _isAsLast, followed: _followed, ...work } = draft;
  const answer = createAssessment(classId, { ...work, outOf: pointsFrom(points) });
  if (answer === 'created') return null;
  return { at: 'form', words: answer === 'not found' ? LABELS.notFound : LABELS.notAllowed };
}
