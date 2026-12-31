// More about each competency an assessment can be linked to, for choosing one: its "I Can" statements, where it comes from
// and how often it is scored. And what a Core Competency means.
import { coreWordsOf } from '../data-api/coreWords.ts';
import { CORE_COMPETENCIES } from '../shared/constants.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { kept, noteChoice } from './changes.ts';
import { headingOf } from './competencyNames.ts';
import { keepHere, readHere } from './device.ts';
import type { AssessmentId, ClassId, CompetencyId } from './ids.ts';
import { layer } from './parts.ts';

export { loadCoreWords } from '../data-api/coreWords.ts';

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

export interface CoreMore {
  /** '' until its words are here. */
  readonly words: string;
  /** "Thinking" */
  readonly group: string;
  readonly use: UseSoFar;
  /** How much work the class has. */
  readonly of: number;
}

/** How Choose Competencies shows them, kept on this device. */
export type ChoosingView = 'list' | 'codes';

type Work = ReturnType<ReturnType<typeof layer>['work']['list']>[number];

/** The class's work but this one, newest first. */
const othersOf = (classId: ClassId, but: readonly AssessmentId[]): readonly Work[] =>
  layer()
    .work.list(classId)
    .filter(({ id }) => !but.includes(id))
    .sort((one, other) => other.assigned.localeCompare(one.assigned));

function useIn(work: readonly Work[]): UseSoFar {
  const [last] = work;
  const day = last?.assigned ? `, ${formatShortDate(last.assigned)}` : '';
  return { count: work.length, last: last ? `last ${last.title}${day}` : '' };
}

/** `but` is the work being changed, which isn't counted. */
export const readCompetencyMore = kept((classId: ClassId, but: readonly AssessmentId[]): readonly CompetencyMore[] => {
  const { things } = layer();
  const courses = things.list(classId, 'course');
  const work = othersOf(classId, but);
  const className = things.read(classId, 'class', classId)?.name ?? '';
  return things.list(classId, 'competency').map(competency => {
    const { id, iCan, bankId, course, folder } = competency;
    const place = folder && things.read(classId, 'folder', folder);
    return {
      id,
      statements: iCan.filter(Boolean),
      course: courses.length > 1 ? (courses.find(each => each.id === course)?.name ?? '') : '',
      from: [bankId ? 'BC Curriculum' : '', className, place ? place.name : headingOf(competency)]
        .filter(Boolean)
        .join(' · '),
      use: useIn(work.filter(({ competencies }) => competencies.includes(id))),
    };
  });
});

export const readCoreMore = kept((classId: ClassId, code: string, but: readonly AssessmentId[]): CoreMore => {
  const work = othersOf(classId, but);
  return {
    words: coreWordsOf(code),
    group: CORE_COMPETENCIES.find(({ id }) => id === code)?.group ?? '',
    use: useIn(work.filter(({ core }) => core.includes(code))),
    of: work.length,
  };
});

/** How Choose Competencies shows them, kept on this device. */
const VIEW = 'fv-assess-comp-view';

export const readChoosingView = (): ChoosingView => (readHere(VIEW) === 'codes' ? 'codes' : 'list');

export function setChoosingView(view: ChoosingView): void {
  keepHere(VIEW, view);
  noteChoice();
}
