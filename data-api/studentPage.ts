// The top of a student's page: what goes beside their name, and what each tab counts. It gives counts and titles only:
// no note, and nothing a student wrote, leaves here.
import { readAssessments } from './assessments.ts';
import { kept, noteChoice, onChange } from './changes.ts';
import { fieldsOf, handBack, listOf, textOf } from './check.ts';
import { isDeleted } from './deletedObservation.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toObservationId } from './ids.ts';
import './layer.ts';
import {
  courseGradeMode,
  getOverallProficiency,
  getSectionProficiency,
  levelFigure,
  levelWord,
  roundLevel,
  studentGradeBadges,
} from '../shared/calc.ts';
import { PROF_LABELS } from '../shared/constants.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { _fbRead, refreshCourseFeedback } from '../shared/data-feedback-live.ts';
import { getSections } from '../shared/data-learning-map.ts';
import { _safeLSSet } from '../shared/data-local-copies.ts';
import { getStudentQuickObs } from '../shared/data-observations.ts';
import { getQuestionsWaiting, getReflectOnFeedback, getStudentReflections } from '../shared/data-reflect.ts';
import { getStudents } from '../shared/data-roster.ts';
import { getAssignmentStatus } from '../shared/data-scoring.ts';
import { getGoals } from '../shared/data-student-records.ts';
import { _workRead, getStudentSubmission, refreshStudentWork } from '../shared/data-student-work.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';
import { _isUuid, formatDate } from '../shared/data-utilities.ts';
import { GraderWork } from '../shared/grader.ts';
import { Questionnaires } from '../shared/questionnaires.ts';
import { StudentVoice } from '../shared/student-voice.ts';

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

function gradeOf(classId: ClassId, studentId: StudentId): Pick<StudentFigures, 'level' | 'letter'> {
  const style = courseGradeMode(classId);
  const overall = getOverallProficiency(classId, studentId);
  // Marks left by deleted work can add up past 4, which is no level.
  const level = roundLevel(overall) > 4 ? 0 : roundLevel(overall);
  const { letter } = fieldsOf(studentGradeBadges(classId, studentId));
  const { grade, pct } = fieldsOf(letter);
  const hasLetter = Boolean(letter) || style === 'letter' || (style === 'both' && overall > 0);
  return {
    level:
      style === 'letter'
        ? null
        : { text: levelFigure(overall), word: textOf(levelWord(classId, overall)) || textOf(PROF_LABELS[0]), level },
    letter: hasLetter ? { text: textOf(grade) || '—', percent: textOf(pct) || '—' } : null,
  };
}

function owedBy(classId: ClassId, studentId: StudentId) {
  const titlesOf = (status: string) =>
    readAssessments(classId)
      .filter(({ id }) => getAssignmentStatus(classId, studentId, id) === status)
      .map(({ title }) => title);
  return { missing: titlesOf('NS'), excused: titlesOf('EXC'), late: titlesOf('LATE') };
}

function workOf(classId: ClassId, studentId: StudentId): StudentFigures['work'] {
  if (!GraderWork.workShownInClass(classId)) return null;
  const pieces = listOf(getAssessments(classId))
    .filter(piece => GraderWork.workShown(classId, handBack(piece)))
    .map(piece => textOf(fieldsOf(piece)['id']))
    .filter(id => getStudentSubmission(classId, studentId, id));
  const toGrade = pieces.filter(id => GraderWork.workStateOf(classId, id, studentId) === 'tograde');
  return { pieces: pieces.length, toGrade: toGrade.length };
}

/** Demo Mode, and a class the server hasn't named, have all there is. FullVision started with no server does not. */
const hasAll = (classId: ClassId): boolean => inDemoMode() || !_isUuid(classId);

/** Whether the server refused their answers, which the data layer files as none (shared/student-voice.ts, `load`): a
 * questionnaire has them among those who answered it, and nothing of theirs is here. */
const isShort = (classId: ClassId, studentId: StudentId): boolean =>
  Questionnaires.list(classId).some(asked => {
    const { id, answered } = fieldsOf(asked);
    return listOf(answered).includes(studentId) && !StudentVoice.responses(classId, textOf(id))[studentId];
  });

/** The goal in About Me and the one in the newest Goal Check-In, and one for each competency. */
function goalsOf(classId: ClassId, studentId: StudentId, competencyIds: readonly string[]) {
  const { about, checkin } = StudentVoice.profile(StudentVoice.entries(classId, studentId));
  const own = [fieldsOf(about)['goal'], checkin?.coreGoal].filter(answer => fieldsOf(answer)['v']);
  const set = fieldsOf(fieldsOf(getGoals(classId))[studentId]);
  const count = own.length + competencyIds.filter(id => textOf(set[id]).trim()).length;
  if (hasAll(classId)) return count;
  // A refused list of questionnaires is filed as none too, so with none in it there may be goals of their own to come.
  return isShort(classId, studentId) || !(count || Questionnaires.list(classId).length) ? null : count;
}

function reflectionsOf(classId: ClassId, studentId: StudentId): StudentFigures['reflections'] {
  if (!getReflectOnFeedback(classId)) return null;
  const assigned = new Set<unknown>(readAssessments(classId).map(({ id }) => id));
  const those = getStudentReflections(classId, studentId).filter(row => assigned.has(fieldsOf(row)['assessment_id']));
  return { count: those.length, waiting: getQuestionsWaiting(classId, studentId).length };
}

/** Not one deleted a moment ago, though Undo may still bring it back. */
export const notesOf = (classId: ClassId, studentId: StudentId) =>
  listOf(getStudentQuickObs(classId, studentId))
    .map(fieldsOf)
    .filter(({ id }) => !isDeleted(studentId, toObservationId(id)));

type SentPart = keyof SentLoads;

const loads = new Map<string, SentLoad>();
const hasAnswered = (reads: unknown, classId: ClassId) => Boolean(fieldsOf(fieldsOf(reads)[classId])['at']);

const HAS_COME: Readonly<Record<SentPart, (classId: ClassId) => boolean>> = {
  work: classId => hasAll(classId) || hasAnswered(_workRead, classId),
  feedback: classId => hasAll(classId) || hasAnswered(_fbRead, classId),
  answers: classId => StudentVoice.loaded(classId),
};

const loadOf = (part: SentPart, classId: ClassId): SentLoad =>
  HAS_COME[part](classId) ? 'here' : (loads.get(part + classId) ?? 'reading');

/** Says so when a part comes, or first fails to. The data layer is silent when what came is none, or an error. */
function noteLoad(part: SentPart, classId: ClassId, asked: Promise<unknown>): void {
  const note = (hasFailed: boolean) => {
    const load = HAS_COME[part](classId) ? 'here' : hasFailed ? 'failed' : 'reading';
    if (loads.get(part + classId) === load) return;
    loads.set(part + classId, load);
    noteChoice();
  };
  asked.then(
    answer => note(Boolean(fieldsOf(answer)['error'])),
    () => note(true),
  );
}

export const readStudentFigures = kept((classId: ClassId, studentId: StudentId): StudentFigures => {
  const student = fieldsOf(listOf(getStudents(classId)).find(row => fieldsOf(row)['id'] === studentId));
  const competencyIds = listOf(getSections(classId)).map(section => textOf(fieldsOf(section)['id']));
  const levels = competencyIds.map(id => getSectionProficiency(classId, studentId, id)).filter(level => level > 0);
  return {
    hasStudentPage: getReturnSettings(classId).student_page,
    birthday: formatDate(textOf(student['dateOfBirth'])),
    ...owedBy(classId, studentId),
    ...gradeOf(classId, studentId),
    competencies: competencyIds.length,
    scored: levels.length,
    proficient: levels.filter(level => roundLevel(level) >= 3).length,
    assessments: readAssessments(classId).length,
    work: workOf(classId, studentId),
    notes: notesOf(classId, studentId).length,
    goals: goalsOf(classId, studentId, competencyIds),
    reflections: reflectionsOf(classId, studentId),
    sent: {
      work: loadOf('work', classId),
      feedback: loadOf('feedback', classId),
      answers: loadOf('answers', classId),
    },
  };
});

/** Milliseconds a student's answers stay fresh, as today's page has it. */
const FRESH = 15_000;

/** Asks the server for what students sent since: work, reflections and answers, which the figures count as they come.
 * Each is read again only once it is old. */
export function lookForSent(classId: ClassId): void {
  noteLoad('work', classId, refreshStudentWork(classId));
  noteLoad('feedback', classId, refreshCourseFeedback(classId, {}));
  // The data layer files an ask that fails as no answers, which would empty those already here.
  if (navigator.onLine === false) noteLoad('answers', classId, Promise.reject(new Error('No internet')));
  else if (StudentVoice.loaded(classId)) StudentVoice.refreshIfStale(classId, FRESH, noteChoice);
  else noteLoad('answers', classId, StudentVoice.load(classId, noteChoice));
}

/** Looks now, and at each change to the class, until the function it answers with is called. Start it afresh when the
 * teacher moves to another student or tab. */
export function watchForSent(classId: ClassId): () => void {
  lookForSent(classId);
  return onChange(({ data }) => data && lookForSent(classId));
}

// The tab last opened, for every class and student. It is this device's alone, so it isn't saved with the account.
const LAST_TAB = 'gb-student-tab';

/** '' for none. */
export const readLastTab = (): string => textOf(getViewPref(LAST_TAB));

export const keepLastTab = (tab: string): void => void _safeLSSet(LAST_TAB, tab);
