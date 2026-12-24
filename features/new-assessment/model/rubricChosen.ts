// The rubric an assessment is scored on: one of the class's, or one made on the form and saved with it.
import { readChoosable } from '../../../data-api/choosable.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import type { Rubric } from '../../../data-api/newAssessment.ts';
import { readRubrics } from '../../../data-api/newAssessment.ts';
import type { CopiedFrom } from '../../../data-api/rubricSave.ts';
import { isSame } from '../../../data-api/same.ts';
import { readWholeRubric, tagsScored } from '../../../data-api/wholeRubric.ts';
import type { RubricUse, WholeRubric } from '../../../data-api/wholeRubric.ts';
import type { AssessmentDraft } from './draft.ts';
import { countOf } from './labels.ts';
import { newRubric, tidied } from './rubricEdit.ts';

/** Held until the assessment is saved. */
export interface MadeRubric {
  readonly rubric: WholeRubric;
  /** What a copy was made from, so scores can follow it. Null for one written here. */
  readonly from: CopiedFrom | null;
  /** A copy: its rows keep the Grade Individually they came with. */
  readonly keepsEach: boolean;
}

/** The rubric being written on the form. */
export interface BlankRubric {
  readonly start: WholeRubric;
  readonly now: WholeRubric;
}

export function newBlank(): BlankRubric {
  const start = newRubric();
  return { start, now: start };
}

/** One nobody touched is never kept. */
export const isWritten = (blank: BlankRubric | null): blank is BlankRubric =>
  blank !== null && !isSame(blank.start, blank.now);

type Choice = Pick<AssessmentDraft, 'made' | 'rubricId'>;

/** The rubric chosen, whole. Null for none. */
export function chosenRubric(classId: ClassId, { made, rubricId }: Choice): WholeRubric | null {
  if (made && made.rubric.id === rubricId) return made.rubric;
  return rubricId && readWholeRubric(classId, rubricId);
}

export function scoredBy(classId: ClassId, rubric: WholeRubric): readonly CompetencyId[] | null {
  const tags = tagsScored(rubric);
  if (!tags.length) return null;
  return readChoosable(classId).flatMap(({ id, storedAs }) => (tags.includes(storedAs) ? id : []));
}

/** The class's rubrics, with the one made here. */
export function rubricsFor(classId: ClassId, { made }: Pick<AssessmentDraft, 'made'>): readonly Rubric[] {
  if (!made) return readRubrics(classId);
  const { id, name, rows } = made.rubric;
  const own = { id, name, criteria: rows.length, competencyIds: scoredBy(classId, made.rubric) };
  return [...readRubrics(classId).filter(each => each.id !== id), own];
}

/** "Density Lab Rubric". A title that already ends in Rubric isn't doubled. */
export function rubricNamed(title: string, otherwise: string): string {
  const named = title.trim();
  if (!named) return otherwise;
  return /\brubric$/i.test(named) ? named : `${named} Rubric`;
}

/** A rubric written on the form, held for it. One opened again is still the copy it was. */
export const madeOf = (rubric: WholeRubric, was: MadeRubric | null): MadeRubric =>
  was?.rubric.id === rubric.id ? { ...was, rubric } : { rubric, from: null, keepsEach: false };

/** With the rubric written on the form held as its own, and named for the assessment when it has no name. */
export function withBlankKept(draft: AssessmentDraft): AssessmentDraft {
  const { blank, title, made } = draft;
  if (!blank) return draft;
  const rubric = tidied(blank.now, blank.now.name.trim() || rubricNamed(title, 'New Rubric'));
  return { ...draft, made: madeOf(rubric, made), blank: null, rubricId: rubric.id };
}

/** What a save would take: one with anything written in it, folded away or not. */
export const isBlankSaved = ({ scoring, blank }: AssessmentDraft): boolean => scoring === 'rubric' && isWritten(blank);

/** Beside its name: "3 criteria · also on 2 other assessments". `others` leaves out the work on the form. */
export function rubricMeta(rubric: WholeRubric, isMade: boolean, others: readonly RubricUse[]): string {
  const where = others.length ? `also on ${countOf(others.length, 'other assessment')}` : 'used only here';
  const words = isMade ? 'new, saved when the assessment is created' : where;
  return `${countOf(rubric.rows.length, 'criterion', 'criteria')} · ${words}`;
}

/** Before a rubric other work is on is changed. `scored` counts the students scored on this one. */
export function editQuestion(rubric: WholeRubric, others: number, scored: number, title: string) {
  const takes = `This one has scores for ${countOf(scored, 'student')}. A copy takes them with it; the other assessments keep theirs.`;
  const both = others === 1 ? 'both' : `all ${others + 1}`;
  const message = `It is also on ${countOf(others, 'other assessment')}. Changing it changes the rubric on ${both}.`;
  return {
    title: `Edit ${rubric.name}`,
    message: scored ? `${message} ${takes}` : message,
    all: `Edit All ${others + 1} Assessments`,
    copy: `Edit a Copy for ${title.trim() || 'This Assessment'}`,
  };
}

/** What a copy for one assessment is called. */
export const copyName = (rubric: WholeRubric, title: string): string =>
  title.trim() ? `${rubric.name} · ${title.trim()}` : `${rubric.name} (Copy)`;
