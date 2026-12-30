// What the gradebook has for one student's comment: grades from returned work only, for the year as of the report's last
// day. shared/calc.ts works out every figure and words it; nothing here or on the page does.
import { kept } from './changes.ts';
import { readClassState } from './classes.ts';
import { readToday } from './classObservations.ts';
import type { Context, Facts } from './commentEngine.ts';
import { engine, readEngineState } from './commentEngine.ts';
import type { CommentPlace, SavedComment } from './commentSaved.ts';
import { readSavedComment } from './commentSaved.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toClassId, toStudentId } from './ids.ts';
import './layer.ts';
import { fillOf } from '../layer/grades/scale.ts';
import {
  _assessmentDate,
  assessmentCellValue,
  assessmentInYearToDate,
  courseGradeMode,
  formatLevel,
  getCourseLetterData,
  levelWord,
  readAsOfTerm,
  REPORTING_BASIS_NOTE,
  roundLevel,
  studentGradeBadges,
} from '../shared/calc.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { getGroupedSections } from '../shared/data-learning-map.ts';
import { getStudents } from '../shared/data-roster.ts';
import { ReportScores } from '../shared/report-scores.ts';
import { COURSES } from '../shared/data.ts';

/** Reads as the report does: returned grades, as of its last day. The term in view is put back after. */
export function asOfReport<T>(classId: ClassId, report: number, read: () => T): T {
  const answers: T[] = [];
  ReportScores.withReportScores('questionnaire', () => {
    answers.push(readAsOfTerm(classId, report, read));
  });
  for (const answer of answers) return answer;
  throw new Error('The report was not read.');
}

/** loading: the wording, or which grades are returned, isn't known yet. Nothing is drawn from the unreturned ones. */
export const readFactsState = kept((classId: ClassId): 'loading' | 'failed' | 'here' => {
  if (readEngineState() !== 'here') return readEngineState();
  if (readClassState(classId) === 'coming') return 'loading';
  return ReportScores.ready(classId) ? 'here' : 'loading';
});

/** The student as the data layer has them. */
export const rowOf = (classId: ClassId, studentId: StudentId) =>
  listOf(getStudents(classId)).find(row => fieldsOf(row)['id'] === studentId);

export const picksOf = ({ habits, focus, record }: SavedComment, facts: Facts): CbPicks => ({
  habits: { ...habits },
  focus: focus || facts.focusId,
  habitChoice: record?.habit_choice,
});

const readFactsKept = kept((classId: ClassId, studentId: StudentId, report: string, _today: string): Facts | null => {
  const row = rowOf(classId, studentId);
  if (!row) return null;
  const id = { ...fieldsOf(row), id: studentId };
  return asOfReport(classId, Number(report), () => engine().CommentBank.facts(classId, id, `term-${report}`));
});

/** Null when the student isn't in the class. */
export const readFacts = ({ classId, studentId, report }: CommentPlace): Facts | null =>
  readFactsKept(classId, studentId, String(report), readToday(classId));

/** The facts as the sentences read them. `facts` may name another skill or piece than the bank would pick. */
export const contextFor = (place: CommentPlace, facts: Facts, saved = readSavedComment(place)): Context =>
  asOfReport(place.classId, place.report, () => engine().contextOf(facts, picksOf(saved, facts)));

/** A classmate's comment, with the names that may stand in it. */
export interface ClassmateComment {
  readonly sid: StudentId;
  readonly text: string;
  readonly names: string[];
}

/** Every comment in the report, the student's own too. */
export const readClassComments = kept((classId: ClassId, report: string): readonly ClassmateComment[] =>
  listOf(getStudents(classId)).flatMap(student => {
    const { id, firstName, lastName, preferred } = fieldsOf(student);
    const studentId = toStudentId(id);
    const text = readSavedComment({ classId, studentId, report: Number(report) }).words;
    const names = [firstName, lastName, preferred].map(textOf).filter(Boolean);
    return text.trim() ? [{ sid: studentId, text, names }] : [];
  }),
);

/** The classmates' names, which no sentence kept for other students may hold. */
export const readOtherNames = (classId: ClassId, studentId: StudentId): string[] => [
  ...new Set(
    listOf(getStudents(classId))
      .map(fieldsOf)
      .filter(({ id }) => id !== studentId)
      .flatMap(({ firstName, lastName, preferred }) => [firstName, lastName, preferred].map(textOf).filter(Boolean)),
  ),
];

/** The grade as the report has it: "B · 83%" over "21 of 31 handed in", or IE over "Insufficient Evidence". */
export function readHeadGrade({ classId, studentId, report }: CommentPlace, facts: Facts) {
  const badges = asOfReport(classId, report, () => fieldsOf(studentGradeBadges(classId, studentId, `term-${report}`)));
  const [level, letter] = [textOf(fieldsOf(badges['prof'])['text']), fieldsOf(badges['letter'])];
  const isIe = letter['grade'] === 'IE';
  const isPlain = letter['basis'] || courseGradeMode(classId) !== 'letter';
  const basis = textOf(letter['basis']) || (isIe ? 'ie' : '');
  const own = isPlain ? textOf(letter['text']) : `${textOf(letter['grade'])} · ${textOf(letter['pct'])}`;
  const notes: Readonly<Record<string, string>> = REPORTING_BASIS_NOTE;
  const { handed, total } = facts.record;
  return {
    grade: [level, badges['letter'] ? own : ''].filter(Boolean).join(' · ') || '—',
    note: notes[basis] ?? (total ? `${handed} of ${total} handed in` : ''),
  };
}

/** "B 83%", what would be reported in place of IE. '' with no letter. */
export function readLetterInstead({ classId, studentId, report }: CommentPlace): string {
  const { S, R } = asOfReport(classId, report, () => fieldsOf(getCourseLetterData(classId, studentId)));
  return S && R !== null ? `${textOf(S)} ${textOf(R)}%` : '';
}

/** Work labelled Missing, or marked and handed in late. */
export interface OwedWork {
  readonly id: AssessmentId;
  readonly title: string;
  readonly isMissing: boolean;
}

/** The oldest first. */
export const readOwedWork = kept((classId: ClassId, studentId: StudentId, report: string): readonly OwedWork[] =>
  asOfReport(classId, Number(report), () =>
    listOf(getAssignedAssessments(classId))
      .map(fieldsOf)
      .filter(piece => assessmentInYearToDate(classId, piece))
      .flatMap(piece => {
        const { status, late, kind } = assessmentCellValue(classId, studentId, piece);
        const isMissing = status === 'NS';
        if (!isMissing && !(late && ['level', 'points', 'complete'].includes(kind))) return [];
        return {
          id: toAssessmentId(piece['id']),
          title: textOf(piece['title']),
          isMissing,
          day: textOf(_assessmentDate(piece)),
        };
      })
      .sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title))
      .map(({ id, title, isMissing }) => ({ id, title, isMissing })),
  ),
);

/** A level as the class shows it. */
export const levelText = (classId: ClassId, level: number): string => formatLevel(classId, level);
/** "Proficient", in every class. */
export const levelName = (classId: ClassId, level: number): string => textOf(levelWord(classId, level));
/** From 1 to 4, for its colour. */
export const levelStep = (level: number): number => Math.max(1, Math.min(4, roundLevel(level)));
/** How full a bar of it is, from 0 to 1. */
export const levelBar = (level: number): number => fillOf(level) / 100;

/** Each competency's folder, by its id. A class with no folders has none. */
export const readFolderOf = kept((classId: ClassId): Readonly<Record<string, string>> => {
  const { groups } = getGroupedSections(classId);
  const pairs = listOf(groups).flatMap(each => {
    const { group, sections } = fieldsOf(each);
    return listOf(sections).map(section => [textOf(fieldsOf(section)['id']), textOf(fieldsOf(group)['name'])] as const);
  });
  return Object.fromEntries(pairs);
});

export const readCourseName = (classId: ClassId): string =>
  textOf(fieldsOf(fieldsOf(COURSES)[toClassId(classId)])['name']) || 'this class';

/** The next step two or more of the class share: "Explain why an event mattered." of 5 in 27. */
export const readSharedStep = kept((classId: ClassId, report: string) => {
  const termId = `term-${report}`;
  const students = [...listOf(getStudents(classId))];
  const shared = asOfReport(classId, Number(report), () =>
    engine().CommentBank.sharedNextStep(classId, { termId, students }),
  );
  if (!shared) return null;
  const text = shared.text.charAt(0).toUpperCase() + shared.text.slice(1).replace(/[.!?]*$/, '.');
  return { text, count: `${shared.count} of ${shared.total} students` };
});
