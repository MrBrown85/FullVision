// What a teacher picks for the parts of a report that say grades. Which rows are left off is by id, never by a printed name.
import type { AssessmentId, CompetencyId, FolderId, StudentId } from '../../../data-api/ids.ts';
import type { ReportCard } from '../../../data-api/reportCard.ts';
import type { SavedSetup } from '../../../data-api/reportSetup.ts';
import { chosen, isChosen, isPartOn, rowsOff } from './setup.ts';

type PrintedName = 'preferred' | 'first';
/** As Graded, Each Folder or Each Competency. */
type CompetencyRows = 'as graded' | 'folders' | 'competencies';
type CompetencyOrder = 'curriculum' | 'lowest first';
type AssessmentGrouping = 'list' | 'category' | 'month' | 'competency';
type AssessmentOrder = 'oldest' | 'newest';
type AssessmentRange = 'year' | 'term' | 'last 10';

export interface LetterheadChoices {
  readonly school: boolean;
  readonly teacher: boolean;
  readonly termDates: boolean;
  readonly studentNumber: boolean;
  readonly name: PrintedName;
  readonly studentPageCode: boolean;
}

export interface CompetencyChoices {
  readonly rows: CompetencyRows;
  readonly order: CompetencyOrder;
  readonly withNoEvidence: boolean;
  /** Off when the report has a Course Grade line, which says the same. */
  readonly overall: boolean;
  /** A Both class's percent beside each word. A Letter class's, which prints without it only beside its word. */
  readonly percent: boolean;
  /** A Letter class's Proficiency Word, beside each percent. */
  readonly word: boolean;
  /** The Change column. */
  readonly change: boolean;
  /** How many pieces of work each rests on. */
  readonly pieces: boolean;
  /** Strongest Now and Next Focus, under the table. */
  readonly lines: boolean;
  readonly leftOff: readonly CompetencyId[];
  /** Folders on one row. One printed as a heading goes when its rows do. */
  readonly foldersLeftOff: readonly FolderId[];
}

export interface AssessmentChoices {
  readonly organize: AssessmentGrouping;
  /** How many pieces each competency lists. */
  readonly perCompetency: number;
  readonly order: AssessmentOrder;
  readonly range: AssessmentRange;
  readonly notYetAssessed: boolean;
  readonly onlyMissing: boolean;
  readonly twoColumns: boolean;
  readonly numbers: boolean;
  readonly date: boolean;
  readonly category: boolean;
  /** Score and Out Of, a Letter class's. */
  readonly score: boolean;
  readonly percent: boolean;
  /** A Letter class's Proficiency Word, in one column. */
  readonly word: boolean;
  readonly categoryGrades: boolean;
  /** Only Missing Work lists these too, so a missing piece can't be hidden. */
  readonly leftOff: readonly AssessmentId[];
}

export interface ReportChoices {
  readonly letterhead: LetterheadChoices;
  readonly competencies: CompetencyChoices;
  readonly assessments: AssessmentChoices;
}

/** Each part as it starts. */
export const firstReportChoices = (): ReportChoices => ({
  letterhead: {
    school: true,
    teacher: true,
    termDates: true,
    studentNumber: true,
    name: 'preferred',
    studentPageCode: false,
  },
  competencies: {
    rows: 'as graded',
    order: 'curriculum',
    withNoEvidence: true,
    overall: true,
    percent: true,
    word: false,
    change: true,
    pieces: true,
    lines: true,
    leftOff: [],
    foldersLeftOff: [],
  },
  assessments: {
    organize: 'list',
    perCompetency: 5,
    order: 'oldest',
    range: 'year',
    notYetAssessed: true,
    onlyMissing: false,
    twoColumns: false,
    numbers: false,
    date: true,
    category: true,
    score: true,
    percent: true,
    word: false,
    categoryGrades: true,
    leftOff: [],
  },
});

type Asked = readonly [setup: SavedSetup, card: ReportCard, studentId: StudentId];

const letterheadOf = (setup: SavedSetup): LetterheadChoices => ({
  school: isChosen(setup, 'header', 'school'),
  teacher: isChosen(setup, 'header', 'teacher'),
  termDates: isChosen(setup, 'header', 'dates'),
  studentNumber: isChosen(setup, 'header', 'studentNumber'),
  name: chosen(setup, 'header', 'name') === 'first' ? 'first' : 'preferred',
  studentPageCode: isChosen(setup, 'header', 'studentPage'),
});

function competenciesChosen(...[setup, card, studentId]: Asked): CompetencyChoices {
  const isShown = (option: string) => isChosen(setup, 'proficiency', option);
  const rows = chosen(setup, 'proficiency', 'rows');
  const leftOff = <T extends { readonly id: string; readonly name: string }>(all: readonly T[]): readonly T['id'][] => {
    const { byClass, byStudent } = rowsOff(setup, 'proficiency', all, studentId);
    const off = [...byClass, ...byStudent].map(({ id }) => id);
    return all.filter(({ id }) => off.includes(id)).map(({ id }) => id);
  };
  return {
    rows: rows === 'group' ? 'folders' : rows === 'each' ? 'competencies' : 'as graded',
    order: chosen(setup, 'proficiency', 'order') === 'lowest' ? 'lowest first' : 'curriculum',
    withNoEvidence: chosen(setup, 'proficiency', 'noEvidence') !== 'hide',
    overall: isShown('overall') && !isPartOn(setup, 'course-grade', studentId),
    percent: isShown('score'),
    word: isShown('word'),
    change: isShown('change'),
    pieces: isShown('assessed'),
    lines: isShown('facts'),
    leftOff: leftOff([...card.folders.flatMap(({ competencies }) => competencies), ...card.loose]),
    foldersLeftOff: leftOff(card.folders),
  };
}

function assessmentsChosen(...[setup, card, studentId]: Asked): AssessmentChoices {
  const isOn = (option: string) => isChosen(setup, 'assessments', option);
  const organize = chosen(setup, 'assessments', 'organize');
  const range = chosen(setup, 'assessments', 'range');
  const work = card.work.map(({ id }) => ({ id, name: id }));
  const { byClass, byStudent } = rowsOff(setup, 'assessments', work, studentId);
  const off = [...byClass, ...byStudent].map(({ id }) => id);
  return {
    organize: organize === 'category' || organize === 'month' || organize === 'competency' ? organize : 'list',
    perCompetency: Number(chosen(setup, 'assessments', 'per')) || 5,
    order: chosen(setup, 'assessments', 'order') === 'newest' ? 'newest' : 'oldest',
    range: range === 'term' ? 'term' : range === 'last10' ? 'last 10' : 'year',
    notYetAssessed: isOn('ungraded'),
    onlyMissing: isOn('missingOnly'),
    twoColumns: chosen(setup, 'assessments', 'columns') === 'two',
    numbers: isOn('numbers'),
    date: isOn('date'),
    category: isOn('category'),
    score: isOn('score'),
    percent: isOn('percent'),
    word: isOn('word'),
    categoryGrades: isOn('catGrade'),
    leftOff: work.filter(({ id }) => off.includes(id)).map(({ id }) => id),
  };
}

/** Where each choice of the class's setup stands, with the rows left off this student's report. */
export const choicesOf = (...asked: Asked): ReportChoices => ({
  letterhead: letterheadOf(asked[0]),
  competencies: competenciesChosen(...asked),
  assessments: assessmentsChosen(...asked),
});
