// What a student's printed report says besides their grades: the comment, attendance, work habits and the student's own
// words, for one report. A family reads all of it. What the teacher keeps to themselves is left out here: a comment's
// approval changes nothing on paper, and the student's strength answer is never given.
import { withDeadline } from '../data-api/commentShown.ts';
import type { StudentWords } from '../data-api/studentWords.ts';
import { studentWords } from '../data-api/studentWords.ts';
import type { Paragraph } from '../data-api/savedHtml.ts';
import { isHtml, paragraphsOf } from '../data-api/savedHtml.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { WORK_HABIT_NAMES } from '../shared/work-habits.ts';
import { readUntil } from './cards.ts';
import { kept, noteChoice } from './changes.ts';
import { readToday } from './classObservations.ts';
import { readTerms } from './classes.ts';
import type { ClassId, StudentId, CompetencyId } from './ids.ts';
import { layer } from './parts.ts';
import type { Total } from './termAttendance.ts';
import { attendanceOf } from './termAttendance.ts';
import { entriesOf } from './voiceEntries.ts';

/** This term's are null, with isTermKnown false, when an earlier report's number was left blank. */
interface Attendance {
  readonly absent: number | null;
  readonly late: number | null;
  readonly absentThisTerm: number | null;
  readonly lateThisTerm: number | null;
  readonly isTermKnown: boolean;
}

interface Habit {
  readonly key: string;
  readonly name: string;
  /** 1 Rarely to 4 Consistently, 5 Not Seen, null for not rated. */
  readonly rating: number | null;
}

export interface ReportSaid {
  /** None without a comment. */
  readonly comment: readonly Paragraph[];
  /** Null with neither number typed. */
  readonly attendance: Attendance | null;
  readonly habits: readonly Habit[];
  /** The focus area picked in Write Comments. */
  readonly focus: CompetencyId | null;
  readonly student: StudentWords;
  /** How the student signs in to their page: a birthday or a number on file, else the password on their card. */
  readonly hasSignInFacts: boolean;
  /** The last day a card works, YYYY-MM-DD. '' for none. */
  readonly cardsUntil: string;
}

/** A total that is lower than the last report's, or one with a report between left blank, says nothing of this term. */
function attendanceIn(classId: ClassId, studentId: StudentId, report: number): ReportSaid['attendance'] {
  const { absences, lates } = attendanceOf({ classId, studentId, report });
  if (absences.total === null && lates.total === null) return null;
  const last = readTerms(classId)
    .map(({ number }) => number)
    .filter(number => number < report)
    .at(-1);
  const isKnown = ({ total, beforeIn, thisTerm, isUnknown }: Total): boolean =>
    !isUnknown && (thisTerm ?? 0) >= 0 && (total === null || last === undefined || beforeIn === last);
  return {
    absent: absences.total,
    late: lates.total,
    absentThisTerm: absences.thisTerm,
    lateThisTerm: lates.thisTerm,
    isTermKnown: isKnown(absences) && isKnown(lates),
  };
}

const readKept = kept((classId: ClassId, studentId: StudentId, report: string, _today: string): ReportSaid => {
  const { reports, students } = layer();
  const said = reports.read(classId, { student: studentId, report: Number(report) });
  // An approved comment prints exactly as it was approved.
  const isAsSaved = said.approvedAt !== null || isHtml(said.words);
  const comment = isAsSaved ? said.words : withDeadline(classId, said.words, said.deadline ?? '');
  const student = students.list(classId).find(({ id }) => id === studentId);
  return {
    comment: said.words.trim() ? paragraphsOf(comment) : [],
    attendance: attendanceIn(classId, studentId, Number(report)),
    habits: Object.entries(said.habits).map(([key, rating]) => ({ key, name: WORK_HABIT_NAMES[key] ?? '', rating })),
    focus: null,
    student: studentWords(entriesOf(classId, studentId), Number(report)),
    hasSignInFacts: Boolean(student?.born || student?.schoolNumber),
    cardsUntil: readUntil(classId).day,
  };
});

export const readReportSaid = (classId: ClassId, studentId: StudentId, report: number): ReportSaid =>
  readKept(classId, studentId, String(report), readToday(classId));

/** Asks for the curriculum bank's words for a report's rubrics. The rest comes with the class. */
export function askForReports(_classId: ClassId): void {
  CompetencyWording.loadBank().then(noteChoice, reportError);
}
