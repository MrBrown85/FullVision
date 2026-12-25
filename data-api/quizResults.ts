// How the class did on each question of a quiz, for Class Results: the try that counts of each student, less those
// Excused. The counts and the wrong answer picked most are today's panel's (teacher/class-results-quiz.ts). Nothing here
// saves, and nothing in it names a student.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, PictureId, QuestionId } from './ids.ts';
import { toPictureId, toQuestionId } from './ids.ts';
import './layer.ts';
import { quizBlanksRight, quizByLevel, quizMatchRight, quizOrderRight, quizSpelled } from '../shared/calc.ts';
import { scoreLevelText } from '../shared/constants.ts';
import { getQuiz } from '../shared/data-quizzes.ts';
import { quizBlankIds } from '../shared/quiz-blanks.ts';
import { quizMatchItems, quizMatchWords } from '../shared/quiz-match.ts';
import { QuizModel } from '../shared/quiz-model.ts';
import { quizOrderForm, quizOrderText } from '../shared/quiz-order.ts';
import { quizAnswerText } from '../shared/quiz-try-rules.ts';
import { pieceOf } from './piece.ts';
import { questionsOf } from './quizMarks.ts';
import type { Entry, Row } from './quizRows.ts';
import { layoutOf } from './quizRows.ts';

/** How many were given one level. */
interface QuestionLevel {
  readonly level: number;
  readonly name: string;
  readonly count: number;
}

interface WrongPick {
  /** A choice, a word in a blank, "Chloroplast → Stores water", or two steps in the wrong order. */
  readonly words: string;
  readonly count: number;
}

export interface QuestionResult {
  readonly id: QuestionId;
  readonly number: number;
  readonly prompt: string;
  /** The passage it sits under. '' for none. */
  readonly passage: string;
  readonly picture: PictureId | null;
  /** '' for none. */
  readonly competency: string;
  readonly isDropped: boolean;
  /** Everyone was given its points. The counts are what the students really answered. */
  readonly isFullPoints: boolean;
  readonly right: number;
  readonly partly: number;
  /** By level, those with no answer. */
  readonly wrong: number;
  readonly waiting: number;
  /** None but for a question assessed by level, which has no share right. */
  readonly levels: readonly QuestionLevel[];
  /** Of those assessed. Null for none. */
  readonly percent: number | null;
  readonly mostWrong: WrongPick | null;
}

const resultOf = ({ mark }: Entry): string => textOf(mark['result']);

/** Marked again as if the question had not been given to everyone. */
function plainly(question: Fields, entry: Entry): Entry {
  if (question['for_everyone'] !== 'full_points' || resultOf(entry) === 'out') return entry;
  const tries = listOf(fieldsOf(entry.student['row'])['tries']).map(fieldsOf);
  const own = tries.filter(each => each['attempt_id'] === entry.attemptId);
  return { ...entry, mark: fieldsOf(QuizModel.markPlain(question, own)) };
}

/** The first of the most. */
const most = (picks: readonly WrongPick[]): WrongPick | null =>
  picks.reduce<WrongPick | null>((best, pick) => (!best || pick.count > best.count ? pick : best), null);

/** Counted by what is the same, in the words first met. */
function tally(picks: readonly { readonly key: string; readonly words: string }[]): WrongPick | null {
  const by = new Map<string, WrongPick>();
  for (const { key, words } of picks) {
    const had = by.get(key);
    by.set(key, { words: had?.words ?? words, count: (had?.count ?? 0) + 1 });
  }
  return most([...by.values()]);
}

/** The step an answer puts just after another where the right order has a different one. */
function wrongSteps(question: Fields, { answer }: Entry) {
  const { choices } = question;
  const said = listOf(quizOrderForm({ choices }, answer?.['answer'])).map(textOf);
  if (!said.length) return [];
  const right = listOf(fieldsOf(quizOrderRight(question, said, fieldsOf(question['key'])))['ids']);
  return said.slice(0, -1).flatMap((id, at) => {
    const next = said[at + 1] ?? '';
    if (right.includes(id)) return [];
    return { key: `${id}|${next}`, words: `${quizOrderText({ choices }, id)} → ${quizOrderText({ choices }, next)}` };
  });
}

/** The words in a blank, or the match for a prompt, that the key doesn't take there. An empty one is no pick. */
function wrongParts(question: Fields, { answer }: Entry) {
  const { kind, body, choices } = question;
  const isMatch = kind === 'match';
  const [given, key] = [fieldsOf(answer?.['answer']), fieldsOf(question['key'])];
  if (!answer?.['answer']) return [];
  const right = listOf(fieldsOf((isMatch ? quizMatchRight : quizBlanksRight)(question, given, key))['ids']);
  const items = listOf(quizMatchItems(body)).map(fieldsOf);
  const ids = isMatch ? items.map(({ id }) => textOf(id)) : listOf(quizBlankIds(body)).map(textOf);
  return ids.flatMap(id => {
    const said = isMatch ? textOf(given[id]) : textOf(quizAnswerText(given[id]));
    if (!said || right.includes(id)) return [];
    if (!isMatch) return { key: `${id}|${quizSpelled(said, fieldsOf(key['rules']))}`, words: said };
    const own = items.filter(item => item['id'] === id).map(item => ({ id, text: textOf(item['text']) }));
    return { key: `${id}|${said}`, words: textOf(quizMatchWords({ choices, body: { items: own } }, { [id]: said })) };
  });
}

/** Answers marked Not Right alone: one To Assess, or partly right, is no wrong pick. A Text question names none. */
function mostWrong(question: Fields, entries: readonly Entry[], rows: readonly Row[]): WrongPick | null {
  const { kind } = question;
  const counted = entries.filter(entry => resultOf(entry) !== 'out');
  if (kind === 'text') return null;
  if (kind === 'order') return tally(counted.flatMap(entry => wrongSteps(question, entry)));
  if (kind === 'blanks' || kind === 'match') return tally(counted.flatMap(entry => wrongParts(question, entry)));
  const wrong = new Set(entries.filter(entry => resultOf(entry) === 'wrong').map(({ attemptId }) => attemptId));
  const each = rows.flatMap(row => (row.others.length ? row.others : [row])).filter(({ id }) => id !== 'none');
  const picks = each.map(({ words, who }) => ({
    words,
    count: who.filter(({ attemptId }) => wrong.has(attemptId)).length,
  }));
  return most(picks.filter(({ count }) => count > 0));
}

const LEVELS = [1, 2, 3, 4] as const;

function resultFor(model: Fields, question: Fields, place: number): QuestionResult {
  const { entries: all, rows } = layoutOf(model, question);
  const entries = all.map(entry => plainly(question, entry));
  const count = (...results: readonly string[]) => entries.filter(entry => results.includes(resultOf(entry))).length;
  const known = ['right', 'partly', 'waiting', 'level', 'out'];
  const [right, partly, waiting] = [count('right'), count('partly'), count('waiting')];
  const wrong = entries.length - count(...known);
  const isByLevel = quizByLevel(question);
  const atLevel = (level: number) => entries.filter(({ mark }) => numberOf(mark['level']) === level).length;
  const named = (list: unknown, id: unknown) =>
    listOf(list)
      .map(fieldsOf)
      .find(each => id && each['id'] === id) ?? {};
  const { passages } = getQuiz(textOf(model['cid']), textOf(model['aid'])) ?? {};
  const { picture } = fieldsOf(question['body']);
  const assessed = right + partly + wrong;
  return {
    id: toQuestionId(question['id']),
    number: place + 1,
    prompt: textOf(question['prompt']),
    passage: textOf(named(passages, question['passage_id'])['title']),
    picture: picture ? toPictureId(picture) : null,
    competency: textOf(named(model['tags'], question['tag_id'])['name']),
    isDropped: question['for_everyone'] === 'dropped',
    isFullPoints: question['for_everyone'] === 'full_points',
    right,
    partly,
    wrong,
    waiting,
    levels: isByLevel ? LEVELS.map(level => ({ level, name: scoreLevelText(level, 0), count: atLevel(level) })) : [],
    percent: assessed && !isByLevel ? Math.round((100 * right) / assessed) : null,
    mostWrong: mostWrong(question, entries, rows),
  };
}

/** None for work with no quiz, and until its answers are here (`loadQuizAnswers`). */
export const readQuestionResults = kept((classId: ClassId, assessmentId: AssessmentId): readonly QuestionResult[] => {
  const model = fieldsOf(pieceOf(classId, assessmentId) && QuizModel.model(classId, assessmentId));
  return questionsOf(model).map((question, place) => resultFor(model, question, place));
});
