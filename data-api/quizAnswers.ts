// A student's answers on a quiz, each with how it is marked. The marks are calc.ts's. The words for an answer are the
// ones today's card says (teacher/quiz-results.ts, answerText and rightText).
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { QuestionId } from './ids.ts';
import { toQuestionId } from './ids.ts';
import {
  formatPoints,
  QuizModel,
  quizBlanksWords,
  quizMatchWords,
  quizNumberWords,
  quizOrderWords,
  scoreLevelText,
} from './layer.ts';

/** level: a written answer given a level, not points. out: it doesn't count for this student, or for anyone. */
export const RESULTS = ['right', 'partly', 'wrong', 'waiting', 'out', 'level'] as const;

export interface QuizAnswer {
  readonly id: QuestionId;
  /** Its place in the quiz as the teacher wrote it, whatever order the student saw. */
  readonly number: number;
  readonly prompt: string;
  /** '' when it was left blank. */
  readonly said: string;
  readonly mark: AnswerMark;
}

/** Not for a Complete/Incomplete quiz, which marks nothing right or wrong. */
export interface AnswerMark {
  readonly result: (typeof RESULTS)[number];
  /** "2 / 3". */
  readonly points: string;
  /** 1 to 4 for a written answer given a level, 0 for any other. */
  readonly level: number;
  readonly levelName: string;
  /** The key's answer, where the student's was not right. '' when it was, and when there is none to say. */
  readonly rightAnswer: string;
  /** Everyone was given this question's points. */
  readonly isFullPoints: boolean;
}

type Fields = Readonly<Record<string, unknown>>;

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
function wordsOf(question: Fields, answer: unknown): string {
  const { kind, body, choices } = question;
  switch (kind) {
    case 'choice':
      return choiceWords(question, answer);
    case 'true_false':
      return typeof answer === 'boolean' ? (answer ? 'True' : 'False') : '';
    case 'match':
      return quizMatchWords({ body, choices }, answer);
    case 'order':
      return quizOrderWords({ choices }, answer);
    case 'blanks':
      return quizBlanksWords(body, answer);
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
  return quizNumberWords({ body }, answer) + (tolerance ? `, give or take ${textOf(tolerance)}` : '');
}

/** With Full Points for everyone every answer counts as right, so this one is marked again without them. */
const plainResult = (question: Fields, sent: Fields): unknown => fieldsOf(QuizModel.markPlain(question, [sent])).result;

function markOf(question: Fields, sent: Fields, marked: unknown): AnswerMark {
  const { earned, level, result: how } = fieldsOf(marked);
  const isFullPoints = question['for_everyone'] === 'full_points';
  const result = oneOf(how, RESULTS) ?? 'waiting';
  const isRight = (isFullPoints ? plainResult(question, sent) : result) === 'right';
  return {
    result,
    points: outOf(earned, question['points']),
    level: numberOf(level) ?? 0,
    levelName: scoreLevelText(level),
    rightAnswer: isRight || result === 'out' ? '' : keyWords(question),
    isFullPoints,
  };
}

/** One try's answers. `sent`: as the student sent it. `marks`: calc.ts's, by question. */
export function answersOf(questions: readonly Fields[], sent: Fields, marks: Fields): readonly QuizAnswer[] {
  const given = listOf(sent['answers']).map(fieldsOf);
  return questions.map((question, place) => {
    const one = given.find(each => each['question_id'] === question['id']);
    return {
      id: toQuestionId(question['id']),
      number: place + 1,
      prompt: textOf(question['prompt']),
      said: one ? wordsOf(question, one['answer']) : '',
      mark: markOf(question, sent, marks[textOf(question['id'])]),
    };
  });
}
