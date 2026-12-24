// What stops a quiz being saved, in words for beside the field it is about.
import type { ClassId, CompetencyId, QuestionId } from '../../../data-api/ids.ts';
import type { MadeBlanks, MadeMatching, MadeNumber, MadeQuestion, MadeQuiz } from '../../../data-api/quizMade.ts';
import { acceptedAnswers, isMadeByLevel, madePoints, matchesOf } from '../../../data-api/quizMadeSave.ts';
import { takesByLevel } from '../../../data-api/quizMaking.ts';
import { blankAnswers, blankWords, quizWords, sentenceParts } from '../../../data-api/quizSentence.ts';
import { LONGEST_DESCRIPTOR, readLevelWording } from '../../../data-api/quizWording.ts';
import { MOST } from './kinds.ts';

/** The assessment the quiz is on, as its form stands. */
export interface MadeOn {
  readonly classId: ClassId;
  /** other: a rubric or a reading benchmark, which no quiz is scored by. */
  readonly scoring: 'competencies' | 'points' | 'complete' | 'other';
  readonly competencyIds: readonly CompetencyId[];
  /** Not for pairs or groups. */
  readonly isAlone: boolean;
  /** "2026-12-09", or ''. */
  readonly due: string;
  /** Its questions as saved that a student has answered. What they answered can be reworded, not added to or taken
      from. */
  readonly answered: readonly MadeQuestion[];
}

export type MadeField =
  | 'prompt'
  | 'choices'
  | 'answer'
  | 'within'
  | 'unit'
  | 'answers'
  | 'sentence'
  | 'also'
  | 'pairs'
  | 'extras'
  | 'items'
  | 'levels'
  | 'assessedBy'
  | 'competency'
  | 'points'
  | 'description';

export interface MadeProblem {
  readonly field: MadeField;
  readonly words: string;
}

const say = (field: MadeField, words: string): MadeProblem => ({ field, words });
const long = (text: string, most: number): boolean => quizWords(text).length > most;

/** The question as saved, when a student has answered it. */
export const answeredAs = ({ answered }: MadeOn, id: QuestionId | null): MadeQuestion | null =>
  answered.find(question => id !== null && question.id === id) ?? null;

const ANSWERED = 'Students have answered this question, so';

function choiceProblem({ choices, right, isMultiple }: MadeQuestion): readonly MadeProblem[] {
  const isEmpty = choices.some(({ text }) => !quizWords(text));
  const hasRight = right.some(id => choices.some(choice => choice.id === id));
  return [
    ...(isEmpty ? [say('choices', 'Write each choice, or remove the empty one.')] : []),
    ...(hasRight ? [] : [say('answer', `Choose the right ${isMultiple ? 'answers' : 'answer'}.`)]),
  ];
}

const NUMBER = /^-?(\d+(\.\d+)?|\.\d+)$/;

function numberProblems({ answer, within, unit }: MadeNumber, was: MadeNumber | undefined): readonly MadeProblem[] {
  const [typed, near] = [answer.trim(), within.trim()];
  const wrong = !typed
    ? 'Write the right answer.'
    : !NUMBER.test(typed)
      ? 'The right answer is a number, like 12.5.'
      : Math.abs(Number(typed)) > MOST.number
        ? 'The right answer can be up to 1,000,000,000,000 either way.'
        : '';
  const isNear =
    !near || (NUMBER.test(near) && Number(near) >= 0 && !near.startsWith('-') && Number(near) <= MOST.number);
  const unitWrong = long(unit, MOST.unit)
    ? 'A unit can be up to 20 characters.'
    : was && quizWords(was.unit) && !quizWords(unit)
      ? `${ANSWERED} its unit can be reworded but not removed.`
      : '';
  return [
    ...(wrong ? [say('answer', wrong)] : []),
    ...(isNear ? [] : [say('within', 'Within is a number of 0 or more. Leave it blank for exactly.')]),
    ...(unitWrong ? [say('unit', unitWrong)] : []),
  ];
}

function sentenceProblem({ sentence }: MadeBlanks, was: MadeBlanks | undefined): string {
  const words = blankWords(sentence);
  const between = sentenceParts(sentence).filter(({ blank }) => blank === null);
  if (!words.length) return 'Make a blank: put its answer in brackets, like [photosynthesis].';
  if (words.some(word => !word)) return 'Write the answer inside each pair of brackets.';
  if (words.length > MOST.blanks) return 'A sentence can have up to 20 blanks.';
  if (words.some(word => long(word, MOST.answer))) return 'A blank’s answer can be up to 200 characters.';
  if (between.some(part => /[[\]]/.test(part.words))) return 'Use brackets only round a blank’s answer.';
  if (between.some(part => part.words.length > MOST.between)) {
    return 'The words between two blanks can be up to 1,000 characters.';
  }
  if (was && was.blanks.length !== words.length) return `${ANSWERED} a blank can’t be added or removed.`;
  return '';
}

function blanksProblems(made: MadeBlanks, was: MadeBlanks | undefined): readonly MadeProblem[] {
  const wrong = sentenceProblem(made, was);
  const taken = blankWords(made.sentence).map((word, at) => blankAnswers(word, made.blanks[at]?.also ?? ''));
  const isMany = taken.some(all => all.length > MOST.answers || all.some(answer => long(answer, MOST.answer)));
  return [
    ...(wrong ? [say('sentence', wrong)] : []),
    ...(isMany ? [say('also', 'Each blank can accept up to 20 answers of up to 200 characters.')] : []),
  ];
}

const idsOf = (matching: MadeMatching): string =>
  JSON.stringify([
    matching.pairs.map(({ id }) => id).sort(),
    matchesOf(matching)
      .matches.map(({ id }) => id)
      .sort(),
  ]);

/** Two pairs that shared one match when saved, and read differently now. Students' answers name that match. */
function splitPairs({ pairs }: MadeMatching): string {
  for (const [at, pair] of pairs.entries()) {
    const other = pairs.findIndex(
      each =>
        each !== pair &&
        pair.savedMatch &&
        each.savedMatch === pair.savedMatch &&
        quizWords(each.match) !== quizWords(pair.match),
    );
    if (other >= 0) {
      return `${ANSWERED} pairs ${at + 1} and ${other + 1} keep the match they share. Word both matches the same.`;
    }
  }
  return '';
}

function pairsProblem(made: MadeMatching, was: MadeMatching | undefined): string {
  const { pairs, canRepeat } = made;
  const matches = pairs.map(({ match }) => quizWords(match));
  if (pairs.some(({ prompt, match }) => !quizWords(prompt) || !quizWords(match))) {
    return 'Write each prompt and its match.';
  }
  if (pairs.some(({ prompt, match }) => long(prompt, MOST.choice) || long(match, MOST.choice))) {
    return 'A prompt or a match can be up to 300 characters.';
  }
  if (!canRepeat && new Set(matches).size < matches.length) {
    return 'Each match is used once. Turn on Matches Can Repeat to use one for two prompts.';
  }
  if (was && idsOf(was) !== idsOf(made)) {
    return splitPairs(made) || `${ANSWERED} a pair or a match can’t be added or removed.`;
  }
  return '';
}

function extrasProblem(made: MadeMatching): string {
  const extras = made.extras.map(({ text }) => quizWords(text));
  const matches = made.pairs.map(({ match }) => quizWords(match));
  if (extras.some(text => !text)) return 'Write each extra match, or remove it.';
  if (extras.some(text => long(text, MOST.choice))) return 'An extra match can be up to 300 characters.';
  if (extras.some(text => matches.includes(text))) return 'An extra match can’t be the same as a match.';
  if (matchesOf(made).matches.length > MOST.choices) {
    return 'A question can have up to 20 matches, extra matches included.';
  }
  return '';
}

function itemsProblem({ choices }: MadeQuestion, was: MadeQuestion | null): string {
  const items = choices.map(({ text }) => quizWords(text));
  const ids = (all: MadeQuestion['choices']) =>
    all
      .map(({ id }) => id)
      .sort()
      .join();
  if (items.some(text => !text)) return 'Write each item, or remove the empty one.';
  if (items.some(text => long(text, MOST.choice))) return 'An item can be up to 300 characters.';
  if (new Set(items).size < items.length) return 'Two items read the same. Make each one different.';
  return was && ids(was.choices) !== ids(choices) ? `${ANSWERED} an item can’t be added or removed.` : '';
}

function levelProblems(question: MadeQuestion, on: MadeOn): readonly MadeProblem[] {
  if (!isMadeByLevel(question)) return [];
  const { competencyId, text } = question;
  const descriptors = text.descriptors ?? readLevelWording(on.classId, competencyId).descriptors;
  const isShort = descriptors.some(words => !quizWords(words) || long(words, LONGEST_DESCRIPTOR));
  const hasCompetency = competencyId !== null && on.competencyIds.includes(competencyId);
  const isOffered = takesByLevel(on.classId, on.scoring === 'competencies');
  return [
    ...(isShort ? [say('levels', 'Write each level’s descriptor, up to 300 characters.')] : []),
    ...(hasCompetency ? [] : [say('competency', 'By Level needs a competency. Choose one, or choose Points.')]),
    ...(isOffered
      ? []
      : [say('assessedBy', 'By Level counts only on Competencies scoring outside a Letter class. Choose Points.')]),
  ];
}

const one = (field: MadeField, words: string): readonly MadeProblem[] => (words ? [say(field, words)] : []);

function kindProblems(question: MadeQuestion, on: MadeOn): readonly MadeProblem[] {
  const was = answeredAs(on, question.id);
  switch (question.kind) {
    case 'choice':
      return choiceProblem(question);
    case 'true_false':
      return one('answer', question.isTrue === null ? 'Choose True or False.' : '');
    case 'number':
      return numberProblems(question.number, was?.number);
    case 'short':
      return one('answers', acceptedAnswers(question.short.answers).length ? '' : 'Write an accepted answer.');
    case 'blanks':
      return blanksProblems(question.blanks, was?.blanks);
    case 'match':
      return [
        ...one('pairs', pairsProblem(question.matching, was?.matching)),
        ...one('extras', extrasProblem(question.matching)),
      ];
    case 'order':
      return one('items', itemsProblem(question, was));
    case 'text':
      return levelProblems(question, on);
  }
}

/** Everything wrong with a question, the first to put right first. */
export function problemsOf(question: MadeQuestion, on: MadeOn): readonly MadeProblem[] {
  const { prompt, picture } = question;
  const points = madePoints(question);
  const isUndescribed = picture?.description !== null && picture !== null && !quizWords(picture.description);
  return [
    ...one('prompt', quizWords(prompt) ? '' : 'Write the question.'),
    ...kindProblems(question, on),
    ...one('description', isUndescribed ? 'Write a Description for Screen Readers.' : ''),
    ...one('points', points === null || points > MOST.points ? 'Points are a whole number from 0 to 100.' : ''),
  ];
}

export interface PassageProblems {
  readonly title: string;
  readonly text: string;
  readonly questions: string;
}

export function passageProblems({ questions, passages }: MadeQuiz, id: string): PassageProblems {
  const { title = '', text = '' } = passages.find(passage => passage.id === id) ?? {};
  const hasQuestion = questions.some(({ passageId }) => passageId === id);
  return {
    title: quizWords(title) ? '' : 'Write the passage’s title.',
    text: quizWords(text) ? '' : 'Write or paste the passage.',
    questions: hasQuestion ? '' : 'Add a question under this passage.',
  };
}

export const firstProblem = ({ title, text, questions }: PassageProblems): string => title || text || questions;

/** What the quiz is worth in all. */
export const totalPoints = ({ questions }: MadeQuiz): number =>
  questions.reduce((sum, question) => sum + (madePoints(question) ?? 0), 0);

export const needsLastDay = ({ settings }: MadeQuiz, { due }: MadeOn): boolean =>
  Boolean(due) && settings.afterDue === 'until' && !settings.openUntil;

/** What stops the whole quiz, apart from any one question. */
export function quizProblem(quiz: MadeQuiz, on: MadeOn): string {
  if (!on.isAlone) {
    return 'A quiz is for students working on their own. Choose Individual under Students, or another answer above.';
  }
  if (on.scoring === 'other') {
    return 'A quiz is scored by Competencies, Points or Complete/Incomplete. Choose one under Scoring, or another answer above.';
  }
  if (!quiz.questions.length) return 'Add a question, or choose another answer above.';
  if (on.scoring === 'points') {
    const total = totalPoints(quiz);
    if (total <= 0) return 'On Points, give at least one question some points.';
    if (total > MOST.total) return 'On Points, a quiz can be worth up to 9,999 points in all.';
  }
  const isUnfinished = quiz.passages.some(({ id }) => firstProblem(passageProblems(quiz, id)) !== '');
  return isUnfinished ? 'Finish each passage: its title, the passage, and a question under it.' : '';
}
