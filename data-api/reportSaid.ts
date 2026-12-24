// What a student's printed report says besides their grades: the comment, attendance, work habits and the student's own
// words, for one report. A family reads all of it. What the teacher keeps to themselves is left out here: a comment's
// approval changes nothing on paper, and the student's strength answer is never given.
import { kept, noteChoice } from './changes.ts';
import { fieldsIfAny, fieldsOf, listIfAny, listOf, numberOf, textOf } from './check.ts';
import type { ClassState } from './classes.ts';
import { readClassState } from './classes.ts';
import { readToday } from './classObservations.ts';
import { withDeadline } from './commentShown.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { studentIdNow, toCompetencyId } from './ids.ts';
import './layer.ts';
import type { Paragraph } from './savedHtml.ts';
import { isHtml, paragraphsOf } from './savedHtml.ts';
import { CompetencyWording } from '../shared/competency-wording.ts';
import { getCoreCompetency } from '../shared/constants.ts';
import { getCardsWorkUntil } from '../shared/data-student-cards.ts';
import { getStudents } from '../shared/data-roster.ts';
import {
  getStudentTermRating,
  getTermAttendance,
  HABIT_KEYS,
  loadTermAttendance,
} from '../shared/data-term-ratings.ts';
import { readTerms } from './classes.ts';
import { StudentVoice } from '../shared/student-voice.ts';
import { WORK_HABIT_NAMES } from '../shared/work-habits.ts';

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

interface SelfAssessed {
  /** "Communicating" */
  readonly competency: string;
  readonly why: string;
}

/** The student's own words, for this report. */
interface StudentWords {
  readonly core: readonly SelfAssessed[];
  readonly goal: string;
  readonly howItIsGoing: string;
  readonly next: string;
  /** The questionnaires they are from: "November Reflection". */
  readonly coreFrom: string;
  readonly goalFrom: string;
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
function attendanceOf(classId: ClassId, studentId: StudentId, report: number): Attendance | null {
  const read = fieldsOf(getTermAttendance(classId, studentId, `term-${report}`));
  const [absent, late] = [numberOf(read['absences']), numberOf(read['lates'])];
  if (absent === null && late === null) return null;
  const before = readTerms(classId)
    .map(({ number }) => number)
    .filter(number => number < report)
    .at(-1);
  const [absentThisTerm, lateThisTerm] = [numberOf(read['absencesThisTerm']), numberOf(read['latesThisTerm'])];
  const isFromLast = (total: number | null, from: unknown) =>
    total === null || before === undefined || textOf(from) === `term-${before}`;
  const isTermKnown =
    !read['termUnknown'] &&
    (absentThisTerm ?? 0) >= 0 &&
    (lateThisTerm ?? 0) >= 0 &&
    isFromLast(absent, read['absencesPrevTerm']) &&
    isFromLast(late, read['latesPrevTerm']);
  return { absent, late, absentThisTerm, lateThisTerm, isTermKnown };
}

/** An answer as today's page prints it: its words, or the choices ticked. */
function answerOf(item: unknown): string {
  const { text, json } = fieldsOf(fieldsOf(item)['v']);
  return textOf(text).trim() || listIfAny(json).map(textOf).filter(Boolean).join(', ');
}

/** Only this report's questionnaires, or those tied to none (docs/DECISIONS.md, "Year-to-date grading" 9). */
function studentWords(classId: ClassId, studentId: StudentId, report: number): StudentWords {
  const all = StudentVoice.entries(classId, studentId).filter(
    ({ period }) => period === report || (period ?? null) === null,
  );
  const reflection = all.find(({ kind }) => kind === 'core_reflection');
  const items = listOf(fieldsOf(reflection)['items']).map(fieldsOf);
  const core = items.flatMap(({ q, v }) => {
    const { kind, core_ids: ids } = fieldsOf(q);
    const why = fieldsIfAny(fieldsIfAny(fieldsOf(v)['json'])['why']);
    if (kind !== 'scale4') return [];
    return listOf(ids).flatMap(id => {
      const said = textOf(why[textOf(id)]).trim();
      const label = textOf(fieldsOf(getCoreCompetency(textOf(id)))['label']) || textOf(id);
      return said ? [{ competency: label.replaceAll(' & ', ' and '), why: said }] : [];
    });
  });
  const { checkin } = StudentVoice.profile(all);
  const goalAt = all.find(({ kind }) => kind === 'goal_checkin');
  return {
    core,
    goal: answerOf(checkin?.coreGoal),
    howItIsGoing: answerOf(checkin?.status),
    next: answerOf(checkin?.next) || answerOf(checkin?.coreStep),
    coreFrom: textOf(fieldsOf(reflection)['title']) || 'Reflection',
    goalFrom: textOf(fieldsOf(goalAt)['title']) || 'Goal Check-In',
  };
}

const readKept = kept(
  (classId: ClassId, studentId: StudentId, report: string, _state: ClassState, _today: string): ReportSaid => {
    const rating = fieldsOf(getStudentTermRating(classId, studentId, `term-${report}`));
    const saved = textOf(rating['narrative']);
    // An approved comment prints exactly as it was approved.
    const comment =
      rating['approvedAt'] || isHtml(saved) ? saved : withDeadline(classId, saved, textOf(rating['ieDeadline']));
    const habits = fieldsOf(rating['habits']);
    const focus = textOf(rating['focusSectionId']);
    const student = fieldsOf(
      listOf(getStudents(classId))
        .map(fieldsOf)
        .find(({ id }) => id === studentId),
    );
    return {
      comment: saved.trim() ? paragraphsOf(comment) : [],
      attendance: attendanceOf(classId, studentId, Number(report)),
      habits: HABIT_KEYS.map(key => ({ key, name: textOf(WORK_HABIT_NAMES[key]), rating: numberOf(habits[key]) })),
      focus: focus ? toCompetencyId(focus) : null,
      student: studentWords(classId, studentId, Number(report)),
      hasSignInFacts: Boolean(student['dateOfBirth'] || student['studentNumber']),
      cardsUntil: textOf(getCardsWorkUntil(classId).date),
    };
  },
);

export const readReportSaid = (classId: ClassId, studentId: StudentId, report: number): ReportSaid =>
  readKept(classId, studentIdNow(studentId), String(report), readClassState(classId), readToday(classId));

/** Asks for what a class opens without and its reports print: attendance, the students' answers, and the curriculum bank's
 * words for its rubrics. Each says so when it is in, and the reports are read again. */
export function askForReports(classId: ClassId): void {
  loadTermAttendance(classId).then(noteChoice, reportError);
  StudentVoice.load(classId, noteChoice).then(noteChoice, reportError);
  CompetencyWording.loadBank().then(noteChoice, reportError);
}
