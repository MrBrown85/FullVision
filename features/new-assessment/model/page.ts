// The whole form in one answer, for the Mac: what it holds now, and all it shows. The web page reads the same rules one
// by one, because its form stays in the page's memory; the Mac's crosses to the app and back at every change.
import { may } from '../../../data-api/access.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import type { Category } from '../../../data-api/assessments.ts';
import type { Moved } from '../../../data-api/changes.ts';
import { onChange } from '../../../data-api/changes.ts';
import { readClass, readClassProblem } from '../../../data-api/classes.ts';
import { readCompetencies, readModules } from '../../../data-api/competencies.ts';
import type { ClassId, CompetencyId, ModuleId, RubricId } from '../../../data-api/ids.ts';
import { CLASS_NOT_READ } from '../../../data-api/notRead.ts';
import type { Choosable } from '../../../data-api/choosable.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import { readFormStart, readRubrics } from '../../../data-api/newAssessment.ts';
import { isSame } from '../../../data-api/same.ts';
import type { ChoosingFolder } from './choosing.ts';
import { chosenWords, foldersShown } from './choosing.ts';
import type { AssessmentDraft, Stop } from './draft.ts';
import {
  countsTowardNone,
  discardQuestion,
  isDueEarly,
  isFilledIn,
  isFromRubric,
  needsCategory,
  seenFrom,
  withAssigned,
} from './draft.ts';
import type { AssessmentForm } from './form.ts';
import { goneWords, stopOfForm, withDraft, withNews } from './form.ts';
import { pointsFrom } from './points.ts';
import type { Readiness } from './ready.ts';
import { isWhole, readinessOf } from './ready.ts';
import type { ScoringWay } from './scoring.ts';
import { draftCreated } from './saving.ts';
import { hasCompetencies, scoringWays } from './scoring.ts';

interface ModuleNamed {
  readonly id: ModuleId;
  readonly name: string;
}

interface RubricNamed {
  readonly id: RubricId;
  /** With how many criteria it has. */
  readonly name: string;
}

interface FormShown {
  /** Whether work can be added to this class. */
  readonly isAllowed: boolean;
  readonly readiness: Readiness;
  /** Why the class didn't load. '' when it did, or nobody can say. */
  readonly problem: string;
  readonly className: string;
  /** All the class has is known, so a list with nothing in it means there is none. */
  readonly isWhole: boolean;
  readonly studentsSee: boolean;
  readonly categories: readonly Category[];
  readonly modules: readonly ModuleNamed[];
  /** The day students first see it, in words. */
  readonly seen: string;
  readonly isDueEarly: boolean;
  readonly ways: readonly ScoringWay[];
  readonly rubrics: readonly RubricNamed[];
  /** Offered again while none is chosen. */
  readonly lastRubric: RubricNamed | null;
  /** The common maximum Max Points is on. '' for another. */
  readonly points: string;
  readonly hasCompetencies: boolean;
  readonly chosen: readonly Choosable[];
  readonly isFromRubric: boolean;
  readonly countsTowardNone: boolean;
  readonly needsCategory: boolean;
  /** What has left the class since, in words. */
  readonly gone: string;
  readonly isFilledIn: boolean;
  readonly discard: string;
}

export interface FormRead {
  readonly form: AssessmentForm;
  readonly shown: FormShown;
}

/** Every id the server has named since the first form was read. */
const moves: Moved[] = [];
const rubricName = ({ name, criteria }: { readonly name: string; readonly criteria: number }): string =>
  `${name} (${criteria} ${criteria === 1 ? 'criterion' : 'criteria'})`;
let isHearing = false;

function hear(): void {
  if (isHearing) return;
  isHearing = true;
  onChange(({ moved }) => {
    moves.push(...moved);
  });
}

function shownOf({ classId, draft, first, gone }: AssessmentForm): FormShown {
  const { studentsSee, lastRubricId } = readFormStart(classId);
  const rubrics = readRubrics(classId);
  const last = draft.rubricId ? undefined : rubrics.find(({ id }) => id === lastRubricId);
  return {
    isAllowed: may(classId, 'edit'),
    readiness: readinessOf(classId),
    problem: readClassProblem(classId) === 'offline' ? CLASS_NOT_READ.offline.title : '',
    className: readClass(classId)?.name ?? '',
    isWhole: isWhole(classId),
    studentsSee,
    categories: readCategories(classId),
    modules: readModules(classId).map(({ id, name }) => ({ id, name })),
    seen: seenFrom(classId, draft),
    isDueEarly: isDueEarly(draft),
    ways: scoringWays(classId, draft.scoring),
    rubrics: rubrics.map(rubric => ({ id: rubric.id, name: rubricName(rubric) })),
    lastRubric: last ? { id: last.id, name: last.name } : null,
    points: String(pointsFrom(draft.points) ?? ''),
    hasCompetencies: hasCompetencies(classId, draft.scoring),
    chosen: readChoosable(classId).filter(({ id }) => draft.competencyIds.includes(id)),
    isFromRubric: isFromRubric(draft, rubrics),
    countsTowardNone: countsTowardNone(classId, draft),
    needsCategory: needsCategory(classId, draft),
    gone: goneWords(gone),
    isFilledIn: isFilledIn(draft, first),
    discard: discardQuestion(draft, false).message,
  };
}

/** The form after `draft` was typed or picked in it, and after any news of its class. */
export function readForm(was: AssessmentForm, draft: AssessmentDraft): FormRead {
  hear();
  // Untouched is told by its being the first one itself, which doesn't cross.
  const opened = isSame(was.draft, was.first) ? { ...was, draft: was.first } : was;
  const picked =
    draft.assigned === opened.draft.assigned
      ? draft
      : withAssigned({ ...draft, assigned: opened.draft.assigned }, draft.assigned);
  const form = withNews(isSame(picked, opened.draft) ? opened : withDraft(opened, picked), moves);
  if (form.draft !== form.first) return { form, shown: shownOf(form) };
  // Opened afresh, and still the one assessment.
  const first = { ...form.first, id: was.first.id };
  const same = { ...form, first, draft: first };
  return { form: same, shown: shownOf(same) };
}

interface Asked {
  readonly form: AssessmentForm;
  /** Null once it is created. */
  readonly stop: Stop | null;
}

/** Creates it, or says what stopped it. A rubric deleted meanwhile stops it once. */
export function formCreated(form: AssessmentForm): Asked {
  const stop = stopOfForm(form);
  if (!stop) return { form, stop: draftCreated(form.classId, form.draft) };
  return { form: stop.at === 'rubric' ? { ...form, isRubricLost: false } : form, stop };
}

interface Choosing {
  readonly folders: readonly ChoosingFolder[];
  /** "3 chosen" */
  readonly count: string;
}

/** What Choose Competencies shows for a search, with these ticked. */
export const readChoosing = (classId: ClassId, search: string, chosen: readonly CompetencyId[]): Choosing => ({
  folders: foldersShown(readCompetencies(classId), readChoosable(classId), search),
  count: chosenWords(chosen.length),
});
