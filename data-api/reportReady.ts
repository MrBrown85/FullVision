// Whether a class has anything to report yet.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { ReportScores } from '../shared/report-scores.ts';

/** False for a class whose every grade is still a draft: a report shows only what has been returned. */
export const readHasGrades = kept((classId: ClassId): boolean =>
  Boolean(
    ReportScores.withReportScores('progress', () =>
      Object.values(fieldsOf(ReportScores.getScores(classId))).some(scores =>
        listOf(scores).some(score => (numberOf(fieldsOf(score)['score']) ?? 0) > 0),
      ),
    ),
  ),
);
