// Start From a Past Assessment: a list of the teacher's work, this class's first, and what one fills in. It brings no
// Type, Student Work, handouts, links or students, and its dates are new.
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { offersDibels } from '../../../data-api/newAssessment.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import type { PastStart, PastWork } from '../../../data-api/pastWork.ts';
import { readPastStart, readPastWork } from '../../../data-api/pastWork.ts';
import type { AssessmentDraft } from './draft.ts';
import type { AssessmentForm } from './form.ts';
import { LABELS } from './labels.ts';
import { scoringWays } from './scoring.ts';

export interface PastRow {
  readonly classId: ClassId;
  readonly id: AssessmentId;
  readonly title: string;
  /** "2026-10-10 · Rubric" */
  readonly about: string;
}

export interface PastGroup {
  readonly name: string;
  readonly rows: readonly PastRow[];
}

const MOST = 200;

function aboutPast(classId: ClassId, { assigned, scoring, outOf }: PastWork): string {
  const named = scoringWays(classId, scoring).find(({ id }) => id === scoring)?.name ?? '';
  const way = scoring === 'points' ? `${outOf} Points` : named;
  return [assigned, way].filter(Boolean).join(' · ');
}

/** Newest first in each class, and no more than 200 in all. */
export function pastGroups(classId: ClassId, search: string): readonly PastGroup[] {
  const sought = search.trim().toLowerCase();
  const others = [...readOtherClasses(classId)].sort((a, b) => a.name.localeCompare(b.name));
  let room = MOST;
  return [{ id: classId, name: LABELS.thisClass }, ...others].flatMap(({ id: own, name }) => {
    const rows = readPastWork(own)
      .filter(({ title }) => title.toLowerCase().includes(sought))
      .slice(0, room)
      .map(work => ({ classId: own, id: work.id, title: work.title, about: aboutPast(own, work) }));
    room -= rows.length;
    return rows.length ? [{ name, rows }] : [];
  });
}

/** With what it brings. From this class, its category, module and description too: they mean nothing in another. */
export function startedFrom(form: AssessmentForm, from: ClassId, id: AssessmentId): AssessmentDraft {
  const past = readPastStart(form.classId, from, id);
  return past ? filled(form, past, from === form.classId) : form.draft;
}

function filled({ classId, first, draft }: AssessmentForm, past: PastStart, isHere: boolean): AssessmentDraft {
  const { work, rubric, competencyIds } = past;
  const scoring = work.scoring === 'dibels' && !offersDibels(classId) ? ('rubric' as const) : work.scoring;
  const ownRubric = isHere && scoring === 'rubric' ? work.rubricId : null;
  return {
    ...draft,
    title: work.title,
    scoring,
    isAsLast: false,
    points: scoring === 'points' ? String(work.outOf || 100) : draft.points,
    factor: work.factor,
    factorTyped: null,
    showsFactored: work.showsFactored,
    core: work.core,
    competencyIds,
    made: rubric && { rubric, from: null, keepsEach: true },
    blank: null,
    rubricId: rubric?.id ?? ownRubric,
    assigned: first.assigned,
    due: first.due,
    followed: first.followed,
    ...(isHere && {
      categoryId: work.categoryId ?? draft.categoryId,
      moduleId: work.moduleId ?? draft.moduleId,
      description: work.description || draft.description,
    }),
  };
}
