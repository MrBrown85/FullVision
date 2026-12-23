// What a teacher picks for the parts of a report that say grades. Which rows are left off is by id, never by a printed name.
import type { AssessmentId, CompetencyId, FolderId } from '../../../data-api/ids.ts';

type PrintedName = 'preferred' | 'first';
/** As Graded, Each Folder or Each Competency. */
type CompetencyRows = 'as graded' | 'folders' | 'competencies';
type CompetencyOrder = 'curriculum' | 'lowest first';
/** By Competency isn't here yet: a piece's mark on one is worked out outside calc.ts (data-api/reportCard.ts). */
type AssessmentGrouping = 'list' | 'category' | 'month';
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
  /** A Both class's percent beside each word. */
  readonly percent: boolean;
  readonly leftOff: readonly CompetencyId[];
  /** Folders on one row. One printed as a heading goes when its rows do. */
  readonly foldersLeftOff: readonly FolderId[];
}

export interface AssessmentChoices {
  readonly organize: AssessmentGrouping;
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
    leftOff: [],
    foldersLeftOff: [],
  },
  assessments: {
    organize: 'list',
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
    categoryGrades: true,
    leftOff: [],
  },
});
