// What each part of the form is and how often it is used, shown when the pointer rests on it.
import { readChoosable } from '../../../data-api/choosable.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { UseSoFar } from '../../../data-api/competencyUse.ts';
import { readCompetencyMore, readCoreMore } from '../../../data-api/competencyUse.ts';
import type { AssessmentId, ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { CORE } from '../../../data-api/newAssessment.ts';
import type { RubricUse, WholeRubric } from '../../../data-api/wholeRubric.ts';
import { factorName } from '../../../data-api/categoryShare.ts';
import type { AssessmentForm } from './form.ts';
import { countOf } from './labels.ts';

export interface TipRow {
  readonly name: string;
  readonly value: string;
}

export interface TipWords {
  readonly title: string;
  readonly text: string;
  /** Under it, one to a line. */
  readonly list: readonly string[];
  readonly rows: readonly TipRow[];
  readonly foot: string;
}

/** The work being changed isn't counted in how often anything is used. */
export const notCounted = ({ editing }: AssessmentForm): readonly AssessmentId[] => (editing ? [editing.id] : []);

const NONE = { text: '', list: [], rows: [], foot: '' };

const usedOn = (verb: string, { count, last }: UseSoFar, none: string): string =>
  count ? `${verb} ${countOf(count, 'assessment')} · ${last}` : none;

const named = (classId: ClassId, id: CompetencyId) => readChoosable(classId).find(one => one.id === id);

export function competencyTip(classId: ClassId, id: CompetencyId, but: readonly AssessmentId[]): TipWords | null {
  const [one, more] = [named(classId, id), readCompetencyMore(classId, but).find(each => each.id === id)];
  if (!one || !more) return null;
  const { count, last } = more.use;
  const use = count
    ? `Scored on ${countOf(count, 'assessment')} so far · ${last}`
    : 'Not scored on any assessment yet.';
  return {
    ...NONE,
    title: `${one.code} · ${one.name}`,
    text: one.wording,
    list: more.statements,
    foot: `${more.from}. ${use}`,
  };
}

export function folderTip(
  classId: ClassId,
  folder: { readonly name: string; readonly competencies: readonly { readonly id: CompetencyId }[] },
  but: readonly AssessmentId[],
): TipWords {
  const more = readCompetencyMore(classId, but);
  return {
    ...NONE,
    title: `${folder.name} · ${countOf(folder.competencies.length, 'competency', 'competencies')}`,
    rows: folder.competencies.map(({ id }) => {
      const one = named(classId, id);
      const count = more.find(each => each.id === id)?.use.count ?? 0;
      return { name: one ? `${one.code} ${one.name}` : '', value: countOf(count, 'assessment') };
    }),
    foot: 'How many assessments have scored each one so far this year.',
  };
}

/** `uses` are the other work on it. */
export function rubricTip(classId: ClassId, rubric: WholeRubric, uses: readonly RubricUse[]): TipWords {
  const codes = (tagIds: WholeRubric['tagIds']) =>
    readChoosable(classId)
      .flatMap(({ storedAs, code }) => (tagIds.includes(storedAs) ? code : []))
      .join(' ');
  const [last] = uses;
  const use = { count: uses.length, last: last ? `last ${last.title}${last.day ? `, ${last.day}` : ''}` : '' };
  return {
    ...NONE,
    title: `${rubric.name} · ${countOf(rubric.rows.length, 'criterion', 'criteria')}`,
    rows: [
      ...rubric.rows.map(({ name, tagIds }) => ({ name, value: codes(tagIds) })),
      ...(rubric.tagIds.length ? [{ name: 'Whole Rubric', value: codes(rubric.tagIds) }] : []),
    ],
    foot: usedOn('Used on', use, 'Not used on any other assessment yet.'),
  };
}

const TIMES: Readonly<Record<number, string>> = { 1: 'once', 2: 'twice', 0.5: 'half' };

export function factorTip(classId: ClassId, factor: number): TipWords {
  const percent = readClass(classId)?.gradingStyle === 'proficiency' ? '' : ' and the course %';
  const words = `Counts ${TIMES[factor] ?? factorName(factor)} toward each competency it scores${percent}.`;
  const more = factor === 1 ? ' 2× counts it twice; 0.5× counts it half.' : '';
  return { ...NONE, title: `Factor ${factorName(factor)}`, text: words + more };
}

export function coreTip(classId: ClassId, code: string, but: readonly AssessmentId[]): TipWords {
  const { words, group, use, of } = readCoreMore(classId, code, but);
  const last = use.last ? ` · ${use.last}` : '';
  return {
    ...NONE,
    title: CORE.find(one => one.code === code)?.name ?? '',
    text: words,
    foot: `${group} · tagged on ${use.count} of ${countOf(of, 'assessment')}${last}`,
  };
}
