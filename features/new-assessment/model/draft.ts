// A new assessment as it is filled in: what it starts with, what each choice changes, what stops Create, and creating it.
import { readCategories } from '../../../data-api/assessments.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { CategoryId, ClassId, CompetencyId, ModuleId, RubricId } from '../../../data-api/ids.ts';
import { toCategoryId, toCompetencyId, toModuleId, toRubricId } from '../../../data-api/ids.ts';
import type { FormStart, NewScoring, Rubric } from '../../../data-api/newAssessment.ts';
import { createAssessment, readChoosable, readFormStart } from '../../../data-api/newAssessment.ts';
import { isSame } from '../../../data-api/same.ts';
import { pointsFrom } from './points.ts';

export interface AssessmentDraft {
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
  const { today, scoring } = readFormStart(classId);
  return {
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

/** A rubric brings exactly the competencies it scores. One that scores none leaves them as they are. */
export const withRubric = (draft: AssessmentDraft, rubric: Rubric | null): AssessmentDraft => ({
  ...draft,
  rubricId: rubric?.id ?? null,
  competencyIds: rubric?.competencyIds ?? draft.competencyIds,
});

/** Whether the rubric decides the competencies, so they can't be changed here. */
export const isFromRubric = (draft: AssessmentDraft, rubrics: readonly Rubric[]): boolean =>
  draft.scoring === 'rubric' && Boolean(rubrics.find(({ id }) => id === draft.rubricId)?.competencyIds);

/** With the server's ids in place of the local ones it has just named. */
export function withMoved(
  draft: AssessmentDraft,
  moved: readonly { readonly from: string; readonly to: string }[],
): AssessmentDraft {
  const now = (id: string) => moved.find(({ from }) => from === id)?.to ?? id;
  const { categoryId, moduleId, rubricId, competencyIds } = draft;
  return {
    ...draft,
    categoryId: categoryId && toCategoryId(now(categoryId)),
    moduleId: moduleId && toModuleId(now(moduleId)),
    rubricId: rubricId && toRubricId(now(rubricId)),
    competencyIds: competencyIds.map(id => toCompetencyId(now(id))),
  };
}

/** Whether leaving would lose anything. */
export const isFilledIn = (draft: AssessmentDraft, first: AssessmentDraft): boolean =>
  !isSame({ ...draft, isAsLast: first.isAsLast, followed: first.followed }, first);

export const discardMessage = (draft: AssessmentDraft): string =>
  `${draft.title.trim() || 'This assessment'} hasn’t been created.`;

export const isDueEarly = (draft: AssessmentDraft): boolean =>
  Boolean(draft.assigned && draft.due && draft.due < draft.assigned);

/** The day students first see it, while the class's Student Page is on. '' while it is off. Days as YYYY-MM-DD. */
export function seenFrom(draft: AssessmentDraft, start: FormStart): string {
  const { assigned } = draft;
  if (!start.studentsSee) return '';
  if (!assigned || assigned <= start.today) return 'Students see it as soon as you create it.';
  const day = new Date(`${assigned}T12:00:00Z`);
  const words = day.toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return `Students first see it on ${words}.`;
}

/** A level counts through a competency. In a class graded on letters alone it counts without one. */
export const countsTowardNone = (classId: ClassId, draft: AssessmentDraft): boolean =>
  !draft.competencyIds.length && readChoosable(classId).length > 0 && readClass(classId)?.gradingStyle !== 'letter';

/** What stops Create, and the part of the form it is about. */
export interface Stop {
  readonly at: 'title' | 'category' | 'points' | 'competencies' | 'form';
  readonly words: string;
}

export function stopOf(classId: ClassId, draft: AssessmentDraft): Stop | null {
  if (!draft.title.trim()) return { at: 'title', words: 'Title is required' };
  if (!draft.categoryId && readCategories(classId).length)
    return {
      at: 'category',
      words: 'This class has categories, so each assignment needs one to count toward the grade.',
    };
  if (draft.scoring === 'points' && pointsFrom(draft.points) === null)
    return { at: 'points', words: 'Max Points is a number above 0, up to 9,999.' };
  if (draft.scoring === 'competencies' && !draft.competencyIds.length)
    return { at: 'competencies', words: 'Choose at least one competency. Each one is what students are scored on.' };
  return null;
}

/** Creates it, or says what stopped it. */
export function draftCreated(classId: ClassId, draft: AssessmentDraft): Stop | null {
  const stop = stopOf(classId, draft);
  if (stop) return stop;
  const { points, isAsLast: _isAsLast, followed: _followed, ...work } = draft;
  const answer = createAssessment(classId, { ...work, outOf: pointsFrom(points) });
  if (answer === 'created') return null;
  const words =
    answer === 'not found'
      ? 'Something chosen here is no longer in this class. Check the category, module, rubric and competencies.'
      : 'You can’t add assessments to this class.';
  return { at: 'form', words };
}
