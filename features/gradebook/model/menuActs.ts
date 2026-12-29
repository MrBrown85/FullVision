// The menus on a score and on a title, asked whole: their lines for the cell or the work as it is now, and what a line
// does. The web's hooks (web/useCellMenu.ts, web/useTitleMenu.ts) and the Mac both ask here.
import type { BlankStatus } from '../../../data-api/blanks.ts';
import { hasMarkedBlanks, markBlankCells, unmarkBlankCells } from '../../../data-api/blanks.ts';
import { readGivenTo } from '../../../data-api/blocks.ts';
import type { DeleteWords } from '../../../data-api/deleteWords.ts';
import { readDeleteWords } from '../../../data-api/deleteWords.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readMark, setStatus } from '../../../data-api/marks.ts';
import { deleteWork } from '../../../data-api/recentlyDeleted.ts';
import { readClassFigure } from '../../../data-api/results.ts';
import { readReturned, readToReturn, returnGrades, takeBackGrades, takeBackSoon } from '../../../data-api/returns.ts';
import { printName, readAssessment } from '../../../data-api/assessments.ts';
import { readStudents } from '../../../data-api/students.ts';
import { clearScore, hasScore } from '../../../data-api/typed.ts';
import { lastChange } from '../../../data-api/undo.ts';
import type { Told } from './act.ts';
import { clearedBy, toldOf } from './act.ts';
import type { CellAction, CellMenuLine } from './cellMenu.ts';
import { cellMenu, takingBackWords } from './cellMenu.ts';
import type { TitleAction, TitleMenuLine } from './titleMenu.ts';
import { blanksWords, returnName, returnTitle, takeBackQuestion, titleMenu } from './titleMenu.ts';
import { refusedWords } from './typing.ts';

const DOOR = {
  readMark,
  setStatus,
  hasScore,
  clearScore,
  readStudents,
  readAssessment,
  readGivenTo,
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
  readDeleteWords,
  deleteWork,
};
export type MenuActs = typeof DOOR;

const whole = (cell: Cell) => ({ ...cell, rowId: null });

/** The lines of the menu on a score, in the groups a thin line parts. */
export const cellMenuAt = (cell: Cell, door: MenuActs = DOOR): readonly (readonly CellMenuLine[])[] =>
  cellMenu({
    status: door.readMark(cell).status,
    hasScore: door.hasScore(whole(cell)),
    isReturned: door.readReturned(cell.classId, cell.assessmentId, [cell.studentId]).students.length > 0,
    isLeftOut: !door.readGivenTo(cell.classId, cell.assessmentId).includes(cell.studentId),
  });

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
  return { ...CHOSE, told: { words: takingBackWords(firstName), undoes: { takingBack: cell } } };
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
  const { saved, told } = clearedBy(cell, () => door.clearScore(cell), door);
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
  readonly groups: readonly (readonly TitleMenuLine[])[];
  /** The class's average on the work, beside View Class Results. */
  readonly average: string;
  /** Who Return would give their grades to, over the lines. '' with no one. */
  readonly note: string;
}

/** The menu on a title, for the work as it is now. */
export function titleMenuAt(work: Work, door: MenuActs = DOOR): TitleMenu {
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

/** What a screen asks before it goes on. */
interface Question {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
  /** Yes loses something. */
  readonly isDanger: boolean;
}

type Opens = 'grade' | 'results' | 'edit' | 'print';

/** What choosing a line of a title's menu did. */
export interface TitleChose {
  readonly told: Told | null;
  /** Asked first. Yes is `titleConfirmed`. */
  readonly question: Question | null;
  /** View Class Results, Edit Assessment Details, Print, or the Grader on the first student shown: the screen opens it. */
  readonly opens: Opens | null;
}

const asked = ({ title, message, yes }: DeleteWords) => ({ title, message, yes });

function marked({ classId, assessmentId, shown }: Work, status: BlankStatus, door: MenuActs): Told | null {
  const count = door.markBlankCells(classId, assessmentId, shown, status);
  return count ? toldOf({ classId }, blanksWords(count, status), door) : null;
}

/** Return gives the grades in one click, Take Back and Delete ask first, and the blanks marked are offered back. */
export function titleChose(work: Work, action: TitleAction, door: MenuActs = DOOR): TitleChose {
  const { classId, assessmentId, shown } = work;
  const none: TitleChose = { told: null, question: null, opens: null };
  if (action === 'grade' || action === 'results' || action === 'edit' || action === 'print')
    return { ...none, opens: action };
  if (action === 'missing' || action === 'excused') return { ...none, told: marked(work, action, door) };
  if (action === 'return') door.returnGrades(classId, assessmentId, shown);
  if (action === 'undoBlanks') door.unmarkBlankCells(classId, assessmentId);
  if (action === 'delete') {
    const words = door.readDeleteWords(classId, assessmentId);
    return { ...none, question: words && { ...asked(words), isDanger: true } };
  }
  if (action !== 'takeBack') return none;
  const { students, names } = door.readReturned(classId, assessmentId, shown);
  return { ...none, question: students.length ? takeBackQuestion(names) : null };
}

/** Yes to what `titleChose` asked: Take Back Returned Work, or Delete Assessment, which is offered back. */
export function titleConfirmed(work: Work, action: TitleAction, door: MenuActs = DOOR): Told | null {
  if (action === 'delete') return deleted(work, door);
  if (action === 'takeBack') takeBackReturned(work, door);
  return null;
}

function deleted({ classId, assessmentId }: Work, door: MenuActs): Told | null {
  const words = door.readDeleteWords(classId, assessmentId);
  const change = words && door.deleteWork(classId, assessmentId, true);
  return change && { words: words.done, undoes: { change } };
}

function takeBackReturned(work: Work, door: MenuActs): void {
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
