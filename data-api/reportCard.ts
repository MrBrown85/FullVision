// What a student's printed report says of their grades, as of the report's last day and from returned grades only. Every
// figure and grade word is shared/calc.ts's, and a family reads all of it, so nothing private is here: that a level was
// changed by hand, and why, is left out. features/print-reports/model/ puts it in rows.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { GradingStyle, Term } from './classes.ts';
import { readClassState, readTerms } from './classes.ts';
import { readToday } from './classObservations.ts';
import type { AssessmentId, CategoryId, ClassId, CompetencyId, FolderId, StudentId } from './ids.ts';
import { studentIdNow, toAssessmentId, toCategoryId, toCompetencyId, toFolderId } from './ids.ts';
import './layer.ts';
import {
  anyLevelWord,
  _assessmentDate,
  assessmentCellValue,
  assessmentGroupGrade,
  assessmentInTermWindow,
  assessmentInYearToDate,
  courseGradeMode,
  folderCountsAsOne,
  getGroupProficiency,
  getOverallProficiency,
  getSectionProficiency,
  levelFigure,
  nearestScoreLevelName,
  readAsOfTerm,
  roundLevel,
  studentGradeText,
  studentGroupGradeText,
  studentLevelText,
  studentPointsReading,
} from '../shared/calc.ts';
import { isDibelsScored } from '../shared/constants.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { categoryCalcMode, getCategories } from '../shared/data-categories.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { getGroupedSections } from '../shared/data-learning-map.ts';
import { getStudents } from '../shared/data-roster.ts';
import { printedStudentName } from '../shared/data-utilities.ts';
import { ReportScores } from '../shared/report-scores.ts';
import { headerOf } from './printGrades.ts';
import type { CompetencyWork, Earlier, ReportFocus, Standings } from './reportStandings.ts';
import { rankedWork, standingsOf, wordOf } from './reportStandings.ts';

interface ReportHeader {
  /** '' unless the class's terms are that school's own. */
  readonly school: string;
  readonly className: string;
  /** "Block A". */
  readonly block: string;
  readonly teacher: string;
  readonly preferredName: string;
  readonly firstName: string;
  /** Without the last name, for a line said to or of the student: "Ava". */
  readonly calledPreferred: string;
  readonly calledFirst: string;
  readonly studentNumber: string;
  /** The report's own term. Null in a class with none. */
  readonly term: Term | null;
  readonly hasStudentPage: boolean;
}

/** A level as the class prints it. */
interface ReportLevel extends Earlier {
  readonly name: string;
  /** "Proficient", "Proficient · 80%" or "80%". '' with no evidence. */
  readonly now: string;
  /** `now` as its word alone. A Letter class prints it only with its Proficiency Word on. */
  readonly word: string;
  /** For Lowest First, never to print: it goes by what is printed, so a word's is the whole level. Null with no evidence. */
  readonly sortsBy: number | null;
  /** For naming the highest and lowest, never to print: the level itself where a percent prints, else as `sortsBy`. */
  readonly ranksBy: number | null;
}

export interface ReportCompetency extends ReportLevel, CompetencyWork {
  readonly id: CompetencyId;
  /** Its first I Can statement, '' for none. */
  readonly iCan: string;
}

export interface ReportFolder extends ReportLevel {
  readonly id: FolderId;
  /** The grade counts it as one competency. */
  readonly countsAsOne: boolean;
  readonly competencies: readonly ReportCompetency[];
}

interface ReportCategory {
  readonly id: CategoryId;
  readonly name: string;
  readonly weight: number;
  /** For the year so far, whatever the report lists. '' when the student has none. */
  readonly grade: string;
}

export type ReportWorkStatus = 'missing' | 'excused';

/** What a line says of a piece besides its mark. */
export interface NamedWork {
  readonly id: AssessmentId;
  readonly title: string;
  /** YYYY-MM-DD, '' when undated. */
  readonly day: string;
  readonly isThisTerm: boolean;
}

export interface ReportWork extends NamedWork {
  readonly categoryId: CategoryId | null;
  /** False for work with no mark yet. */
  readonly isAssessed: boolean;
  readonly status: ReportWorkStatus | null;
  readonly isLate: boolean;
  /** "Developing +", "17", "Complete", or in a Letter class a level's "3.2". */
  readonly score: string;
  /** "20". A Letter class's level is out of "4". */
  readonly outOf: string;
  /** '' in a Proficiency class, which prints none. */
  readonly percent: string;
  /** "Proficient": a Letter class's Proficiency Word, for a level or points. '' in any other. */
  readonly word: string;
}

export interface ReportCard {
  readonly gradingStyle: GradingStyle;
  readonly header: ReportHeader;
  /** "Proficient", "B 82%" or "Proficient · B 82%", with IE or No Letter Grade where this report says so. '' for none. */
  readonly courseGrade: string;
  /** The competencies table's own Overall: its competencies together in a Proficiency class, the course grade in any other. */
  readonly overall: string;
  readonly overallBefore: Earlier;
  /** What the earlier level is from: "Report 1", or "Start of Term". */
  readonly beforeTitle: string;
  /** Null when no competency has a level. */
  readonly focus: ReportFocus | null;
  /** The work with a level, in the order Strongest Now names it, and the order Next Focus does. */
  readonly bestFirst: readonly AssessmentId[];
  readonly lowestFirst: readonly AssessmentId[];
  /** Only those with work so far, in the class's order. */
  readonly categories: readonly ReportCategory[];
  /** Only folders with something in them. */
  readonly folders: readonly ReportFolder[];
  /** The competencies in no folder. */
  readonly loose: readonly ReportCompetency[];
  /** Oldest first, undated before it. Work not marked and not yet due is left out. */
  readonly work: readonly ReportWork[];
  /** The DIBELS benchmarks, which only Progress in One Area and Next Steps name, beside the competencies they score. */
  readonly benchmarks: readonly NamedWork[];
  /** The day it is read, where the class is. */
  readonly today: string;
}

/** The class's own (`ClassState`, data-api/classes.ts), or why it has no such report. not found: no such student, said only once the class is known. */
export type ReportCardState = 'coming' | 'here' | 'unchecked' | 'offline' | 'failed' | 'not found';

export interface ReportCardRead {
  readonly state: ReportCardState;
  /** Here whenever the class's grades are, the copy saved on this device included, as today. Null in any other, so nothing
   * can be printed of a class that hasn't loaded. */
  readonly card: ReportCard | null;
}

type Fields = Readonly<Record<string, unknown>>;

const studentOf = (classId: ClassId, studentId: StudentId): Fields | undefined =>
  listOf(getStudents(classId))
    .map(fieldsOf)
    .find(row => row['id'] === studentId);

/** `holds`: whether there is a card to read. */
function stateOf(classId: ClassId, studentId: StudentId): { state: ReportCardState; holds: 'card' | 'nothing' } {
  const state = readClassState(classId);
  if (state === 'coming') return { state, holds: 'nothing' };
  if (!studentOf(classId, studentId)) {
    // A failed load leaves an empty class, and a copy still being checked may be missing a student just added.
    return { state: state === 'here' || state === 'offline' ? 'not found' : state, holds: 'nothing' };
  }
  // Which grades are drafts comes after the grades themselves.
  return ReportScores.ready(classId) ? { state, holds: 'card' } : { state: 'coming', holds: 'nothing' };
}

function reportHeader(classId: ClassId, student: Fields, report: string): ReportHeader {
  return {
    ...headerOf(classId),
    preferredName: printedStudentName(student),
    firstName: printedStudentName(student, 'first'),
    calledPreferred: textOf(student['preferred'] || student['firstName']),
    calledFirst: textOf(student['firstName'] || student['preferred']),
    studentNumber: textOf(student['studentNumber']),
    term: readTerms(classId).find(({ number }) => number === Number(report)) ?? null,
    hasStudentPage: getReturnSettings(classId).student_page,
  };
}

function competenciesOf(
  classId: ClassId,
  studentId: StudentId,
  standings: Standings,
): Pick<ReportCard, 'folders' | 'loose'> {
  const style = courseGradeMode(classId);
  const levelOf = (name: unknown, level: number) => ({
    name: textOf(name),
    now: textOf(studentLevelText(classId, level, '')),
    word: wordOf(classId, level),
    sortsBy: level > 0 ? (style === 'letter' ? level : roundLevel(level)) : null,
    ranksBy: level > 0 ? (style === 'proficiency' ? roundLevel(level) : level) : null,
  });
  const competencyOf = (row: unknown): ReportCompetency => {
    const section = fieldsOf(row);
    const { id, name, tags } = section;
    const label = textOf(fieldsOf(listOf(tags)[0])['label']);
    const [iCan] = listOf(tags).flatMap(tag => listOf(fieldsOf(tag)['i_can_statements']));
    return {
      id: toCompetencyId(id),
      ...levelOf(label || name, getSectionProficiency(classId, studentId, textOf(id))),
      ...standings.of(section),
      iCan: textOf(iCan).trim(),
    };
  };
  const { groups, ungrouped } = fieldsOf(getGroupedSections(classId));
  const folders = listOf(groups).map(row => {
    const { group, sections } = fieldsOf(row);
    const { id, name } = fieldsOf(group);
    const level = getGroupProficiency(classId, studentId, textOf(id));
    return {
      id: toFolderId(id),
      ...levelOf(name, level),
      ...standings.together(listOf(sections).map(fieldsOf), level),
      countsAsOne: folderCountsAsOne(classId, textOf(id)),
      competencies: listOf(sections).map(competencyOf),
    };
  });
  return { folders: folders.filter(f => f.competencies.length), loose: listOf(ungrouped).map(competencyOf) };
}

const categoryOf = (piece: Fields): string => textOf(piece['categoryId'] || piece['category_id']);

function categoriesOf(classId: ClassId, studentId: StudentId, pieces: readonly Fields[]): readonly ReportCategory[] {
  return listOf(getCategories(classId)).flatMap(row => {
    const category = fieldsOf(row);
    const id = toCategoryId(category['id']);
    const work = pieces.filter(piece => categoryOf(piece) === id);
    if (!work.length) return [];
    const grade = assessmentGroupGrade(classId, studentId, work, categoryCalcMode(category));
    const weight = numberOf(category['weight']) ?? 0;
    return [{ id, name: textOf(category['name']), weight, grade: studentGroupGradeText(classId, grade) }];
  });
}

type Mark = Pick<ReportWork, 'score' | 'outOf' | 'percent' | 'word'>;
const NO_MARK: Mark = { score: '', outOf: '', percent: '', word: '' };

function markOf(classId: ClassId, studentId: StudentId, piece: Fields, cell: Fields): Mark {
  const style = courseGradeMode(classId);
  const value = numberOf(cell['value']) ?? 0;
  if (cell['kind'] === 'complete')
    return { ...NO_MARK, score: cell['mark'] === 'complete' ? 'Complete' : 'Incomplete' };
  if (cell['kind'] === 'points') {
    const own = numberOf(cell['outOf']); // a total of the student's own
    const { score, outOf, percent } = fieldsOf(studentPointsReading(classId, studentId, piece, value, own));
    return {
      score: textOf(score),
      outOf: textOf(outOf),
      percent: style === 'proficiency' ? '' : textOf(percent),
      word: style === 'letter' ? textOf(anyLevelWord(numberOf(cell['level']) ?? 0)) : '',
    };
  }
  if (cell['kind'] !== 'level') return NO_MARK;
  if (style === 'letter')
    return {
      score: levelFigure(value),
      outOf: '4',
      percent: textOf(cell['percentText']),
      word: textOf(anyLevelWord(value)),
    };
  return {
    score: textOf(nearestScoreLevelName(value)),
    outOf: '',
    percent: style === 'both' ? textOf(cell['percentText']) : '',
    word: '',
  };
}

const nameOf = (classId: ClassId, piece: Fields): NamedWork => ({
  id: toAssessmentId(piece['id']),
  title: textOf(piece['title']),
  day: textOf(_assessmentDate(piece)),
  isThisTerm: assessmentInTermWindow(classId, piece),
});

function workOf(classId: ClassId, studentId: StudentId, pieces: readonly Fields[], today: string) {
  const work = pieces.map((piece): ReportWork => {
    const cell = fieldsOf(assessmentCellValue(classId, studentId, piece));
    const category = categoryOf(piece);
    const status = cell['kind'] === 'status' ? (cell['status'] === 'EXC' ? 'excused' : 'missing') : null;
    const isUnmarked = cell['kind'] === 'none' || (cell['kind'] === 'level' && !((numberOf(cell['value']) ?? 0) > 0));
    return {
      ...nameOf(classId, piece),
      categoryId: category ? toCategoryId(category) : null,
      isAssessed: !isUnmarked,
      status,
      isLate: cell['late'] === true,
      ...(isUnmarked ? NO_MARK : markOf(classId, studentId, piece, cell)),
    };
  });
  return work
    .filter(({ isAssessed, day }) => isAssessed || day <= today)
    .sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title));
}

function cardOf(classId: ClassId, studentId: StudentId, report: string, today: string): ReportCard {
  const pieces = listOf(getAssignedAssessments(classId))
    .map(fieldsOf)
    .filter(piece => assessmentInYearToDate(classId, piece));
  const gradingStyle = courseGradeMode(classId);
  const courseGrade = textOf(studentGradeText(classId, studentId, `term-${report}`).text);
  const isWords = gradingStyle === 'proficiency';
  const standings = standingsOf(classId, studentId, Number(report));
  const work = pieces.filter(piece => !isDibelsScored(piece));
  return {
    gradingStyle,
    header: reportHeader(classId, studentOf(classId, studentId) ?? {}, report),
    courseGrade,
    overall: isWords ? textOf(studentLevelText(classId, getOverallProficiency(classId, studentId), '')) : courseGrade,
    overallBefore: standings.overall,
    beforeTitle: standings.beforeTitle,
    focus: standings.focus,
    bestFirst: rankedWork(classId, studentId, work, 'best'),
    lowestFirst: rankedWork(classId, studentId, work, 'lowest'),
    categories: categoriesOf(classId, studentId, pieces),
    ...competenciesOf(classId, studentId, standings),
    work: workOf(classId, studentId, work, today),
    benchmarks: pieces.filter(isDibelsScored).map(piece => nameOf(classId, piece)),
    today,
  };
}

/** From returned grades only, as of the report's last day; the term in view is left as it was. Nothing in it may be a kept
 * read of a grade: that answer is for the year so far, drafts and all. */
function returnedCard(classId: ClassId, studentId: StudentId, report: string, today: string): ReportCard | null {
  let card: ReportCard | null = null;
  ReportScores.withReportScores('progress', () => {
    readAsOfTerm(classId, Number(report), () => {
      card = cardOf(classId, studentId, report, today);
    });
  });
  return card;
}

/** `today`: work falls due, and IE turns to F, at midnight with nothing saved. */
const readKept = kept(
  (
    classId: ClassId,
    studentId: StudentId,
    report: string,
    state: ReportCardState,
    holds: 'card' | 'nothing',
    today: string,
  ): ReportCardRead => ({ state, card: holds === 'card' ? returnedCard(classId, studentId, report, today) : null }),
);

/** `report`: its number, the same as its term's. A class with no terms reads the year so far. A student just added may be
 * asked for by the id they had first. */
export function readReportCard(classId: ClassId, studentId: StudentId, report: number): ReportCardRead {
  const id = studentIdNow(studentId);
  const { state, holds } = stateOf(classId, id);
  return readKept(classId, id, String(report), state, holds, readToday(classId));
}
