// More about each competency an assessment can be linked to, for choosing one: its "I Can" statements, where it comes from
// and how often it is scored. And what a Core Competency means.
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, CompetencyId } from './ids.ts';
import { toCompetencyId } from './ids.ts';
import './layer.ts';
import { CORE_COMPETENCIES } from '../shared/constants.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { getCompetencyGroupById, getLearningMap, getSections } from '../shared/data-learning-map.ts';
import { getViewPref, saveViewPref } from '../shared/data-term-ratings.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { COURSES } from '../shared/data.ts';

export interface UseSoFar {
  readonly count: number;
  /** "last Density Lab, Oct 5", or '' for none. */
  readonly last: string;
}

export interface CompetencyMore {
  readonly id: CompetencyId;
  readonly statements: readonly string[];
  /** The course it is of, while the class has more than one. */
  readonly course: string;
  /** "BC Curriculum · Science 8 · Processing" */
  readonly from: string;
  readonly use: UseSoFar;
}

const assignedOn = (piece: Fields): string => textOf(piece['dateAssigned']) || textOf(piece['date']);

/** The class's work but this one, newest first. */
const othersOf = (classId: ClassId, but: readonly AssessmentId[]): readonly Fields[] =>
  listOf(getAssessments(classId))
    .map(fieldsOf)
    .filter(piece => !but.some(id => id === piece['id']))
    .sort((a, b) => assignedOn(b).localeCompare(assignedOn(a)));

function useIn(work: readonly Fields[]): UseSoFar {
  const [last] = work;
  const day = last && assignedOn(last) ? `, ${textOf(formatShortDate(assignedOn(last)))}` : '';
  return { count: work.length, last: last ? `last ${textOf(last['title'])}${day}` : '' };
}

/** `but` is the work being changed, which isn't counted. */
export const readCompetencyMore = kept((classId: ClassId, but: readonly AssessmentId[]): readonly CompetencyMore[] => {
  const subjects = listOf(fieldsOf(getLearningMap(classId))['subjects']).map(fieldsOf);
  const work = othersOf(classId, but);
  const className = textOf(fieldsOf(fieldsOf(COURSES)[classId])['name']);
  return listOf(getSections(classId)).flatMap(row => {
    const section = fieldsOf(row);
    const tag = fieldsOf(listOf(section['tags'])[0]);
    if (!tag['id']) return [];
    const course = subjects.find(each => each['id'] === section['subject']);
    const folder = section['groupId'] ? fieldsOf(getCompetencyGroupById(classId, textOf(section['groupId']))) : section;
    return {
      id: toCompetencyId(section['id']),
      statements: listOf(tag['i_can_statements']).map(textOf).filter(Boolean),
      course: subjects.length > 1 ? textOf(course?.['name']) || textOf(section['subject']) : '',
      from: [tag['bank_id'] ? 'BC Curriculum' : '', className, textOf(folder['name'])].filter(Boolean).join(' · '),
      use: useIn(work.filter(piece => listOf(piece['tagIds']).includes(tag['id']))),
    };
  });
});

export interface CoreMore {
  /** '' until its words are here. */
  readonly words: string;
  /** "Thinking" */
  readonly group: string;
  readonly use: UseSoFar;
  /** How much work the class has. */
  readonly of: number;
}

let coreWords: Fields = {};

export const readCoreMore = kept((classId: ClassId, code: string, but: readonly AssessmentId[]): CoreMore => {
  const work = othersOf(classId, but);
  return {
    words: textOf(fieldsOf(coreWords[code])['description']),
    group: CORE_COMPETENCIES.find(({ id }) => id === code)?.group ?? '',
    use: useIn(work.filter(piece => listOf(piece['coreCompetencyIds']).includes(code))),
    of: work.length,
  };
});

/** What each Core Competency means, fetched the first time one is asked about. A failed fetch is tried the next time. */
export async function loadCoreWords(): Promise<void> {
  if (Object.keys(coreWords).length) return;
  const file = await import('../shared/bank-core-competencies.js').catch(() => null);
  if (!file) return;
  coreWords = fieldsOf(file.BANK_CORE_COMPETENCIES);
  noteChoice();
}

/** How Choose Competencies shows them, kept on this device. */
export type ChoosingView = 'list' | 'codes';
const VIEW = 'fv-assess-comp-view';

export const readChoosingView = (): ChoosingView => (getViewPref(VIEW) === 'codes' ? 'codes' : 'list');

export function setChoosingView(view: ChoosingView): void {
  saveViewPref(VIEW, view);
  noteChoice();
}
