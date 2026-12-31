// The top of a student's page: what goes beside their name, and what each tab counts. It gives counts and titles only:
// no note, and nothing a student wrote, leaves here.
import type { Grades } from '../layer/grades/grades.ts';
import { levelRead } from '../layer/grades/scale.ts';
import { classWord, figure, nameOf, NONE as NO_LEVEL } from '../layer/grades/words.ts';
import { formatDate } from '../shared/names-and-dates.ts';
import { StudentVoice } from '../shared/student-voice.ts';
import { readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { keepHere, readHere } from './device.ts';
import { saidBy } from './feedbackSaid.ts';
import type { ClassId, StudentId } from './ids.ts';
import { isHere } from './open.ts';
import { layer } from './parts.ts';
import { takesRevisions } from './standing.ts';
import { showsWork } from './studentHandIns.ts';
import { lookForHandIns } from './studentWork.ts';
import { entriesOf } from './voiceEntries.ts';
import { workStateOf } from './waiting.ts';

interface LevelNow {
  readonly text: string;
  readonly word: string;
  readonly level: number;
}

interface LetterNow {
  readonly text: string;
  readonly percent: string;
}

interface WorkIn {
  readonly pieces: number;
  readonly toGrade: number;
}

interface Reflected {
  readonly count: number;
  readonly waiting: number;
}

/** What students send comes after their class, so the class can be here while a count of it isn't known.
 * reading: not come yet. failed: the server was asked and gave none of it. here: it has come once; a later failure leaves
 * the last of it. */
type SentLoad = 'reading' | 'failed' | 'here';

/** The counts of a part that isn't `here` mean nothing yet. */
export interface SentLoads {
  /** Work handed in: `work`. */
  readonly work: SentLoad;
  /** Reflections and questions: `reflections`. */
  readonly feedback: SentLoad;
  /** Questionnaires, with the student's own goals: `goals`. */
  readonly answers: SentLoad;
}

export interface StudentFigures {
  /** The class's Student Page is on, so there is something to view as the student. */
  readonly hasStudentPage: boolean;
  /** "Mar 4, 2012", '' when not set. */
  readonly birthday: string;
  /** The titles of their work with each status, in the class's order. */
  readonly missing: readonly string[];
  readonly excused: readonly string[];
  readonly late: readonly string[];
  /** "2.8" and "Proficient", or "—" and "No Evidence". Null in a Letter class. */
  readonly level: LevelNow | null;
  /** "B" and "78%", or two dashes. Null in a Proficiency class, and in a Both class with no grade at all. */
  readonly letter: LetterNow | null;
  readonly competencies: number;
  /** Of those, the ones with a level, and the ones at Proficient or Extending. */
  readonly scored: number;
  readonly proficient: number;
  readonly assessments: number;
  /** Work handed in, and what of it is to grade. Null when the class takes none and none is in. */
  readonly work: WorkIn | null;
  readonly notes: number;
  /** The student's own, and those set on a competency. Null when there may be more: see `goalsOf`. */
  readonly goals: number | null;
  /** On feedback, and the questions waiting for an answer. Null while the class has it off. */
  readonly reflections: Reflected | null;
  readonly sent: SentLoads;
}

function gradeOf(grades: Grades | null, student: StudentId): Pick<StudentFigures, 'level' | 'letter'> {
  if (!grades) return { level: null, letter: null };
  const { style } = grades.of;
  const overall = grades.overall(student);
  const { letter, percent } = grades.course(student);
  const level = {
    text: overall > 0 ? figure(overall) : NO_LEVEL,
    word: classWord(grades.of, overall) || nameOf(0),
    level: levelRead(overall),
  };
  const hasLetter = style === 'letter' || (style === 'both' && (percent !== null || overall > 0));
  return {
    level: style === 'letter' ? null : level,
    letter: hasLetter ? { text: letter ?? NO_LEVEL, percent: percent === null ? NO_LEVEL : `${percent}%` } : null,
  };
}

/** The titles of their work with each status, in the class's order. */
function owedBy(classId: ClassId, grades: Grades | null, student: StudentId) {
  const titlesOf = (status: 'missing' | 'excused' | 'late'): readonly string[] =>
    readAssessments(classId).flatMap(({ id, title }) => {
      const piece = grades?.of.work.find(each => each.id === id);
      return piece && grades?.mark(student, piece).status === status ? title : [];
    });
  return { missing: titlesOf('missing'), excused: titlesOf('excused'), late: titlesOf('late') };
}

function workOf(classId: ClassId, student: StudentId): StudentFigures['work'] {
  const shown = readAssessments(classId).filter(({ id }) => showsWork(classId, id));
  if (!shown.length && !takesRevisions(classId)) return null;
  const sent = shown.filter(({ id }) =>
    layer()
      .handins.of(classId, { student, work: id })
      .some(each => each.student === student),
  );
  const toGrade = sent.filter(({ id }) => workStateOf(classId, student, id) === 'toGrade');
  return { pieces: sent.length, toGrade: toGrade.length };
}

/** The goal in About Me and the one in the newest Goal Check-In, and one for each competency. */
function goalsOf(classId: ClassId, student: StudentId): number {
  const { progress, things } = layer();
  const { about, checkin } = StudentVoice.profile(entriesOf(classId, student));
  const goal = about?.['goal'];
  const isSaid = typeof goal === 'object' && goal !== null && 'v' in goal && Boolean(goal.v);
  const set = things
    .list(classId, 'competency')
    .filter(({ id }) => progress.read(classId, { student, competency: id }).goal);
  return Number(isSaid) + Number(Boolean(checkin?.coreGoal?.v)) + set.length;
}

export const readStudentFigures = kept((classId: ClassId, studentId: StudentId): StudentFigures => {
  const { observations, things } = layer();
  const grades = classGrades(classId);
  const competencies = things.list(classId, 'competency');
  const levels = competencies.map(({ id }) => grades?.competency(studentId, id) ?? 0).filter(level => level > 0);
  const said = saidBy(classId, studentId);
  const born = layer()
    .students.list(classId)
    .find(({ id }) => id === studentId)?.born;
  const load = isHere(classId) ? 'here' : 'reading';
  return {
    hasStudentPage: things.read(classId, 'class', classId)?.studentPage ?? false,
    birthday: born ? formatDate(born) : '',
    ...owedBy(classId, grades, studentId),
    ...gradeOf(grades, studentId),
    competencies: competencies.length,
    scored: levels.length,
    proficient: levels.filter(level => levelRead(level) >= 3).length,
    assessments: readAssessments(classId).length,
    work: workOf(classId, studentId),
    notes: observations.list(classId).filter(({ student }) => student === studentId).length,
    goals: goalsOf(classId, studentId),
    reflections: said && { count: said.length, waiting: said.filter(({ isWaiting }) => isWaiting).length },
    // What students send comes with the class.
    sent: { work: load, feedback: load, answers: load },
  };
});

/** Asks the server for what students sent since. The figures count it as it comes. */
export const lookForSent = (classId: ClassId): void => lookForHandIns(classId);

/** Looks now. Afterwards the layer looks by itself while the page is open. */
export function watchForSent(classId: ClassId): () => void {
  lookForSent(classId);
  return () => undefined;
}

// The tab last opened, for every class and student.
const LAST_TAB = 'gb-student-tab';

/** '' for none. */
export const readLastTab = (): string => readHere(LAST_TAB) ?? '';

export const keepLastTab = (tab: string): void => keepHere(LAST_TAB, tab);
