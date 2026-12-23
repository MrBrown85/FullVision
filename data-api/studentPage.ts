// The top of a student's page: what goes beside their name, and what each tab counts. It gives counts and titles only:
// no note, and nothing a student wrote, leaves here.
import { readAssessments } from './assessments.ts';
import { kept, noteChoice, onChange } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import {
  _safeLSSet,
  countsTowardGrades,
  courseGradeMode,
  formatDate,
  getAssessments,
  getAssignmentStatus,
  getGoals,
  getOverallProficiency,
  getQuestionsWaiting,
  getReflectOnFeedback,
  getSectionProficiency,
  getSections,
  getStudentQuickObs,
  getStudentReflections,
  getStudents,
  getStudentSubmission,
  getViewPref,
  GraderWork,
  levelFigure,
  levelWord,
  PROF_LABELS,
  refreshStudentWork,
  roundLevel,
  studentGradeBadges,
  StudentVoice,
} from './layer.ts';
import { pieceOf } from './piece.ts';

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

export interface StudentFigures {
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
  /** How much of `missing` is in a category that counts. */
  readonly missingCounted: number;
  readonly competencies: number;
  /** Of those, the ones with a level, and the ones at Proficient or Extending. */
  readonly scored: number;
  readonly proficient: number;
  readonly assessments: number;
  /** Work handed in, and what of it is to grade. Null when the class takes none and none is in. */
  readonly work: WorkIn | null;
  readonly notes: number;
  /** The student's own, and those set on a competency. */
  readonly goals: number;
  /** On feedback, and the questions waiting for an answer. Null while the class has it off. */
  readonly reflections: Reflected | null;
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
  const work = readAssessments(classId).map(({ id, title }) => {
    const { categoryId, category_id } = pieceOf(classId, id) ?? {};
    const counts = countsTowardGrades(classId, { categoryId: textOf(categoryId || category_id), category_id: null });
    return { title, counts, status: textOf(getAssignmentStatus(classId, studentId, id)) };
  });
  const titlesOf = (status: string) => work.filter(each => each.status === status).map(({ title }) => title);
  return {
    missing: titlesOf('NS'),
    excused: titlesOf('EXC'),
    late: titlesOf('LATE'),
    missingCounted: work.filter(({ status, counts }) => status === 'NS' && counts).length,
  };
}

function workOf(classId: ClassId, studentId: StudentId): StudentFigures['work'] {
  if (!GraderWork.workShownInClass(classId)) return null;
  const pieces = listOf(getAssessments(classId))
    .filter(piece => GraderWork.workShown(classId, piece))
    .map(piece => textOf(fieldsOf(piece)['id']))
    .filter(id => getStudentSubmission(classId, studentId, id));
  const toGrade = pieces.filter(id => GraderWork.workStateOf(classId, id, studentId) === 'tograde');
  return { pieces: pieces.length, toGrade: toGrade.length };
}

/** The goal in About Me and the one in the newest Goal Check-In, and one for each competency. */
function goalsOf(classId: ClassId, studentId: StudentId, competencyIds: readonly string[]): number {
  const { about, checkin } = StudentVoice.profile(StudentVoice.entries(classId, studentId));
  const own = [fieldsOf(about)['goal'], checkin?.coreGoal].filter(answer => fieldsOf(answer)['v']);
  const set = fieldsOf(fieldsOf(getGoals(classId))[studentId]);
  return own.length + competencyIds.filter(id => textOf(set[id]).trim()).length;
}

function reflectionsOf(classId: ClassId, studentId: StudentId): StudentFigures['reflections'] {
  if (!getReflectOnFeedback(classId)) return null;
  const assigned = new Set<unknown>(readAssessments(classId).map(({ id }) => id));
  const those = getStudentReflections(classId, studentId).filter(row => assigned.has(fieldsOf(row)['assessment_id']));
  return { count: those.length, waiting: getQuestionsWaiting(classId, studentId).length };
}

export const readStudentFigures = kept((classId: ClassId, studentId: StudentId): StudentFigures => {
  const student = fieldsOf(listOf(getStudents(classId)).find(row => fieldsOf(row)['id'] === studentId));
  const competencyIds = listOf(getSections(classId)).map(section => textOf(fieldsOf(section)['id']));
  const levels = competencyIds.map(id => getSectionProficiency(classId, studentId, id)).filter(level => level > 0);
  return {
    birthday: formatDate(textOf(student['dateOfBirth'])),
    ...owedBy(classId, studentId),
    ...gradeOf(classId, studentId),
    competencies: competencyIds.length,
    scored: levels.length,
    proficient: levels.filter(level => roundLevel(level) >= 3).length,
    assessments: readAssessments(classId).length,
    work: workOf(classId, studentId),
    notes: getStudentQuickObs(classId, studentId).length,
    goals: goalsOf(classId, studentId, competencyIds),
    reflections: reflectionsOf(classId, studentId),
  };
});

/** Milliseconds a student's answers stay fresh, as today's page has it. */
const FRESH = 15_000;

/** Asks the server for what students sent since: work, reflections and answers, which the figures count as they come.
 * Each is read again only once it is old. Nothing says it failed but the sync dot. */
function lookForSent(classId: ClassId): void {
  refreshStudentWork(classId).catch(() => null);
  if (StudentVoice.loaded(classId)) StudentVoice.refreshIfStale(classId, FRESH, noteChoice);
  else StudentVoice.load(classId, noteChoice).catch(() => null);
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
