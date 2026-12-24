// Whether a class has anything to report yet.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { ReportScores } from '../shared/report-scores.ts';

const readKept = kept((classId: ClassId, isKnown: 'known' | ''): boolean =>
  Boolean(
    isKnown &&
    ReportScores.withReportScores('progress', () =>
      Object.values(fieldsOf(ReportScores.getScores(classId))).some(scores =>
        listOf(scores).some(score => (numberOf(fieldsOf(score)['score']) ?? 0) > 0),
      ),
    ),
  ),
);

/** False for a class whose every grade is still a draft: a report shows only what has been returned. False too until it is
 * known which grades are returned, which comes after the class itself; its report cards say `coming` meanwhile. */
export const readHasGrades = (classId: ClassId): boolean =>
  readKept(classId, ReportScores.ready(classId) ? 'known' : '');
