// A student's answers on a quiz, each with how it is marked. layer/grades/ marks them. The words for an answer are the
// ones today's card says (teacher/quiz-results.ts, answerText and rightText).
import type { Fields } from './check.ts';
import { fieldsOf, handBack, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AttemptId, QuestionId } from './ids.ts';
import { toAttemptId, toQuestionId } from './ids.ts';
import './layer.ts';
import { isByLevel as isLevelled } from '../layer/grades/quiz.ts';
import { formatPoints, scoreLevelText } from '../shared/constants.ts';
import { quizBlanksWords } from '../shared/quiz-blanks.ts';
import { quizMatchWords } from '../shared/quiz-match.ts';
import { quizNumberWords } from '../shared/quiz-number.ts';
import { quizOrderWords } from '../shared/quiz-order.ts';
import { askedOf } from './quizAsked.ts';
import { plainMark } from './quizModel.ts';

export const RESULTS = ['right', 'partly', 'wrong', 'waiting', 'out', 'level'] as const;
/** level: a written answer given a level, not points. out: it doesn't count for this student, or for anyone. */
export type AnswerResult = 'right' | 'partly' | 'wrong' | 'waiting' | 'out' | 'level';
type FixResult = 'right' | 'wrong' | 'ignored';

export interface QuizAnswer {
  readonly id: QuestionId;
  /** Its place in the quiz as the teacher wrote it, whatever order the student saw. */
  readonly number: number;
  readonly prompt: string;
  /** '' when it was left blank. */
  readonly said: string;
  readonly mark: AnswerMark;
  /** Null when the student sent none. */
  readonly fix: AnswerFix | null;
  readonly work: AnswerWork;
}

/** A comment on an answer. onlyMe: it never reaches the student. */
export interface AnswerNote {
  readonly text: string;
  readonly onlyMe: boolean;
}

/** What the teacher can do to an answer, and has done. */
interface AnswerWork {
  /** The try it is on. */
  readonly attemptId: AttemptId;
  /** What the question is worth. */
  readonly worth: number;
  /** What only the teacher can give it. Nothing for an answer the key marks. */
  readonly takes: 'points' | 'level' | 'nothing';
  /** The points it has in its box: given by hand, or changed for this student. Null while it waits. They may be more than
      it is worth now. */
  readonly given: number | null;
  /** This student has points of their own on it, in place of the key's (Change Points). */
  readonly isChanged: boolean;
  readonly canChange: boolean;
  /** Whether it can be taken out of this student's total, or put back. */
  readonly canLeaveOut: boolean;
  /** What each level means, Emerging first, on a question assessed by level. */
  readonly descriptors: readonly string[];
  readonly note: AnswerNote;
  /** The question changed after they answered it, and they never saw the new words. */
  readonly isBeforeChange: boolean;
}

/** What the student sent instead once the quiz came back (Corrections). */
interface AnswerFix {
  readonly said: string;
  /** What they say went wrong: "Slip". */
  readonly why: string;
  /** right: it gives the quiz's Points Back, which may be none. ignored: the teacher decided this answer, or no fix
      counts for it. */
  readonly result: FixResult;
}

/** Not for a Complete/Incomplete quiz, which marks nothing right or wrong. */
interface AnswerMark {
  readonly result: AnswerResult;
  /** "2 / 3". '' for a written answer assessed by level. */
  readonly points: string;
  /** 1 to 4 for a written answer given a level, 0 for any other. */
  readonly level: number;
  readonly levelName: string;
  /** The key's answer. '' where the student's was right or their fix is, where the answer doesn't count, and where the key
      has none. */
  readonly rightAnswer: string;
  /** Everyone was given this question's points. Never on an answer that doesn't count. */
  readonly isFullPoints: boolean;
}

/** "3 / 4", and "0 / 0" for a question worth nothing. */
export const outOf = (earned: unknown, possible: unknown): string =>
  `${formatPoints(numberOf(earned) ?? 0)} / ${formatPoints(numberOf(possible) ?? 0)}`;

/** The questions still in the quiz, in the teacher's order. */
export const questionsOf = (model: Fields): readonly Fields[] =>
  listOf(model['questions'])
    .map(fieldsOf)
    .filter(question => !question['archived_at']);

function choiceWords(question: Fields, answer: unknown): string {
  const picked = listOf(answer);
  const choices = listOf(question['choices']).map(fieldsOf);
  return choices.flatMap(({ id, text }) => (picked.includes(id) ? [textOf(text)] : [])).join('; ');
}

/** What was answered, or what the key takes. */
export function wordsOf(question: Fields, answer: unknown): string {
  if (answer === null) return '';
  const { kind, body, choices } = question;
  switch (kind) {
    case 'choice':
      return choiceWords(question, answer);
    case 'true_false':
      return typeof answer === 'boolean' ? (answer ? 'True' : 'False') : '';
    case 'match':
      return quizMatchWords(handBack({ body, choices }), answer);
    case 'order':
      return quizOrderWords(handBack({ choices }), answer);
    case 'blanks':
      return quizBlanksWords(handBack(body), answer);
    default:
      return textOf(answer).trim();
  }
}

function keyWords(question: Fields): string {
  const { answer, tolerance } = fieldsOf(question['key']);
  const { kind, body } = question;
  if (kind === 'text') return '';
  if (kind === 'short') return listOf(answer).map(textOf).join('; ');
  if (kind !== 'number') return wordsOf(question, answer);
  return quizNumberWords(handBack({ body }), answer) + (tolerance ? `, give or take ${textOf(tolerance)}` : '');
}

/** With Full Points for everyone every answer counts as right, so this one is marked again without them. */
const plainResult = (question: Fields, sent: Fields): unknown => plainMark(question, sent)['result'];

function markOf(question: Fields, sent: Fields, { questions, fixed }: Fields): AnswerMark {
  const id = textOf(question['id']);
  const { earned, level, result: how } = fieldsOf(fieldsOf(questions)[id]);
  const isByLevel = isLevelled(askedOf(question)); // it has no points, so none can be given
  const isFullPoints = question['for_everyone'] === 'full_points' && !isByLevel && how !== 'out';
  const result = oneOf(how, RESULTS) ?? 'waiting';
  const isFixed = fieldsOf(fixed)[id] === 'back';
  const isRight = isFixed || (isFullPoints ? plainResult(question, sent) : result) === 'right';
  return {
    result,
    points: isByLevel ? '' : outOf(earned, question['points']),
    level: numberOf(level) ?? 0,
    levelName: scoreLevelText(level),
    rightAnswer: isRight || result === 'out' ? '' : keyWords(question),
    isFullPoints,
  };
}

function fixOf(question: Fields, sent: Fields, { fixed }: Fields): AnswerFix | null {
  const id = question['id'];
  const fix = listOf(sent['fixes'])
    .map(fieldsOf)
    .find(each => each['question_id'] === id);
  if (!fix) return null;
  const how = fieldsOf(fixed)[textOf(id)];
  return {
    said: wordsOf(question, fix['answer']),
    why: textOf(fix['why']),
    result: how === 'back' ? 'right' : how === 'not_right' ? 'wrong' : 'ignored',
  };
}

export const noteOf = (review: Fields): AnswerNote => ({
  text: textOf(review['note']),
  onlyMe: review['note_only_me'] === true,
});

/** Given points by hand: a Text answer, or one the key leaves to the teacher, once it has some too. */
const isByHand = (kind: unknown, one: Fields, result: AnswerResult): boolean =>
  kind === 'text' ||
  ((kind === 'short' || kind === 'number') && (result === 'waiting' || numberOf(one['given_points']) !== null));

function workOf(
  question: Fields,
  sent: Fields,
  one: Fields | undefined,
  mark: AnswerMark,
  earned: unknown,
): AnswerWork {
  const { id, kind, points, for_everyone: forEveryone } = question;
  const review = reviewOf(sent, id);
  const isByLevel = isLevelled(askedOf(question));
  const isChanged = review['reason'] === 'changed';
  const isOut = mark.result === 'out';
  const takes =
    !one || isOut ? 'nothing' : isByLevel ? 'level' : isByHand(kind, one, mark.result) ? 'points' : 'nothing';
  return {
    attemptId: toAttemptId(sent['attempt_id']),
    worth: numberOf(points) ?? 0,
    takes,
    given: isChanged || takes !== 'points' ? numberOf(earned) : numberOf(one?.['given_points']),
    isChanged: isChanged && !isOut,
    canChange: one !== undefined && takes === 'nothing' && !isOut && forEveryone !== 'dropped',
    canLeaveOut: one !== undefined && forEveryone !== 'dropped',
    descriptors: isByLevel ? listOf(fieldsOf(question['body'])['levels']).map(textOf) : [],
    note: noteOf(review),
    isBeforeChange: one?.['before_change'] === true,
  };
}

/** The teacher's review of one answer of a try. */
export const reviewOf = (sent: Fields, questionId: unknown): Fields =>
  listOf(sent['reviews'])
    .map(fieldsOf)
    .find(each => each['question_id'] === questionId) ?? {};

/** One try's answers. `sent`: as the student sent it. `marked`: as it is marked. */
export function answersOf(questions: readonly Fields[], sent: Fields, marked: Fields): readonly QuizAnswer[] {
  const given = listOf(sent['answers']).map(fieldsOf);
  return questions.map((question, place) => {
    const one = given.find(each => each['question_id'] === question['id']);
    const mark = markOf(question, sent, marked);
    const { earned } = fieldsOf(fieldsOf(marked['questions'])[textOf(question['id'])]);
    return {
      id: toQuestionId(question['id']),
      number: place + 1,
      prompt: textOf(question['prompt']),
      said: one ? wordsOf(question, one['answer']) : '',
      mark,
      fix: fixOf(question, sent, marked),
      work: workOf(question, sent, one, mark, earned),
    };
  });
}
