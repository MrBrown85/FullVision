// What the form offers to choose from: categories, kinds of task, modules, competencies and Core Competencies.
import type { NewScoring } from '../../../data-api/assessmentFields.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { CORE, readRubrics } from '../../../data-api/newAssessment.ts';
import { countsTowardNone, isFromRubric } from '../model/draft.ts';
import type { AssessmentForm } from '../model/form.ts';
import { kindChoices } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import { rubricsFor } from '../model/rubricChosen.ts';
import { hasCompetencies } from '../model/scoring.ts';
import type { TipWords } from '../model/tips.ts';
import { competencyTip, coreTip, notCounted } from '../model/tips.ts';

export interface FormChoice {
  readonly id: string;
  readonly name: string;
}

export interface KindsShown {
  readonly chosen: string;
  readonly usual: readonly FormChoice[];
  /** The teacher's own, under This Class. */
  readonly own: readonly FormChoice[];
}

interface ChosenCompetency {
  readonly id: CompetencyId;
  readonly name: string;
  readonly tip: string;
}

export interface CompetenciesShown {
  readonly chosen: readonly ChosenCompetency[];
  /** The rubric decides them. */
  readonly isFixed: boolean;
  readonly note: string;
}

export interface CoreShown {
  readonly code: string;
  readonly name: string;
  readonly colour: string;
  readonly isOn: boolean;
  readonly tip: string;
}

/** A tip as lines of plain words, as a Mac shows one. */
export function tipText(tip: TipWords | null): string {
  if (!tip) return '';
  const rows = tip.rows.map(({ name, value }) => (value ? `${name}: ${value}` : name));
  return [tip.title, tip.text, ...tip.list, ...rows, tip.foot].filter(Boolean).join('\n');
}

export function categoriesOf(classId: ClassId, scoring: NewScoring): readonly FormChoice[] {
  const categories = readCategories(classId);
  const isNone = !categories.length || scoring === 'dibels';
  return [
    { id: '', name: isNone ? LABELS.noCategory : LABELS.chooseCategory },
    ...categories.map(({ id, name }) => ({ id, name })),
  ];
}

export const modulesOf = (classId: ClassId): readonly FormChoice[] => [
  { id: '', name: LABELS.noModule },
  ...readModules(classId).map(({ id, name }) => ({ id, name })),
];

export function kindsOf(classId: ClassId, chosen: string): KindsShown {
  const { usual, own } = kindChoices(classId, chosen);
  const plain = ({ id, name }: FormChoice): FormChoice => ({ id, name });
  return { chosen, usual: usual.map(plain), own: own.map(plain) };
}

export function competenciesOf(form: AssessmentForm): CompetenciesShown | null {
  const { classId, draft } = form;
  if (!hasCompetencies(classId, draft.scoring)) return null;
  const isFixed = isFromRubric(draft, draft.made ? rubricsFor(classId, draft) : readRubrics(classId));
  const none = countsTowardNone(classId, draft) ? LABELS.countsTowardNone : '';
  return {
    chosen: readChoosable(classId)
      .filter(({ id }) => draft.competencyIds.includes(id))
      .map(({ id, code, name }) => ({
        id,
        name: `${code} ${name}`,
        tip: tipText(competencyTip(classId, id, notCounted(form))),
      })),
    isFixed,
    note: isFixed ? LABELS.fromRubric : none,
  };
}

export const coreOf = (form: AssessmentForm): readonly CoreShown[] =>
  CORE.map(({ code, name, colour }) => ({
    code,
    name,
    colour,
    isOn: form.draft.core.includes(code),
    tip: tipText(coreTip(form.classId, code, notCounted(form))),
  }));
