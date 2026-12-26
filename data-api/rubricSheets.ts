// What a printed rubric or score sheet shows (teacher/rubric-print.ts). It is handed to students, so in a class that holds
// grades it has returned grades only: every read runs in the reports' own set of scores (shared/report-scores.ts).
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RubricId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import {
  assessmentCellValue,
  courseGradeMode,
  formatPointsPercent,
  getAssessmentOverallScore,
  levelWord,
  pieceTotal,
  studentMarkText,
} from '../shared/calc.ts';
import {
  formatPoints,
  isCompletionScored,
  normalizeScoreMod,
  rubricCriterionScoreKeys,
  rubricScoreMod,
} from '../shared/constants.ts';
import { courseDisplayName } from '../shared/data-courses-terms.ts';
import { getStudents } from '../shared/data-roster.ts';
import { sortStudents } from '../shared/data-shape-upgrades.ts';
import { formatDate, printedStudentName } from '../shared/data-utilities.ts';
import { COURSES } from '../shared/data.ts';
import { ReportScores } from '../shared/report-scores.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { pieceOf } from './piece.ts';
import type { SheetRow, SheetRows, SheetRubric, ShownOn } from './rubricShown.ts';
import { bareRow, levelsOf, ownRubric, rowsOf, rubricOn, shapeOf } from './rubricShown.ts';

/** preferred: the Preferred Name. The last name always follows. */
export type NameOnSheet = 'preferred' | 'first';

/** The mark at the top right of a sheet, always as the class shows marks to a student. */
interface SheetMark {
  readonly text: string;
  /** What stands beside it. '' for nothing. */
  readonly word: string;
}

/** One student's sheet, or a blank one to write on. */
export interface Sheet {
  readonly key: string;
  /** '' on a blank one, which has a line for it. */
  readonly student: string;
  /** "Science 8 · Lab Report · Oct 10, 2026" */
  readonly about: string;
  /** Null for points, and Complete or Incomplete. */
  readonly rubric: SheetRubric | null;
  readonly rows: readonly SheetRow[];
  readonly mark: SheetMark | null;
  /** Missing, Excused or Late. '' for none. Late is not printed. */
  readonly status: string;
  readonly description: string;
  readonly feedback: string;
  readonly isScored: boolean;
}

/** Asks `read` in the set of scores a handout has. */
export const asHandout = <Args extends (string | readonly string[])[], T>(read: (...args: Args) => T) =>
  kept((...args: Args): T => {
    // Set before it is given back: the reports' own runner is not typed for the door.
    let answer: readonly T[] = [];
    ReportScores.withReportScores('handout', () => {
      answer = [read(...args)];
    });
    const [first] = answer;
    if (first === undefined) throw new Error('No sheet was read.');
    return first;
  });

interface Given {
  readonly level: number;
  readonly mod: number;
  readonly isMixed: boolean;
}

export const entriesOf = (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): readonly Fields[] =>
  listOf(ReportScores.entries(classId, studentId))
    .map(fieldsOf)
    .filter(entry => entry['assessmentId'] === assessmentId);

/** Competencies at one level give that level. Those that differ give the lowest, with no + or −. */
export function givenOn(row: Fields, entries: readonly Fields[]): Given {
  const found = listOf(rubricCriterionScoreKeys(row)).flatMap(id => {
    const entry = entries.find(({ tagId }) => tagId === id);
    const level = numberOf(entry?.['score']) ?? 0;
    return level > 0 ? { level, mod: rubricScoreMod(level, entry?.['mod']) } : [];
  });
  const [first] = found;
  if (!first) return { level: 0, mod: 0, isMixed: false };
  if (found.some(({ level }) => level !== first.level))
    return { level: Math.min(...found.map(({ level }) => level)), mod: 0, isMixed: true };
  return { ...first, mod: found.every(({ mod }) => mod === first.mod) ? first.mod : 0, isMixed: false };
}

const plusMinus = (mod: number): string => (mod > 0 ? '+' : mod < 0 ? '−' : '');

interface Whose {
  readonly studentId: StudentId;
  readonly assessmentId: AssessmentId;
}

/** On pair or group work, a student's own line follows the group's comment. */
function commentsOn(classId: ClassId, { studentId, assessmentId }: Whose, rows: SheetRows, row: Fields) {
  const criterion = { id: textOf(row['id']), tagIds: listOf(row['tagIds']).map(textOf) };
  if (rows === 'overall') return { comment: '', beyond: '' };
  if (rows === 'competencies')
    return { comment: textOf(ReportScores.getTagComment(classId, studentId, assessmentId, criterion.id)), beyond: '' };
  const said = [
    ReportScores.getRubricCriterionComment(classId, studentId, assessmentId, criterion),
    ReportScores.getRubricCriterionOwn(classId, studentId, assessmentId, criterion),
  ];
  return {
    comment: said.map(textOf).filter(Boolean).join(' '),
    beyond: textOf(ReportScores.getRubricCriterionBeyond(classId, studentId, assessmentId, criterion)),
  };
}

/** Everything a rubric sheet is made of, as it was worked out: the printed mark's fingerprint needs it (rubricPrints.ts). */
export interface Worked {
  readonly rows: readonly (Given & { readonly row: SheetRow })[];
  /** The work's own level. Null for none. */
  readonly value: number | null;
  readonly ticked: readonly string[];
  readonly feedback: string;
  readonly status: string;
}

function workedOut(about: ShownOn, whose: Whose): Worked {
  const { classId, rubric, levels } = about;
  const { studentId, assessmentId } = whose;
  const entries = entriesOf(classId, studentId, assessmentId);
  const ticked = listOf(ReportScores.getRubricCheckIds(classId, studentId, assessmentId)).map(textOf);
  const rows = listOf(rubric['criteria']).map(each => {
    const row = fieldsOf(each);
    const given = givenOn(row, entries);
    const isOwn = RubricScale.has(rubric);
    const key = given.level && isOwn ? RubricScale.fromStored(rubric, given.level, given.mod) : given.level;
    const level = levels.find(at => at.key === key);
    const sign = isOwn ? '' : plusMinus(normalizeScoreMod(given.level, given.mod));
    return {
      ...given,
      row: {
        ...bareRow(about, row, ticked),
        ...commentsOn(classId, whose, rowsOf(rubric), row),
        key,
        given: level ? [isOwn ? RubricScale.label(rubric, key) : level.name, sign].filter(Boolean).join(' ') : '',
        mark: key ? `✓${sign}` : '',
      },
    };
  });
  const isScored = rows.some(({ level }) => level > 0);
  const value = isScored ? numberOf(getAssessmentOverallScore(classId, studentId, assessmentId)) : null;
  return {
    rows,
    value: value && value > 0 ? value : null,
    ticked,
    feedback: feedbackOf(entries),
    status: statusOf(classId, whose),
  };
}

/** The Overall Comment, a line for each paragraph. */
const feedbackOf = (entries: readonly Fields[]): string =>
  textOf(entries.find(({ note }) => note)?.['note'])
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .join('\n');

const STATUSES: Fields = { NS: 'Missing', EXC: 'Excused', LATE: 'Late' };
const statusOf = (classId: ClassId, { studentId, assessmentId }: Whose): string =>
  textOf(STATUSES[textOf(ReportScores.getAssignmentStatus(classId, studentId, assessmentId))]);

/** The rubric's rows as one student has them. Null for work with no levels. */
export function readWorked(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): Worked | null {
  const rubric = rubricOn(classId, pieceOf(classId, assessmentId));
  if (!rubric) return null;
  const about = { classId, rubric, levels: levelsOf(classId, rubric) };
  return workedOut(about, { studentId, assessmentId });
}

/** As the gradebook's box shows it in a Letter class, and as a proficiency everywhere else: never a number out of 4. A
    rubric with its own levels and one row puts its own first. */
function rubricMark(
  { classId, rubric }: ShownOn,
  { value, rows }: Worked,
  piece: Fields,
  studentId: StudentId,
): SheetMark | null {
  if (value === null) return null;
  const { text, percentText } = fieldsOf(assessmentCellValue(classId, studentId, piece));
  const isLetter = courseGradeMode(classId) === 'letter';
  const mark = isLetter
    ? { text: textOf(text), word: textOf(levelWord(classId, value)) }
    : { text: textOf(studentMarkText(classId, value, textOf(percentText))), word: '' };
  const [only] = rows;
  const isOwn = rows.length === 1 && RubricScale.has(rubric) && only !== undefined && only.row.key > 0;
  return isOwn && mark.text ? { text: only.row.given, word: mark.text } : mark;
}

function scoreMark(classId: ClassId, piece: Fields, { studentId, assessmentId }: Whose): SheetMark | null {
  if (isCompletionScored(piece)) {
    const mark: unknown = ReportScores.getCompletionMark(classId, studentId, assessmentId);
    return mark ? { text: mark === 'complete' ? 'Complete' : 'Incomplete', word: '' } : null;
  }
  const points = numberOf(ReportScores.getPointsScore(classId, studentId, assessmentId));
  if (points === null) return null;
  const most = numberOf(pieceTotal(piece)) ?? 0;
  if (most <= 0) return { text: textOf(formatPoints(points)), word: '' };
  return {
    text: `${textOf(formatPoints(points))} / ${textOf(formatPoints(most))}`,
    word: textOf(formatPointsPercent(points, most)),
  };
}

export const dateOf = (piece: Fields | null): string => textOf(piece && formatDate(textOf(piece['date'])));

const aboutLine = (classId: ClassId, piece: Fields | null): string =>
  [courseDisplayName(fieldsOf(COURSES)[classId] ?? {}), textOf(piece?.['title']), dateOf(piece)]
    .map(textOf)
    .filter(Boolean)
    .join(' · ');

export const roster = (classId: ClassId): readonly Fields[] =>
  listOf(sortStudents([...listOf(getStudents(classId))], 'lastName')).map(fieldsOf);

function sheetOf(classId: ClassId, assessmentId: AssessmentId, student: Fields, name: string): Sheet | null {
  const piece = pieceOf(classId, assessmentId);
  if (!piece) return null;
  const whose = { studentId: toStudentId(student['id']), assessmentId };
  const top = {
    key: whose.studentId,
    student: textOf(printedStudentName(student, name)),
    about: aboutLine(classId, piece),
    description: textOf(piece['description']).trim(),
  };
  const rubric = rubricOn(classId, pieceOf(classId, assessmentId));
  if (!rubric) {
    const mark = scoreMark(classId, piece, whose);
    const feedback = feedbackOf(entriesOf(classId, whose.studentId, assessmentId));
    const status = statusOf(classId, whose);
    return { ...top, rubric: null, rows: [], mark, status, feedback, isScored: mark !== null };
  }
  const shape = shapeOf(classId, rubric);
  const about = { classId, rubric, levels: shape.levels };
  const worked = workedOut(about, whose);
  return {
    ...top,
    rubric: shape,
    rows: worked.rows.map(({ row }) => row),
    mark: rubricMark(about, worked, piece, whose.studentId),
    status: worked.status,
    feedback: worked.feedback,
    isScored: worked.rows.some(({ level }) => level > 0),
  };
}

/** Each student's sheet, by last name. `name` is preferred or first. */
export const readSheets = asHandout(
  (
    classId: ClassId,
    assessmentId: AssessmentId,
    studentIds: readonly StudentId[],
    name: NameOnSheet,
  ): readonly Sheet[] => {
    return roster(classId)
      .filter(({ id }) => studentIds.includes(toStudentId(id)))
      .flatMap(student => sheetOf(classId, assessmentId, student, name) ?? []);
  },
);

function blankOf(classId: ClassId, rubric: Fields | null, piece: Fields | null): Sheet | null {
  if (!rubric) return null;
  const shape = shapeOf(classId, rubric);
  const on = { classId, rubric, levels: shape.levels };
  return {
    key: 'blank',
    student: '',
    about: aboutLine(classId, piece),
    rubric: shape,
    rows: listOf(rubric['criteria']).map(row => bareRow(on, fieldsOf(row), [])),
    mark: null,
    status: '',
    description: textOf(piece?.['description']).trim(),
    feedback: '',
    isScored: false,
  };
}

/** The work's rubric with a line for a name and nothing marked. */
export const readBlankSheet = kept((classId: ClassId, assessmentId: AssessmentId): Sheet | null => {
  const piece = pieceOf(classId, assessmentId);
  return blankOf(classId, rubricOn(classId, piece), piece);
});

/** The same for a rubric by itself. */
export const readBlankRubric = kept((classId: ClassId, rubricId: RubricId): Sheet | null =>
  blankOf(classId, ownRubric(classId, rubricId), null),
);
