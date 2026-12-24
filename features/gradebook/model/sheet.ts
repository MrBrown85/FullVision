// The whole Gradebook in one read, for a screen that can't ask cell by cell: the Mac and iPad app, where every ask
// crosses to another engine. Which rows and columns there are, and every word, is the page's own rules; the door gives the
// rest. The web page reads the same things a cell at a time (web/useGradebook.ts).
import type { Assessment, Category } from '../../../data-api/assessments.ts';
import { readAssessments, readCategories } from '../../../data-api/assessments.ts';
import { readClassProblem, readClassState, readTermShown, showTerm } from '../../../data-api/classes.ts';
import type { Column } from '../../../data-api/columns.ts';
import { readColumns } from '../../../data-api/columns.ts';
import type { RubricColumns } from '../../../data-api/gradebook.ts';
import { readNewestFirst, readRubricColumns } from '../../../data-api/gradebook.ts';
import type { CellShown, Shown } from '../../../data-api/grades.ts';
import { readCellShown } from '../../../data-api/grades.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Overall } from '../../../data-api/overall.ts';
import { readClassAverage, readClassOverall, readOverall, readRowAverage } from '../../../data-api/overall.ts';
import { readToReturn } from '../../../data-api/returns.ts';
import type { PointsShown, RowShown } from '../../../data-api/rowGrades.ts';
import { readPointsShown, readRowShown } from '../../../data-api/rowGrades.ts';
import { canTryAgain } from '../../../data-api/saving.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { CellWaiting } from '../../../data-api/waiting.ts';
import { readCellWaiting, readWaiting, takesRevisions } from '../../../data-api/waiting.ts';
import { averageLines } from './averageLines.ts';
import { cellSpoken, cellTip } from './cellWords.ts';
import { headingBadges, NEEDS_CATEGORY, NEEDS_CATEGORY_TIP, titleLine } from './columnTitle.ts';
import type { EmptyPage } from './emptyPage.ts';
import { emptyPage } from './emptyPage.ts';
import type { Filters } from './filters.ts';
import { filteredWork, NO_FILTERS, shownAssessments, shownStudents } from './filters.ts';
import type { GridColumn, Group, View } from './gridColumns.ts';
import { competencyGroups, longReadings, scoreColumns } from './gridColumns.ts';
import type { KeyEntry } from './key.ts';
import { keyEntries } from './key.ts';
import type { RowOrder, SortButton } from './rowOrder.ts';
import { FIRST_ORDER, inOrder, nextNameOrder, nextOverallOrder, overallTip, studentButton } from './rowOrder.ts';
import { rowSpoken, rowTip } from './rowWords.ts';
import { returnName } from './titleMenu.ts';
import type { Show, ShowChoice } from './waiting.ts';
import { kindsWaiting, nextShow, onlyWaiting, showChoices, showNow } from './waiting.ts';

const DOOR = {
  readTermShown,
  showTerm,
  readStudents,
  readAssessments,
  readCategories,
  readNewestFirst,
  readRubricColumns,
  readColumns,
  readWaiting,
  takesRevisions,
  readOverall,
  canTryAgain,
  readClassProblem,
  readClassState,
  readClassOverall,
  readClassAverage,
  readRowAverage,
  readCellShown,
  readCellWaiting,
  readToReturn,
  readRowShown,
  readPointsShown,
};

/** What the sheet is read from: the door, or a test's stand-in for it. */
export type Reads = typeof DOOR;

/** What the teacher has chosen to look at. It lasts while the page is open on one class. */
export interface Choices {
  readonly view: View;
  readonly order: RowOrder;
  readonly search: string;
  readonly filters: Filters;
  readonly show: Show;
}

/** What the page opens on, every visit: Scores, everyone, by last name. */
export const FIRST_CHOICES: Choices = {
  view: 'scores',
  order: FIRST_ORDER,
  search: '',
  filters: NO_FILTERS,
  show: 'all',
};

/** For a screen in another engine, which can only ask. */
export const firstChoices = (): Choices => FIRST_CHOICES;

interface SheetColumn {
  readonly key: string;
  /** The one row of the work it shows, in Competencies. Null in Scores, which shows the whole piece. */
  readonly row: Column | null;
  /** From the first column's left edge. */
  readonly left: number;
  readonly width: number;
  /** The first of its assessment's columns, after another's. */
  readonly startsGroup: boolean;
  readonly isAlt: boolean;
  /** The Class Average under it, a line at a time: the whole class's, whatever the search or the filters leave. */
  readonly average: readonly string[];
  readonly averageLevel: number;
}

/** An assessment on the page, and the columns under it: one in Scores. */
interface SheetPiece {
  readonly assessment: Assessment;
  /** "Oct 10 · Out of 45 · Pair", under a slanted title. */
  readonly line: string;
  /** "Needs a Category", told apart for its own colour, and what that means. '' when it has one. */
  readonly needs: string;
  readonly needsTip: string;
  readonly category: Category | null;
  /** "/ 45" and "×2", beside the date in Competencies. */
  readonly badges: readonly string[];
  /** "Return 3 Graded", on the button under its title in Competencies, and who they are. '' with none to return. */
  readonly returns: string;
  readonly returnsTip: string;
  readonly columns: readonly SheetColumn[];
  readonly width: number;
}

/** What a piece is read beside: the class's categories, and the students on the page. */
interface Beside {
  readonly categories: readonly Category[];
  readonly students: readonly StudentId[];
}

/** A student's mark on one piece, and what waits beside it. */
interface SheetMark {
  readonly shown: CellShown;
  readonly waiting: CellWaiting;
}

/** What one column says of a mark. */
interface SheetScore {
  /** The level on the column's row of the work. Null in Scores. */
  readonly level: RowShown | null;
  /** The points on the whole piece, in Competencies. */
  readonly points: PointsShown | null;
  /** Said when the cell is pointed at, '' for nothing. */
  readonly tip: string;
  /** What a screen reader reads out. */
  readonly spoken: string;
}

interface SheetRow {
  readonly student: Student;
  readonly overall: Overall;
  /** The kinds of work they have waiting. */
  readonly waits: readonly Show[];
  /** One for each piece. */
  readonly marks: readonly SheetMark[];
  /** One for each column, left to right. */
  readonly scores: readonly SheetScore[];
}

interface SheetShow extends ShowChoice {
  /** What Show becomes when this one is pressed. */
  readonly next: Show;
}

/** The two buttons over the names. */
interface Sorts {
  readonly student: SortButton;
  readonly nextName: RowOrder;
  readonly overallTip: string;
  readonly nextOverall: RowOrder;
}

export interface Sheet {
  readonly pieces: readonly SheetPiece[];
  readonly rows: readonly SheetRow[];
  /** At the foot of the Overall column. '' when nobody has a grade. */
  readonly classOverall: Shown;
  readonly newestFirst: boolean;
  readonly rubrics: RubricColumns;
  /** Some work is marked on a rubric, so Competencies offers the choice of columns. */
  readonly hasRubrics: boolean;
  /** Show as it stands: a choice with nothing left waiting has gone back to All. */
  readonly show: Show;
  readonly shows: readonly SheetShow[];
  readonly sorts: Sorts;
  /** The work the filters leave, for Print Grades. Null when they leave it all. */
  readonly filtered: readonly AssessmentId[] | null;
  readonly key: readonly KeyEntry[];
  /** What to say in place of the grid. Null when there is something to put in it. */
  readonly empty: EmptyPage | null;
}

/** The Class Average under a column. A row of the work has its own; the whole piece's is stacked to fit Scores. */
function averageOf(
  classId: ClassId,
  { assessment, row }: GridColumn,
  door: Reads,
): Pick<SheetColumn, 'average' | 'averageLevel'> {
  if (row && row.takes !== 'piece') {
    const { text, level } = door.readRowAverage(classId, assessment.id, row.rowId);
    return { average: [text || '—'], averageLevel: level };
  }
  const { text, level } = door.readClassAverage(classId, assessment.id);
  return { average: row ? [text || '—'] : averageLines(text), averageLevel: level };
}

function pieceOf(classId: ClassId, group: Group, beside: Beside, door: Reads): SheetPiece {
  const { assessment } = group;
  const { categories, students } = beside;
  const toReturn = door.readToReturn(classId, assessment.id, students);
  return {
    assessment,
    line: titleLine(assessment),
    needs: assessment.needsCategory ? NEEDS_CATEGORY : '',
    needsTip: assessment.needsCategory ? NEEDS_CATEGORY_TIP : '',
    category: categories.find(({ id }) => id === assessment.categoryId) ?? null,
    badges: headingBadges(assessment),
    returns: toReturn ? returnName(toReturn.students.length) : '',
    returnsTip: toReturn?.who ?? '',
    columns: group.columns.map(column => ({
      key: column.key,
      row: column.row,
      left: column.left,
      width: column.width,
      startsGroup: column.startsGroup,
      isAlt: column.isAlt,
      ...averageOf(classId, column, door),
    })),
    width: group.width,
  };
}

function scoreOf(classId: ClassId, student: Student, column: GridColumn, mark: SheetMark, door: Reads): SheetScore {
  const { assessment, row } = column;
  if (!row) {
    const spoken = cellSpoken(student, assessment, mark.shown, mark.waiting);
    return { level: null, points: null, tip: cellTip(mark.waiting), spoken };
  }
  const level = door.readRowShown(classId, student.id, assessment.id, row.rowId);
  const points = assessment.scoring === 'points' ? door.readPointsShown(classId, student.id, assessment.id) : null;
  const score = { piece: mark.shown, level, points, isDraft: mark.waiting.draft };
  return { level, points, tip: rowTip(row, score), spoken: rowSpoken(student, assessment, row, score) };
}

function rowOf(
  classId: ClassId,
  student: Student,
  groups: readonly Group[],
  waits: readonly Show[],
  door: Reads,
): SheetRow {
  const marks = groups.map(({ assessment }) => ({
    shown: door.readCellShown(classId, student.id, assessment.id),
    waiting: door.readCellWaiting(classId, student.id, assessment.id),
  }));
  return {
    student,
    overall: door.readOverall(classId, student.id),
    waits,
    marks,
    scores: groups.flatMap(({ columns }, at) => {
      const mark = marks[at];
      return mark ? columns.map(column => scoreOf(classId, student, column, mark, door)) : [];
    }),
  };
}

/** An assessment and its columns: one each in Scores, and in Competencies one for each thing it is marked on. */
function groupsOf(
  classId: ClassId,
  assessments: readonly Assessment[],
  students: readonly Student[],
  choices: Choices,
  door: Reads,
): readonly Group[] {
  if (choices.view === 'scores') {
    const long = longReadings(assessments, students, (student, piece) => door.readCellShown(classId, student, piece));
    return scoreColumns(assessments, long).map(column => ({
      assessment: column.assessment,
      columns: [column],
      width: column.width,
    }));
  }
  const ids = assessments.map(({ id }) => id);
  const rows = door.readColumns(classId, ids, door.readRubricColumns(classId), choices.filters.competencies);
  return competencyGroups(assessments, rows);
}

/** The Gradebook is always the year so far: a term chosen in Reports does not carry over. Asked as the page opens on a
    class (web/useGradebook.ts), and by readSheet for the app that asks for the whole sheet. */
export function showYear(classId: ClassId, door: Pick<Reads, 'readTermShown' | 'showTerm'> = DOOR): void {
  if (door.readTermShown(classId) !== null) door.showTerm(classId, null);
}

/** Everything the Gradebook shows of a class, as the teacher has chosen to look at it. */
export function readSheet(classId: ClassId, choices: Choices, door: Reads = DOOR): Sheet {
  showYear(classId, door);
  const { order, search, filters } = choices;
  const everyone = door.readStudents(classId, 'lastName');
  const everything = door.readAssessments(classId);
  const newestFirst = door.readNewestFirst();
  const found = shownStudents(everyone, search, filters.students);
  const dated = shownAssessments(everything, filters, newestFirst);
  const waiting = door.readWaiting(
    classId,
    found.map(({ id }) => id),
    dated.map(({ id }) => id),
  );
  const show = showNow(waiting, choices.show);
  const shown = onlyWaiting(waiting, show, found, dated);
  const students = inOrder(shown.students, order, ({ id }) => door.readOverall(classId, id));
  const groups = groupsOf(classId, shown.assessments, students, choices, door);
  const beside = { categories: door.readCategories(classId), students: students.map(({ id }) => id) };
  const counts = {
    problem: door.readClassProblem(classId),
    state: door.readClassState(classId),
    canTryAgain: door.canTryAgain(),
    students: everyone.length,
    assessments: everything.length,
    shownStudents: found.length,
    shownAssessments: dated.length,
  };
  return {
    pieces: groups.map(group => pieceOf(classId, group, beside, door)),
    rows: students.map(student => rowOf(classId, student, groups, kindsWaiting(waiting, student.id), door)),
    classOverall: door.readClassOverall(classId),
    newestFirst,
    rubrics: door.readRubricColumns(classId),
    hasRubrics: everything.some(({ onRubric }) => onRubric),
    show,
    shows: showChoices(waiting, show).map(choice => ({ ...choice, next: nextShow(show, choice.id) })),
    sorts: {
      student: studentButton(order),
      nextName: nextNameOrder(order),
      overallTip: overallTip(order),
      nextOverall: nextOverallOrder(order),
    },
    filtered: filteredWork(dated, everything),
    key: keyEntries(everything, waiting, door.takesRevisions(classId)),
    empty: emptyPage(counts, search),
  };
}
