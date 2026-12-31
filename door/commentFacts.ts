// What the gradebook has for one student's comment: grades from returned work only, for the year as of the report's last
// day. layer/grades works out every figure and words it; nothing here or on the page does.
import { cellOf } from '../layer/grades/cell.ts';
import { overallParts } from '../layer/grades/overall.ts';
import { fillOf, levelRead } from '../layer/grades/scale.ts';
import { levelText as textOfLevel, NONE, wordOf } from '../layer/grades/words.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { readClassState } from './classes.ts';
import { readToday } from './classObservations.ts';
import type { Context, Facts } from './commentEngine.ts';
import { engine, readEngineState } from './commentEngine.ts';
import type { CommentPlace, SavedComment } from './commentSaved.ts';
import { readSavedComment } from './commentSaved.ts';
import type { ClassId, StudentId, AssessmentId } from './ids.ts';
import { layer } from './parts.ts';
import { reportGrades } from './reportGrades.ts';
import { joinedOn } from './studentFacts.ts';

/** A classmate's comment, with the names that may stand in it. */
export interface ClassmateComment {
  readonly sid: StudentId;
  readonly text: string;
  readonly names: string[];
}

/** Work labelled Missing, or marked and handed in late. */
export interface OwedWork {
  readonly id: AssessmentId;
  readonly title: string;
  readonly isMissing: boolean;
}

/** Every fact here is read as the report has it, so there is nothing to switch over to and back. */
export const asOfReport = <T>(_classId: ClassId, _report: number, read: () => T): T => read();

/** loading: the wording, or the class, isn't here yet. */
export const readFactsState = kept((classId: ClassId): 'loading' | 'failed' | 'here' => {
  if (readEngineState() !== 'here') return readEngineState();
  return readClassState(classId) === 'coming' ? 'loading' : 'here';
});

/** The student as the engine reads one. Undefined: not in the class. */
export function rowOf(classId: ClassId, studentId: StudentId) {
  const row = layer()
    .students.list(classId)
    .find(({ id }) => id === studentId);
  if (!row) return undefined;
  const { id, firstName, lastName, preferred, pronouns, designations } = row;
  const enrolledDate = joinedOn(classId, id);
  return { id, firstName, lastName, preferred, pronouns, designations: [...designations], enrolledDate };
}

export const picksOf = ({ habits, focus, record }: SavedComment, facts: Facts): CbPicks => ({
  habits: { ...habits },
  focus: focus || facts.focusId,
  habitChoice: record?.habit_choice,
});

const readFactsKept = kept((classId: ClassId, studentId: StudentId, report: string, _today: string): Facts | null => {
  const row = rowOf(classId, studentId);
  return row ? engine().CommentBank.facts(classId, row, `term-${report}`) : null;
});

/** Null when the student isn't in the class. */
export const readFacts = ({ classId, studentId, report }: CommentPlace): Facts | null =>
  readFactsKept(classId, studentId, String(report), readToday(classId));

/** The facts as the sentences read them. `facts` may name another skill or piece than the bank would pick. */
export const contextFor = (place: CommentPlace, facts: Facts, saved = readSavedComment(place)): Context =>
  engine().contextOf(facts, picksOf(saved, facts));

const namesOf = (row: { readonly firstName: string; readonly lastName: string; readonly preferred: string }) =>
  [row.firstName, row.lastName, row.preferred].filter(Boolean);

/** Every comment in the report, the student's own too. */
export const readClassComments = kept((classId: ClassId, report: string): readonly ClassmateComment[] =>
  layer()
    .students.list(classId)
    .flatMap(row => {
      const text = readSavedComment({ classId, studentId: row.id, report: Number(report) }).words;
      return text.trim() ? [{ sid: row.id, text, names: namesOf(row) }] : [];
    }),
);

/** The classmates' names, which no sentence kept for other students may hold. */
export const readOtherNames = (classId: ClassId, studentId: StudentId): string[] => [
  ...new Set(
    layer()
      .students.list(classId)
      .filter(({ id }) => id !== studentId)
      .flatMap(namesOf),
  ),
];

const NOTES = {
  ie: 'Insufficient Evidence',
  language_goals: 'Assessed on language goals',
  iep_goals: 'Assessed on IEP goals',
} as const;

/** The grade as the report has it: "B · 83%" over "21 of 31 handed in", or IE over "Insufficient Evidence". */
export function readHeadGrade({ classId, studentId, report }: CommentPlace, facts: Facts) {
  const grades = reportGrades(classId, report);
  const { basis } = layer().reports.read(classId, { student: studentId, report });
  const { handed, total } = facts.record;
  const counted = total ? `${handed} of ${total} handed in` : '';
  if (!grades) return { grade: NONE, note: counted };
  const { level, letter } = overallParts(grades, studentId, basis);
  const course = grades.course(studentId);
  const isPlain = basis !== 'grade' || grades.of.style !== 'letter';
  const own = letter && (isPlain ? letter.text : `${course.letter ?? ''} · ${course.percent ?? ''}%`);
  const held = !letter ? 'grade' : basis === 'grade' && course.letter === 'IE' ? 'ie' : basis;
  return {
    grade: [level?.text, own].filter(Boolean).join(' · ') || NONE,
    note: held === 'grade' ? counted : NOTES[held],
  };
}

/** "B 83%", what would be reported in place of IE. '' with no letter. */
export function readLetterInstead({ classId, studentId, report }: CommentPlace): string {
  const course = reportGrades(classId, report)?.course(studentId);
  return course?.letter && course.percent !== null ? `${course.letter} ${course.percent}%` : '';
}

const MARKS: ReadonlySet<string> = new Set(['level', 'points', 'complete', 'incomplete']);

/** The oldest first. */
export const readOwedWork = kept((classId: ClassId, studentId: StudentId, report: string): readonly OwedWork[] => {
  const grades = reportGrades(classId, Number(report));
  return (grades?.work ?? [])
    .flatMap(piece => {
      const status = grades?.mark(studentId, piece).status;
      const isMissing = status === 'missing';
      const isLate = status === 'late' && grades && MARKS.has(cellOf(grades, studentId, piece).kind);
      if (!isMissing && !isLate) return [];
      return { id: piece.id, title: layer().work.read(classId, piece.id)?.title ?? '', isMissing, day: piece.date };
    })
    .sort((one, other) => one.day.localeCompare(other.day) || one.title.localeCompare(other.title))
    .map(({ id, title, isMissing }) => ({ id, title, isMissing }));
});

/** A level as the class shows it. */
export function levelText(classId: ClassId, level: number): string {
  const grades = classGrades(classId);
  return grades ? textOfLevel(grades.of, level) : NONE;
}

/** "Proficient", in every class. */
export const levelName = (_classId: ClassId, level: number): string => wordOf(level);

/** From 1 to 4, for its colour. */
export const levelStep = (level: number): number => Math.max(1, levelRead(level));

/** How full a bar of it is, from 0 to 1. */
export const levelBar = (level: number): number => fillOf(level) / 100;

/** Each competency's folder, by its id. A class with no folders has none. */
export const readFolderOf = kept((classId: ClassId): Readonly<Record<string, string>> => {
  const { things } = layer();
  const names = new Map(things.list(classId, 'folder').map(({ id, name }) => [id, name]));
  return Object.fromEntries(
    things.list(classId, 'competency').flatMap(({ id, folder }) => {
      const name = folder && names.get(folder);
      return name === null || name === undefined ? [] : [[id, name]];
    }),
  );
});

export const readCourseName = (classId: ClassId): string =>
  layer().things.read(classId, 'class', classId)?.name || 'this class';

/** The next step two or more of the class share: "Explain why an event mattered." of 5 in 27. */
export const readSharedStep = kept((classId: ClassId, report: string) => {
  const students = layer()
    .students.list(classId)
    .flatMap(({ id }) => rowOf(classId, id) ?? []);
  const shared = engine().CommentBank.sharedNextStep(classId, { termId: `term-${report}`, students });
  if (!shared) return null;
  const text = shared.text.charAt(0).toUpperCase() + shared.text.slice(1).replace(/[.!?]*$/, '.');
  return { text, count: `${shared.count} of ${shared.total} students` };
});
