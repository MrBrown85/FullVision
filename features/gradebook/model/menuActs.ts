// The menus on a score and on a title, asked whole: their lines for the cell or the work as it is now, and what a line
// does. The web's hooks (web/useCellMenu.ts, web/useTitleMenu.ts) and the Mac both ask here.
import type { BlankStatus } from '../../../data-api/blanks.ts';
import { hasMarkedBlanks, markBlankCells, unmarkBlankCells } from '../../../data-api/blanks.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readMark, setStatus } from '../../../data-api/marks.ts';
import { readClassFigure } from '../../../data-api/results.ts';
import { readReturned, readToReturn, returnGrades, takeBackGrades, takeBackSoon } from '../../../data-api/returns.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import { readStudents } from '../../../data-api/students.ts';
import { clearScore, hasScore } from '../../../data-api/typed.ts';
import { lastChange } from '../../../data-api/undo.ts';
import type { Told } from './act.ts';
import { nameOf, toldOf } from './act.ts';
import type { CellAction } from './cellMenu.ts';
import { cellMenu, takingBackWords } from './cellMenu.ts';
import type { TitleAction } from './titleMenu.ts';
import { blanksWords, printName, returnName, returnTitle, takeBackQuestion, titleMenu } from './titleMenu.ts';
import { clearedWords, refusedWords } from './typing.ts';

const DOOR = {
  readMark,
  setStatus,
  hasScore,
  clearScore,
  readStudents,
  readAssessment,
  readReturned,
  readToReturn,
  returnGrades,
  takeBackGrades,
  takeBackSoon,
  hasMarkedBlanks,
  markBlankCells,
  unmarkBlankCells,
  readClassFigure,
  lastChange,
};
export type MenuActs = typeof DOOR;

/** A line of a menu. */
interface MenuLine {
  readonly id: string;
  readonly name: string;
  /** Why it can't be chosen. '' when it can. */
  readonly off: string;
}

const whole = (cell: Cell) => ({ ...cell, rowId: null });

/** The lines of the menu on a score, in the groups a thin line parts. */
export const cellLines = (cell: Cell, door: MenuActs = DOOR) =>
  cellMenu({
    status: door.readMark(cell).status,
    hasScore: door.hasScore(whole(cell)),
    isReturned: door.readReturned(cell.classId, cell.assessmentId, [cell.studentId]).students.length > 0,
  });

/** The same, as they cross to the Mac. */
export const cellMenuAt = (cell: Cell, door: MenuActs = DOOR): readonly (readonly MenuLine[])[] =>
  cellLines(cell, door).map(group => group.map(({ id, name, off }) => ({ id, name, off: off ?? '' })));

/** What choosing a line of a score's menu did. */
export interface CellChose {
  /** Edit Score: the cell's box opens on the score (keyPressed with no key). */
  readonly opensBox: boolean;
  /** Add Observation, with the student and the work filled in. */
  readonly observes: boolean;
  /** Why nothing was saved. */
  readonly words: string;
  readonly told: Told | null;
}

const CHOSE: CellChose = { opensBox: false, observes: false, words: '', told: null };

/** Takes the grade back in a few seconds, so it can still be kept. */
function takeBack(cell: Cell, door: MenuActs): CellChose {
  const [firstName = ''] = door.readReturned(cell.classId, cell.assessmentId, [cell.studentId]).names;
  door.takeBackSoon(cell.classId, cell.assessmentId, cell.studentId);
  return { ...CHOSE, told: { words: takingBackWords(firstName), change: null, takingBack: cell } };
}

/** A status pressed again comes off. What Clear Score clears it offers back. */
export function cellChose(cell: Cell, action: CellAction, door: MenuActs = DOOR): CellChose {
  if (action === 'edit') return { ...CHOSE, opensBox: true };
  if (action === 'observe') return { ...CHOSE, observes: true };
  if (action === 'takeBack') return takeBack(cell, door);
  if (action !== 'clear') {
    const status = door.readMark(cell).status;
    return { ...CHOSE, words: refusedWords(door.setStatus(whole(cell), action === status ? null : action)) };
  }
  const saved = door.clearScore(cell);
  const told = saved.saved ? toldOf(cell, clearedWords(nameOf(cell, door)), door) : null;
  return { ...CHOSE, words: refusedWords(saved), told };
}

/** The work a title's menu acts on, and the students on screen. */
export interface Work {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly shown: readonly StudentId[];
}

/** The menu on a title. */
export interface TitleMenu {
  readonly groups: readonly (readonly MenuLine[])[];
  /** The class's average on the work, beside View Class Results. */
  readonly average: string;
  /** Who Return would give their grades to, over the lines. '' with no one. */
  readonly note: string;
}

/** The menu on a title, for the work as it is now. */
export function titleLines(work: Work, door: MenuActs = DOOR) {
  const { classId, assessmentId, shown } = work;
  const waiting = door.readToReturn(classId, assessmentId, shown);
  const scoring = door.readAssessment(classId, assessmentId)?.scoring ?? 'dibels';
  const about = {
    toReturn: waiting?.students.length ?? 0,
    returned: door.readReturned(classId, assessmentId, shown).students.length,
    hasMarkedBlanks: door.hasMarkedBlanks(classId, assessmentId),
    prints: printName(scoring),
  };
  return {
    groups: titleMenu(about),
    average: scoring === 'dibels' ? '' : door.readClassFigure(classId, assessmentId).text,
    note: waiting?.who ?? '',
  };
}

/** The same, as it crosses to the Mac, which does not print from here yet. */
export function titleMenuAt(work: Work, door: MenuActs = DOOR): TitleMenu {
  const menu = titleLines(work, door);
  const lines = menu.groups.map(group => group.filter(({ id }) => id !== 'print'));
  return { ...menu, groups: lines.map(group => group.map(line => ({ ...line, off: '' }))) };
}

/** What a screen asks before it goes on. */
interface Question {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
  /** Yes loses something. */
  readonly isDanger: boolean;
}

type Opens = 'results' | 'edit';

/** What choosing a line of a title's menu did. */
export interface TitleChose {
  readonly told: Told | null;
  /** Asked first. Yes is `takeBackConfirmed`. */
  readonly question: Question | null;
  /** View Class Results, or Edit Assessment Details: the screen opens it. */
  readonly opens: Opens | null;
}

function marked({ classId, assessmentId, shown }: Work, status: BlankStatus, door: MenuActs): Told | null {
  const count = door.markBlankCells(classId, assessmentId, shown, status);
  return count ? toldOf({ classId }, blanksWords(count, status), door) : null;
}

/** Return gives the grades in one click, Take Back asks first, and the blanks marked are offered back. */
export function titleChose(work: Work, action: TitleAction, door: MenuActs = DOOR): TitleChose {
  const { classId, assessmentId, shown } = work;
  const none: TitleChose = { told: null, question: null, opens: null };
  if (action === 'results' || action === 'edit') return { ...none, opens: action };
  if (action === 'missing' || action === 'excused') return { ...none, told: marked(work, action, door) };
  if (action === 'return') door.returnGrades(classId, assessmentId, shown);
  if (action === 'undoBlanks') door.unmarkBlankCells(classId, assessmentId);
  if (action !== 'takeBack') return none;
  const { students, names } = door.readReturned(classId, assessmentId, shown);
  return { ...none, question: students.length ? takeBackQuestion(names) : null };
}

/** Yes to Take Back Returned Work. */
export function takeBackConfirmed(work: Work, door: MenuActs = DOOR): void {
  const { classId, assessmentId, shown } = work;
  const { students } = door.readReturned(classId, assessmentId, shown);
  if (students.length) door.takeBackGrades(classId, assessmentId, students);
}

/** What the Return button under a title asks first: its words name no one, so the question does. Null with nothing to
    return. Yes is `returnConfirmed`. */
export function returnAsked(work: Work, door: MenuActs = DOOR): Question | null {
  const waiting = door.readToReturn(work.classId, work.assessmentId, work.shown);
  if (!waiting) return null;
  const count = waiting.students.length;
  return {
    title: returnTitle(count),
    message: [waiting.who, waiting.leftOut].filter(Boolean).join(' '),
    yes: returnName(count),
    isDanger: false,
  };
}

/** Yes to Return. Answers whether there was anything to return. */
export const returnConfirmed = (work: Work, door: MenuActs = DOOR): boolean =>
  door.returnGrades(work.classId, work.assessmentId, work.shown);
