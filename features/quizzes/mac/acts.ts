// What is pressed on a quiz's page, for the Mac. Each saves at once, takes away what the last thing said and its Undo, and
// answers with what to say: '' for nothing. What asks first is in asks.ts.
import { giveRowLevel } from '../../../data-api/marking.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import { toRowId, toStudentId } from '../../../data-api/ids.ts';
import type { Cell, LevelNumber, Saved } from '../../../data-api/marks.ts';
import { pointsProblem, readMark, refusedWords } from '../../../data-api/marks.ts';
import { undoConfirm, updateStudent } from '../../../data-api/quizConfirm.ts';
import type { AnswerAt } from '../../../data-api/quizGrading.ts';
import {
  changeAnswer,
  changeLaterDay,
  commentOnAnswer,
  giveAnswerLevel,
  giveAnswerPoints,
  giveLaterDay,
  giveQuizStatus,
  quizPointsStepped,
  quizPointsTyped,
} from '../../../data-api/quizGrading.ts';
import type { QuestionAt, RowAt } from '../../../data-api/quizQuestions.ts';
import {
  commentOnRow,
  countAsRight,
  forgetRowPoints,
  giveRowPoints,
  observeRow,
  rowBackToKey,
  setForEveryone,
  undoRowPoints,
} from '../../../data-api/quizQuestions.ts';
import type { QuizStudent } from '../../../data-api/quizzes.ts';
import { readQuiz } from '../../../data-api/quizzes.ts';
import { typeComment, typeComplete, typePoints } from '../../../data-api/typed.ts';
import { LEVELS } from '../model/answers.ts';
import { plural } from '../model/card.ts';

interface QuizAt {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
}

const isRefused = (answer: unknown): answer is Saved =>
  typeof answer === 'object' && answer !== null && 'saved' in answer && answer.saved === false;

export async function act({ classId, assessmentId }: QuizAt, work: () => unknown): Promise<string> {
  forgetRowPoints(classId, assessmentId);
  const answer: unknown = await work();
  return isRefused(answer) ? refusedWords(answer) : '';
}

/** A points box as it stood: what it held, and what the question is worth. */
export interface QuizBox {
  readonly text: string;
  readonly worth: number;
  /** Points of this student's own, in place of the key's. */
  readonly isOwn: boolean;
}

type Give = (points: number | null) => Promise<void>;

/** Typed points, held to what the question is worth and to the nearest half. Words put the old ones back. */
async function typedTo(at: QuizAt, typed: string, box: QuizBox, give: Give): Promise<string> {
  const { isNumber, points } = quizPointsTyped(typed, box.worth);
  return !isNumber || String(points ?? '') === box.text ? '' : act(at, () => give(points));
}

const answerTo =
  (at: AnswerAt, { isOwn }: QuizBox): Give =>
  points =>
    isOwn ? changeAnswer(at, points === null ? 'key' : 'changed', points) : giveAnswerPoints(at, points);
const by = (step: number): 1 | -1 => (step < 0 ? -1 : 1);

export const quizAnswerTyped = (at: AnswerAt, typed: string, box: QuizBox): Promise<string> =>
  typedTo(at, typed, box, answerTo(at, box));
export const quizAnswerStepped = (at: AnswerAt, step: number, box: QuizBox): Promise<string> =>
  act(at, () => answerTo(at, box)(quizPointsStepped(box.text, box.worth, by(step))));

/** Null takes it off. */
export const quizAnswerLevel = (at: AnswerAt, level: LevelNumber | null): Promise<string> =>
  act(at, () => giveAnswerLevel(at, level));
export const quizAnswerToKey = (at: AnswerAt): Promise<string> => act(at, () => changeAnswer(at, 'key'));
export const quizAnswerOut = (at: AnswerAt): Promise<string> => act(at, () => changeAnswer(at, 'out'));
/** '' takes the comment away. */
export const quizAnswerNoted = (at: AnswerAt, text: string, onlyMe: boolean): Promise<string> =>
  act(at, () => commentOnAnswer(at, { text, onlyMe }));

/* ── A student's grade ────────────────────────────────────────── */

const studentIn = ({ classId, assessmentId, studentId }: Cell): QuizStudent | undefined =>
  readQuiz(classId, assessmentId)?.students.find(({ id }) => id === studentId);

/** A press on the saved level takes it away, but on one with + or − it gives the plain level. */
export function quizLevelPicked(cell: Cell, competencyId: CompetencyId, level: LevelNumber): Promise<string> {
  const saved = studentIn(cell)?.levels.find(({ id }) => id === competencyId)?.saved;
  const isSame = saved?.level === level && saved.words === LEVELS.find(each => each.level === level)?.name;
  const next = isSame ? null : { level, plusMinus: 0 as const };
  return act(cell, () => giveRowLevel(cell, toRowId(competencyId), next));
}

/** Complete or Incomplete. Pressed again, it comes off. */
export function quizMarkPicked(cell: Cell, isComplete: boolean): Promise<string> {
  const isSame = studentIn(cell)?.complete?.saved === isComplete;
  return act(cell, () => typeComplete(cell, isSame ? null : isComplete));
}

/** Words put the old score back. */
export async function quizScoreTyped(cell: Cell, typed: string): Promise<string> {
  const text = typed.trim().replace(',', '.');
  const points = text ? Number(text) : null;
  if (points !== null && !Number.isFinite(points)) return '';
  const problem = points === null ? '' : pointsProblem(cell, points);
  return problem || act(cell, () => typePoints(cell, points));
}

/** The Overall Comment, which the Grader shows too. */
export const quizCommented = (cell: Cell, text: string): Promise<string> =>
  text.trim() === readMark(cell).comment ? Promise.resolve('') : act(cell, () => typeComment(cell, text.trim()));

/** missing, excused, late or later. The one that is on comes off. */
export function quizStatusPicked(cell: Cell, id: string): Promise<string> {
  const student = studentIn(cell);
  const isLater = Boolean(student?.writesLater) && !student?.isSetAside;
  if (id === 'later') return act(cell, () => giveLaterDay(cell, !isLater));
  const status = (['missing', 'excused', 'late'] as const).find(each => each === id) ?? null;
  return act(cell, () => giveQuizStatus(cell, !isLater && student?.status === status ? null : status));
}

export const quizDayPicked = (cell: Cell, day: string): void => changeLaterDay(cell, day);

/** Takes what the answers come to now: one competency's level, or with null every score of theirs that moved. */
export const quizUsed = (cell: Cell, competencyId: CompetencyId | null): Promise<string> =>
  act(cell, () => updateStudent(cell.classId, cell.assessmentId, cell.studentId, competencyId));

export const quizConfirmUndone = (classId: ClassId, assessmentId: AssessmentId): Promise<string> =>
  act({ classId, assessmentId }, () => undoConfirm(classId, assessmentId));

/** One of the ways to let the answers go, by its name (page.ts, `waysFor`). Showing a student's answers saves nothing. */
export function quizWayChosen(classId: ClassId, assessmentId: AssessmentId, way: string): Promise<string> {
  const [does, student = ''] = way.split('|');
  const studentId: StudentId = toStudentId(student);
  const cell = { classId, assessmentId, studentId };
  if (does === 'off') return act(cell, () => giveLaterDay(cell, false));
  return act(cell, () => giveQuizStatus(cell, does === 'missing' ? 'missing' : 'excused'));
}

/* ── A row of answers ─────────────────────────────────────────── */

export const quizRowTyped = (at: RowAt, typed: string, box: QuizBox): Promise<string> =>
  typedTo(at, typed, box, points => giveRowPoints(at, points));
export const quizRowStepped = (at: RowAt, step: number, box: QuizBox): Promise<string> =>
  act(at, () => giveRowPoints(at, quizPointsStepped(box.text, box.worth, by(step))));
export const quizRowToKey = (at: RowAt): Promise<string> => act(at, () => rowBackToKey(at));
export const quizRowNoted = (at: RowAt, text: string, onlyMe: boolean): Promise<string> =>
  act(at, () => commentOnRow(at, { text, onlyMe }));
export const quizRowUncounted = (at: RowAt, words: string): Promise<string> =>
  act(at, () => countAsRight(at, false, words));
export const quizRowUndone = (classId: ClassId, assessmentId: AssessmentId): Promise<void> =>
  undoRowPoints(classId, assessmentId);

/** One private note on each student who gave the answer. */
export const quizObserved = (at: RowAt, text: string): string => {
  const count = observeRow(at, text);
  return count ? `Observation recorded for ${plural(count, 'student')}.` : '';
};

/** Full points, or a drop, taken back. */
export const quizPutBack = (at: QuestionAt): Promise<string> => act(at, () => setForEveryone(at, 'nothing'));
