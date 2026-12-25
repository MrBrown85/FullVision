// What a link to the Gradebook narrows it to: a set of students, a set of assessments and one competency, as the Dashboard's links do.
import type { ClassCompetencies } from '../../../data-api/competencies.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { competencyIdNow, studentIdNow, toAssessmentId, toCompetencyId, toStudentId } from '../../../data-api/ids.ts';
import type { Filters } from './filters.ts';
import { NO_FILTERS } from './filters.ts';

/** `?course=…&students=…,…&assessments=…,…&section=…`, as written. Null for what it leaves out. */
export interface Link {
  readonly course: string | null;
  readonly students: string | null;
  readonly assessments: string | null;
  readonly section: string | null;
}

/** A link with no class is for the one open. */
export const isFor = ({ course }: Link, classId: ClassId): boolean => !course || course === classId;

const namesIn = (list: string | null): readonly string[] => (list ?? '').split(',').filter(Boolean);
/** A link's students and its competency, by the ids they go by now. A reload knows no others. */
export const studentsNow = (ids: string): string =>
  ids
    .split(',')
    .map(id => id && studentIdNow(toStudentId(id)))
    .join(',');
export const sectionNow = (id: string): string => competencyIdNow(toCompetencyId(id));

/** The filters it opens a class on. Its students are kept though they have left the class, so the page can say so. */
export function linkedFilters(link: Link, classId: ClassId, { folders, loose }: ClassCompetencies): Filters {
  if (!isFor(link, classId)) return NO_FILTERS;
  const competencies = [...folders.flatMap(folder => folder.competencies), ...loose].map(({ id }) => id);
  return {
    ...NO_FILTERS,
    students: namesIn(link.students).map(toStudentId),
    assessments: namesIn(link.assessments).map(toAssessmentId),
    competencies: competencies.filter(id => id === link.section),
  };
}
