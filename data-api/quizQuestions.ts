// A quiz read question by question, and what a press there saves for everyone who gave an answer, or for the class. The
// rows are quizRows.ts's. Points here are for an answer, not a score: only Confirm writes one (quizConfirm.ts).
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, AttemptId, ClassId, PictureId, QuestionId, StudentId } from './ids.ts';
import { toAttemptId, toPictureId, toQuestionId, toRowId, toStudentId } from './ids.ts';
import './layer.ts';
import { quizByLevel } from '../shared/calc.ts';
import { QuizOverrides } from '../shared/data-quiz-overrides.ts';
import { markQuizAnswer } from '../shared/data-quiz-tries.ts';
import { getQuiz } from '../shared/data-quizzes.ts';
import { QuizModel } from '../shared/quiz-model.ts';
import { QuizPiece } from '../shared/quiz-piece.ts';
import { addObservation } from './observations.ts';
import { pieceOf } from './piece.ts';
import { shown } from './quizGrading.ts';
import type { AnswerNote, AnswerResult } from './quizMarks.ts';
import { noteOf, questionsOf } from './quizMarks.ts';
import type { Entry, Layout, Row, RowChange } from './quizRows.ts';
import { isAssessed, isWaitingEntry, layoutOf, rowResult, rowWith } from './quizRows.ts';

/** One student in a row. */
export interface RowStudent {
  readonly id: StudentId;
  readonly name: string;
  readonly first: string;
  readonly attemptId: AttemptId;
  /** Which try, where it isn't the one read first. 0 for that one. */
  readonly otherTry: number;
  /** 1 to 4 on a question assessed by level, 0 for none yet. */
  readonly level: number;
  readonly hasAnswer: boolean;
  readonly note: AnswerNote;
}

export interface QuizRow {
  readonly id: string;
  /** '' for wrong answers given once, folded together: `others` has them. */
  readonly words: string;
  readonly who: readonly RowStudent[];
  readonly result: AnswerResult;
  /** Null while they wait, or when they differ. */
  readonly points: number | null;
  readonly change: RowChange;
  /** Answers the teacher counted as right that are in it. */
  readonly counted: readonly string[];
  /** Count As Right is offered. */
  readonly canCount: boolean;
  /** Back to the Key is offered. */
  readonly canGoBack: boolean;
  /** What they all say, or '' where they differ. */
  readonly note: AnswerNote;
  readonly others: readonly QuizRow[];
}

/** What was done to a question for the whole class. */
export type ForEveryone = 'fullPoints' | 'dropped' | 'nothing';

interface PassageOver {
  readonly title: string;
  readonly text: string;
}

interface Picked {
  readonly words: string;
  readonly count: number;
}

interface TooFew {
  readonly competency: string;
  readonly left: number;
}

export interface QuizQuestion {
  readonly id: QuestionId;
  readonly number: number;
  readonly prompt: string;
  readonly worth: number;
  readonly isByLevel: boolean;
  /** What each level means, Emerging first, on one assessed by level. */
  readonly descriptors: readonly string[];
  readonly picture: PictureId | null;
  /** The passage it sits under. */
  readonly passage: PassageOver | null;
  readonly forEveryone: ForEveryone;
  /** How many answers wait, and of those assessed how many are right. */
  readonly waiting: number;
  readonly assessed: number;
  readonly right: number;
  /** Everyone who sent it, less those Excused. */
  readonly answered: number;
  readonly rows: readonly QuizRow[];
  readonly once: readonly QuizRow[];
  /** The wrong choice picked most. */
  readonly mostPicked: Picked | null;
  readonly ifDropped: IfDropped;
}

/** What is left of the quiz without this question. */
interface IfDropped {
  readonly outOf: number;
  /** A competency that would be left with too few questions to suggest a level, and how many. */
  readonly tooFew: TooFew | null;
}

/** How many questions a level is suggested from (calc.ts). */
const ENOUGH = 3;

const studentIn = ({ student, attemptId, otherTry, mark, answer, review }: Entry): RowStudent => ({
  id: toStudentId(student['sid']),
  name: textOf(student['name']),
  first: textOf(student['first']),
  attemptId: toAttemptId(attemptId),
  otherTry,
  level: numberOf(mark['level']) ?? 0,
  hasAnswer: answer !== null,
  note: noteOf(review),
});

const RESULTS = ['right', 'partly', 'wrong', 'waiting', 'out', 'level'] as const;

function resultIn(question: Fields, row: Row): AnswerResult {
  const own = quizByLevel(question) ? textOf(row.who[0]?.mark['result']) : '';
  const says = own || rowResult(row, numberOf(question['points']) ?? 0);
  return RESULTS.find(each => each === says) ?? 'waiting';
}

const wasChanged = ({ review }: Entry): boolean => ['answer', 'changed'].includes(textOf(review['reason']));

/** What everyone in the row has as their comment, and '' where they differ. The switch is the first one's who has any. */
function sharedNote(who: readonly Entry[]): AnswerNote {
  const notes = who.map(({ review }) => noteOf(review));
  const text = notes[0]?.text ?? '';
  const onlyMe = notes.find(note => note.text)?.onlyMe ?? false;
  return { text: notes.every(note => note.text === text) ? text : '', onlyMe };
}

function rowIn(question: Fields, row: Row): QuizRow {
  const isFixed = Boolean(question['for_everyone']);
  return {
    id: row.id,
    words: row.words,
    who: row.who.map(studentIn),
    result: resultIn(question, row),
    points: row.points,
    change: row.change,
    counted: row.counted.map(({ words }) => words),
    canCount: row.canCount && !isFixed,
    canGoBack: !row.others.length && !isFixed && question['kind'] !== 'text' && row.who.some(wasChanged),
    note: sharedNote(row.who),
    others: row.others.map(each => rowIn(question, each)),
  };
}

const wrongChoices = (question: Fields, { answer, mark }: Entry): readonly unknown[] => {
  const right = listOf(fieldsOf(question['key'])['answer']);
  return mark['result'] === 'right' ? [] : listOf(answer?.['answer']).filter(id => !right.includes(id));
};

function mostPicked(question: Fields, { entries }: Layout): QuizQuestion['mostPicked'] {
  if (question['kind'] !== 'choice') return null;
  const picked = entries.flatMap(entry => wrongChoices(question, entry));
  const counts = listOf(question['choices'])
    .map(fieldsOf)
    .map(({ id, text }) => ({ words: textOf(text), count: picked.filter(each => each === id).length }));
  const most = Math.max(0, ...counts.map(({ count }) => count));
  return (most > 0 && counts.find(({ count }) => count === most)) || null;
}

function ifDropped(model: Fields, question: Fields): IfDropped {
  const { tag_id: tag, points } = question;
  const live = questionsOf(model).filter(each => each !== question && each['for_everyone'] !== 'dropped');
  const worth = (each: Fields) => numberOf(each['points']) ?? 0;
  const left = live.filter(each => each['tag_id'] === tag && worth(each) > 0).length;
  const name = textOf(
    listOf(model['tags'])
      .map(fieldsOf)
      .find(({ id }) => id === tag)?.['name'],
  );
  const isTooFew = !model['points'] && name && Number(points) > 0 && left < ENOUGH;
  return {
    outOf: live.reduce((sum, each) => sum + worth(each), 0),
    tooFew: isTooFew ? { competency: name, left } : null,
  };
}

function passageOver(model: Fields, { passage_id: id }: Fields): Fields {
  const { passages } = getQuiz(textOf(model['cid']), textOf(model['aid'])) ?? {};
  const found =
    id &&
    listOf(passages)
      .map(fieldsOf)
      .find(each => each['id'] === id);
  return fieldsOf(found);
}

function questionIn(model: Fields, question: Fields, place: number): QuizQuestion {
  const layout = layoutOf(model, question);
  const { for_everyone: forEveryone, body } = question;
  const { picture, levels } = fieldsOf(body);
  const passage = passageOver(model, question);
  const isDropped = forEveryone === 'dropped';
  const assessed = layout.entries.filter(isAssessed);
  return {
    id: toQuestionId(question['id']),
    number: place + 1,
    prompt: textOf(question['prompt']),
    worth: numberOf(question['points']) ?? 0,
    isByLevel: quizByLevel(question),
    descriptors: quizByLevel(question) ? listOf(levels).map(textOf) : [],
    picture: picture ? toPictureId(picture) : null,
    passage: passage['id'] ? { title: textOf(passage['title']), text: textOf(passage['text']) } : null,
    forEveryone: isDropped ? 'dropped' : forEveryone === 'full_points' ? 'fullPoints' : 'nothing',
    waiting: isDropped ? 0 : layout.entries.filter(isWaitingEntry).length,
    assessed: assessed.length,
    right: assessed.filter(({ mark }) => mark['result'] === 'right').length,
    answered: layout.entries.length,
    rows: layout.rows.map(row => rowIn(question, row)),
    once: layout.once.map(row => rowIn(question, row)),
    mostPicked: mostPicked(question, layout),
    ifDropped: ifDropped(model, question),
  };
}

const modelOf = (classId: ClassId, assessmentId: AssessmentId): Fields =>
  fieldsOf(pieceOf(classId, assessmentId) && QuizModel.model(classId, assessmentId));

/** Its questions as the teacher wrote them, whatever order a student saw. None until its answers are here. */
export const readQuizQuestions = kept((classId: ClassId, assessmentId: AssessmentId): readonly QuizQuestion[] => {
  const model = modelOf(classId, assessmentId);
  return questionsOf(model).map((question, place) => questionIn(model, question, place));
});

/* ── For everyone in a row ────────────────────────────────────── */

export interface QuestionAt {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly questionId: QuestionId;
}

/** A row: of which question, on which quiz. */
export interface RowAt {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly questionId: QuestionId;
  readonly rowId: string;
}

function find({ classId, assessmentId, questionId, rowId }: RowAt) {
  const model = modelOf(classId, assessmentId);
  const question = questionsOf(model).find(({ id }) => id === questionId);
  const row = question && rowWith(layoutOf(model, question), rowId);
  return question && row ? { question, row } : null;
}

const all = <T>(items: readonly T[], save: (item: T) => unknown): Promise<unknown> => Promise.all(items.map(save));

/** Text and Short Answer are given points by hand, and so is a number that waits for a unit. */
const isByHand = ({ kind }: Fields, who: readonly Entry[]): boolean =>
  kind === 'text' ||
  kind === 'short' ||
  (kind === 'number' && who.some(entry => entry.answer && (isWaitingEntry(entry) || hasGiven(entry))));
const hasGiven = ({ answer }: Entry): boolean => numberOf(answer?.['given_points']) !== null;

/** What a student has of their own. A row's points never replace it. */
const hasOwn = ({ review }: Entry): boolean => ['changed', 'right', 'out'].includes(textOf(review['reason']));

/** What a row's points last did. */
export interface RowPoints {
  readonly questionId: QuestionId;
  /** Null when they were taken away. */
  readonly points: number | null;
  readonly worth: number;
  /** How many it reached: not one with points of their own. */
  readonly count: number;
  readonly words: string;
}
const last = new Map<string, { readonly did: RowPoints; readonly putBack: () => Promise<unknown> }>();
const quizKey = ({ classId, assessmentId }: Pick<RowAt, 'classId' | 'assessmentId'>) => `${classId}|${assessmentId}`;

/** Points for everyone who gave this answer. Null takes them away. */
export async function giveRowPoints(at: RowAt, points: number | null): Promise<void> {
  const { classId, assessmentId, questionId } = at;
  const found = find(at);
  if (!found) return;
  const { question, row } = found;
  const byHand = isByHand(question, row.who);
  const who = byHand ? row.who : row.who.filter(entry => !hasOwn(entry));
  const give = (attemptId: string, reason: string | null, to: number | null): unknown =>
    byHand
      ? markQuizAnswer(classId, assessmentId, attemptId, questionId, to, null)
      : QuizOverrides.review(classId, assessmentId, attemptId, questionId, reason, to);
  const before = who.map(({ attemptId, review, answer }) => ({
    attemptId,
    reason: textOf(review['reason']) || null,
    points: numberOf(byHand ? answer?.['given_points'] : review['points']),
  }));
  const worth = numberOf(question['points']) ?? 0;
  last.set(quizKey(at), {
    did: { questionId, points, worth, count: who.length, words: row.words.slice(0, 40) },
    putBack: () => all(before, each => give(each.attemptId, each.reason, each.points)),
  });
  await shown(classId, () => all(who, ({ attemptId }) => give(attemptId, points === null ? null : 'answer', points)));
}

/** Null once anything else is done (`forgetRowPoints`). */
export const readRowPoints = kept(
  (classId: ClassId, assessmentId: AssessmentId): RowPoints | null =>
    last.get(quizKey({ classId, assessmentId }))?.did ?? null,
);

export function forgetRowPoints(classId: ClassId, assessmentId: AssessmentId): void {
  if (last.delete(quizKey({ classId, assessmentId }))) noteChoice();
}

export async function undoRowPoints(classId: ClassId, assessmentId: AssessmentId): Promise<void> {
  const change = last.get(quizKey({ classId, assessmentId }));
  last.delete(quizKey({ classId, assessmentId }));
  if (change) await shown(classId, change.putBack);
}

/** Back to the Key: the row's points go, those given by hand, and each student's own. Doesn't Count stays. */
export async function rowBackToKey(at: RowAt): Promise<void> {
  const { classId, assessmentId, questionId } = at;
  const found = find(at);
  if (!found) return;
  const { question, row } = found;
  const given = isByHand(question, row.who) ? row.who.filter(hasGiven) : [];
  await shown(classId, () =>
    Promise.all([
      all(given, each => markQuizAnswer(classId, assessmentId, each.attemptId, questionId, null, null)),
      all(row.who.filter(wasChanged), each =>
        QuizOverrides.review(classId, assessmentId, each.attemptId, questionId, null, null),
      ),
    ]),
  );
}

/** One comment for everyone in the row who has none, or whose is still the row's. */
export async function commentOnRow(at: RowAt, note: AnswerNote): Promise<void> {
  const { classId, assessmentId, questionId } = at;
  const who = find(at)?.row.who ?? [];
  const was = sharedNote(who).text;
  const mine = who.filter(({ review }) => !review['note'] || review['note'] === was);
  await shown(classId, () =>
    all(mine, each => QuizOverrides.note(classId, assessmentId, each.attemptId, questionId, note.text, note.onlyMe)),
  );
}

/** One private note on each student in the row, on the quiz and the question's competency. Answers how many were kept. */
export function observeRow(at: RowAt, text: string): number {
  const { classId, assessmentId } = at;
  const found = find(at);
  if (!found) return 0;
  const { question, row } = found;
  const note = { text, type: 'note', context: null, tagIds: [], starterId: null, assessmentId } as const;
  const mapLineId = question['tag_id'] ? toRowId(question['tag_id']) : null;
  return row.who.filter(
    ({ student }) =>
      addObservation(classId, { ...note, mapLineId, studentId: toStudentId(student['sid']) }) === 'added',
  ).length;
}

/** Count As Right: the answer joins the key, for whoever answers it later too. Off takes one out again: `words` says
    which of the row's. */
export async function countAsRight(at: RowAt, isOn: boolean, words = ''): Promise<void> {
  const { classId, assessmentId, questionId } = at;
  const row = find(at)?.row;
  const form = isOn ? row?.form : row?.counted.find(each => each.words === words)?.form;
  if (form === undefined || form === null) return;
  await shown(classId, () => QuizOverrides.accept(classId, assessmentId, questionId, form, isOn));
}

/* ── For the class ────────────────────────────────────────────── */

/** Gives everyone the question's points, drops it for everyone, or puts it back. A drop lowers the quiz's total at once. */
export const setForEveryone = (question: QuestionAt, to: ForEveryone): Promise<void> =>
  shown(question.classId, () => {
    const { classId, assessmentId, questionId } = question;
    const value = { fullPoints: 'full_points', dropped: 'dropped', nothing: null }[to];
    const saving: unknown = QuizOverrides.forEveryone(classId, assessmentId, questionId, value);
    QuizPiece.keepDropped(classId, assessmentId, getQuiz(classId, assessmentId));
    return saving;
  });
