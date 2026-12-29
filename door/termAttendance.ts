// A student's absences and lates as a teacher copies them: the year's totals so far, on each report. What the term's own
// come to is worked out from the reports before.
import type { CommentPlace } from '../data-api/commentSaved.ts';
import { kept } from './changes.ts';
import { readTerms } from './classes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

type Kind = 'absences' | 'lates';

export interface Total {
  /** Null is not entered. */
  readonly total: number | null;
  /** On the latest earlier report that has one, with that report's number. */
  readonly before: number | null;
  readonly beforeIn: number | null;
  /** This term's own. Null when it isn't entered, or isn't known: there were reports before, and none has it. */
  readonly thisTerm: number | null;
  readonly isUnknown: boolean;
}

function totalOf({ classId, studentId, report }: CommentPlace, kind: Kind): Total {
  const { reports } = layer();
  const total = reports.read(classId, { student: studentId, report })[kind];
  const earlier = reports.of(classId, studentId).filter(each => each.report < report && each[kind] !== null);
  const last = earlier.at(-1);
  const before = last?.[kind] ?? null;
  const terms = readTerms(classId);
  const hadReport = terms.length ? terms.some(({ number }) => number < report) : report > 1;
  const isUnknown = total !== null && before === null && hadReport;
  const thisTerm = total === null || isUnknown ? null : total - (before ?? 0);
  return { total, before, beforeIn: last?.report ?? null, thisTerm, isUnknown };
}

export const attendanceOf = (place: CommentPlace): Readonly<Record<Kind, Total>> => ({
  absences: totalOf(place, 'absences'),
  lates: totalOf(place, 'lates'),
});

/** Every total entered in the class. The same object until one of them changes. */
export const readTotals = kept(
  (classId: ClassId): readonly (readonly [StudentId | null, number, number | null, number | null])[] =>
    layer()
      .things.list(classId, 'report')
      .map(({ student, report, absences, lates }) => [student, report, absences, lates]),
);
