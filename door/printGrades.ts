// Who a printed page is from. The printed grade sheet itself comes with Print Reports.
import type { PrintedClass } from '../data-api/printGrades.ts';
import { courseBlockLabel } from '../shared/data-courses-terms.ts';
import { reportingTermsSchoolMatch } from '../shared/reporting-term-presets.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { savedTeacher } from './session.ts';

export * from '../data-api/printGrades.ts';

/** In place of today's file's. The school is told by its reporting terms. */
export function headerOf(classId: ClassId): Pick<PrintedClass, 'school' | 'className' | 'block' | 'teacher'> {
  const row = layer().things.read(classId, 'class', classId);
  const terms = (row?.terms ?? []).map(({ number, starts, ends }) => ({
    ordinal: number,
    starts_on: starts,
    ends_on: ends,
  }));
  return {
    school: reportingTermsSchoolMatch(terms)?.school.name ?? '',
    className: row?.name ?? '',
    block: courseBlockLabel(row),
    teacher: savedTeacher()?.name ?? '',
  };
}
