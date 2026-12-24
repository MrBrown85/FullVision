// A quiz as the teacher makes it: each question with every kind's own part, so changing its kind and back loses nothing,
// and the settings. quizMadeSave.ts puts it as the server takes it. What stops a save is a page rule
// (features/quizzes/model/problems.ts).
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { CompetencyId, PictureId, QuestionId } from './ids.ts';
import { toCompetencyId, toPictureId, toQuestionId } from './ids.ts';
import './layer.ts';
import { quizNewId } from '../shared/data-quizzes.ts';
import { quizBlankIds } from '../shared/quiz-blanks.ts';
import { quizMatchItems } from '../shared/quiz-match.ts';

export const QUESTION_KINDS = ['choice', 'short', 'true_false', 'number', 'text', 'blanks', 'match', 'order'] as const;
export type QuestionKind = 'choice' | 'short' | 'true_false' | 'number' | 'text' | 'blanks' | 'match' | 'order';

/** A choice, an item to put in order, or an extra match. */
export interface MadeChoice {
  readonly id: string;
  readonly text: string;
}

export interface MadeSpelling {
  readonly ignoresCapitals: boolean;
  readonly ignoresSpaces: boolean;
  readonly ignoresAccents: boolean;
}

/** What happens to an answer the key can't tell. */
export type WhenUnsure = 'wrong' | 'assess';

/** As typed. */
export interface MadeNumber {
  readonly answer: string;
  readonly within: string;
  readonly unit: string;
  readonly takesFractions: boolean;
  readonly needsUnit: boolean;
  readonly missingUnit: WhenUnsure;
}

export interface MadeShort {
  readonly answers: readonly string[];
  readonly spelling: MadeSpelling;
  readonly others: WhenUnsure;
}

export interface MadeBlank {
  readonly id: string;
  /** As typed: more answers, with commas between. */
  readonly also: string;
}

export interface MadeBlanks {
  readonly sentence: string;
  /** One for each pair of brackets. */
  readonly blanks: readonly MadeBlank[];
  readonly spelling: MadeSpelling;
  readonly hasBank: boolean;
}

export interface MadePair {
  readonly id: string;
  readonly prompt: string;
  readonly matchId: string;
  readonly match: string;
  /** The match it had when saved, which other pairs may share. '' for none. */
  readonly savedMatch: string;
}

export interface MadeMatching {
  readonly pairs: readonly MadePair[];
  readonly extras: readonly MadeChoice[];
  readonly canRepeat: boolean;
  /** A share of the points for each pair, or all or nothing. */
  readonly isEach: boolean;
}

export interface MadeText {
  readonly isLong: boolean;
  readonly isByLevel: boolean;
  /** Each level's descriptor, Emerging first. Null until the teacher writes one: then they are the competency's own. */
  readonly descriptors: readonly string[] | null;
}

export interface MadePicture {
  readonly id: PictureId;
  /** Null while this device hasn't read it. */
  readonly description: string | null;
}

export interface MadeQuestion {
  /** What the list knows it by, saved or not. */
  readonly key: string;
  /** Null until it is saved. */
  readonly id: QuestionId | null;
  readonly kind: QuestionKind;
  readonly prompt: string;
  /** As typed. */
  readonly points: string;
  readonly competencyId: CompetencyId | null;
  /** The passage it sits under. */
  readonly passageId: string | null;
  readonly explanation: string;
  readonly picture: MadePicture | null;
  /** Of a Choice, and the items of an Ordering in their right order. */
  readonly choices: readonly MadeChoice[];
  readonly isMultiple: boolean;
  /** The right choices. */
  readonly right: readonly string[];
  readonly isTrue: boolean | null;
  readonly number: MadeNumber;
  readonly short: MadeShort;
  readonly blanks: MadeBlanks;
  readonly matching: MadeMatching;
  readonly text: MadeText;
  /** An Ordering gives a share for each neighbouring pair kept in order, or all or nothing. */
  readonly isPartial: boolean;
}

export interface MadePassage {
  readonly id: string;
  readonly title: string;
  readonly text: string;
}

export type AfterDue = 'stop' | 'until' | 'keep' | 'term';
export type QuizShows = 'grade' | 'right' | 'answers';
export type QuizCorrections = 'nothing' | 'half' | 'all';

export interface QuizSettings {
  readonly shufflesQuestions: boolean;
  readonly shufflesChoices: boolean;
  /** 1, 2, or 0 for as many as they like. */
  readonly tries: number;
  readonly counts: 'best' | 'latest';
  readonly shows: QuizShows;
  readonly showsTotal: boolean;
  readonly afterDue: AfterDue;
  /** "2026-12-09", or ''. */
  readonly openUntil: string;
  /** Null for none. */
  readonly corrections: QuizCorrections | null;
}

export interface MadeQuiz {
  readonly settings: QuizSettings;
  readonly questions: readonly MadeQuestion[];
  readonly passages: readonly MadePassage[];
}

export const newChoice = (text = ''): MadeChoice => ({ id: quizNewId(), text });
export const newPair = (): MadePair => ({
  id: quizNewId(),
  prompt: '',
  matchId: quizNewId(),
  match: '',
  savedMatch: '',
});
export const newPassage = (): MadePassage => ({ id: quizNewId(), title: '', text: '' });

const SPELLING: MadeSpelling = { ignoresCapitals: true, ignoresSpaces: true, ignoresAccents: false };

/** A Choice with two empty choices, worth 1 point, and each other kind as it starts. */
export const newQuestion = (kind: QuestionKind, competencyId: CompetencyId | null): MadeQuestion => ({
  key: quizNewId(),
  id: null,
  kind,
  prompt: '',
  points: '1',
  competencyId,
  passageId: null,
  explanation: '',
  picture: null,
  choices: [newChoice(), newChoice()],
  isMultiple: false,
  right: [],
  isTrue: null,
  number: { answer: '', within: '', unit: '', takesFractions: false, needsUnit: false, missingUnit: 'assess' },
  short: { answers: [''], spelling: SPELLING, others: 'assess' },
  blanks: { sentence: '', blanks: [], spelling: SPELLING, hasBank: false },
  matching: { pairs: [newPair(), newPair()], extras: [], canRepeat: false, isEach: true },
  text: { isLong: true, isByLevel: false, descriptors: null },
  isPartial: true,
});

/** One try, shuffled, right answers shown on return, and closed after the due date. */
export const newQuiz = (question: MadeQuestion): MadeQuiz => ({
  settings: {
    shufflesQuestions: true,
    shufflesChoices: true,
    tries: 1,
    counts: 'best',
    shows: 'answers',
    showsTotal: false,
    afterDue: 'stop',
    openUntil: '',
    corrections: null,
  },
  questions: [question],
  passages: [],
});

/* ── From what is saved ───────────────────────────────────────── */

const spellingFrom = (rules: Fields): MadeSpelling => ({
  ignoresCapitals: rules['ignore_caps'] === true,
  ignoresSpaces: rules['ignore_spaces'] === true,
  ignoresAccents: rules['ignore_accents'] === true,
});

const choicesFrom = (given: unknown): readonly MadeChoice[] =>
  listOf(given)
    .map(fieldsOf)
    .map(({ id, text }) => ({ id: textOf(id), text: textOf(text) }));

function numberFrom(body: Fields, rules: Fields, key: Fields): MadeNumber {
  return {
    answer: textOf(key['answer']),
    within: textOf(key['tolerance']),
    unit: textOf(body['unit']),
    takesFractions: body['fractions'] === true,
    needsUnit: rules['unit_required'] === true,
    missingUnit: rules['missing_unit'] === 'wrong' ? 'wrong' : 'assess',
  };
}

function blanksFrom(body: Fields, rules: Fields, key: Fields): MadeBlanks {
  const answers = fieldsOf(key['answer']);
  const answersOf = (id: string) => listOf(answers[id]).map(textOf);
  return {
    sentence: listOf(body['parts'])
      .map(part => (typeof part === 'string' ? part : `[${answersOf(textOf(fieldsOf(part)['id']))[0] ?? ''}]`))
      .join(''),
    blanks: listOf(quizBlankIds(body))
      .map(textOf)
      .map(id => ({ id, also: answersOf(id).slice(1).join(', ') })),
    spelling: spellingFrom(rules),
    hasBank: Array.isArray(body['bank']),
  };
}

/** Pairs that share a match each get one of their own but the first, so one reworded later is a match of its own. */
function matchingFrom(body: Fields, rules: Fields, key: Fields, all: readonly MadeChoice[]): MadeMatching {
  const answers = fieldsOf(key['answer']);
  const seen = new Set<string>();
  const pairs = listOf(quizMatchItems(body))
    .map(fieldsOf)
    .map(({ id, text }) => {
      const saved = textOf(answers[textOf(id)]);
      const matchId = saved && !seen.has(saved) ? saved : quizNewId();
      seen.add(saved);
      const match = all.find(choice => choice.id === saved)?.text ?? '';
      return { id: textOf(id), prompt: textOf(text), matchId, match, savedMatch: saved };
    });
  return {
    pairs,
    extras: all.filter(({ id }) => !seen.has(id)),
    canRepeat: Boolean(body['reuse']),
    isEach: rules['score'] !== 'all',
  };
}

function questionFrom(row: Fields): MadeQuestion {
  const kind = oneOf(row['kind'], QUESTION_KINDS) ?? 'choice';
  const key = fieldsOf(row['key']);
  const [body, rules, answer] = [fieldsOf(row['body']), fieldsOf(key['rules']), key['answer']];
  const start = newQuestion(kind, row['tag_id'] ? toCompetencyId(row['tag_id']) : null);
  const choices = choicesFrom(row['choices']);
  const levels = listOf(body['levels']).map(textOf);
  const isByLevel = levels.length === 4;
  const picture = body['picture'];
  return {
    ...start,
    ...(row['id'] ? { id: toQuestionId(row['id']), key: textOf(row['id']) } : {}),
    prompt: textOf(row['prompt']),
    points: textOf(row['points'] ?? 1),
    passageId: textOf(row['passage_id']) || null,
    explanation: textOf(key['why']),
    picture: picture ? { id: toPictureId(picture), description: null } : null,
    ...((kind === 'choice' || kind === 'order') && { choices }),
    isMultiple: row['multiple'] === true,
    right: kind === 'choice' ? listOf(answer).map(textOf) : [],
    isTrue: typeof answer === 'boolean' ? answer : null,
    ...(kind === 'number' && { number: numberFrom(body, rules, key) }),
    ...(kind === 'short' && {
      short: {
        answers: listOf(answer).map(textOf),
        spelling: spellingFrom(rules),
        others: rules['others'] === 'wrong' ? 'wrong' : 'assess',
      },
    }),
    ...(kind === 'blanks' && { blanks: blanksFrom(body, rules, key) }),
    ...(kind === 'match' && { matching: matchingFrom(body, rules, key, choices) }),
    text: { isLong: body['long'] !== false, isByLevel, descriptors: isByLevel ? levels : null },
    isPartial: rules['score'] !== 'all',
  };
}

function settingsFrom(quiz: Fields): QuizSettings {
  const tries = numberOf(quiz['tries']);
  return {
    shufflesQuestions: Boolean(quiz['shuffle_questions']),
    shufflesChoices: Boolean(quiz['shuffle_choices']),
    tries: tries === 0 || tries === 2 ? tries : 1,
    counts: quiz['counts'] === 'latest' ? 'latest' : 'best',
    shows: oneOf(quiz['shows'], ['grade', 'right']) ?? 'answers',
    showsTotal: Boolean(quiz['add_total']),
    afterDue: oneOf(quiz['after_due'], ['stop', 'until', 'term']) ?? 'keep',
    openUntil: textOf(quiz['accept_until']).slice(0, 10),
    corrections: quiz['corrections'] === 'none' ? 'nothing' : oneOf(quiz['corrections'], ['half', 'all']),
  };
}

/** A quiz as the server answers it, or as a save of it was kept. A passage's questions come together, where the first of
    them is. */
export function madeFrom(quiz: Fields, questions: unknown, passages: unknown): MadeQuiz {
  const all = listOf(questions).map(row => questionFrom(fieldsOf(row)));
  const kept = listOf(passages)
    .map(fieldsOf)
    .map(({ id, title, text }) => ({ id: textOf(id), title: textOf(title), text: textOf(text) }));
  const isFirst = (question: MadeQuestion, at: number) =>
    !question.passageId || all.findIndex(({ passageId }) => passageId === question.passageId) === at;
  const together = all
    .filter(isFirst)
    .flatMap(question =>
      question.passageId ? all.filter(({ passageId }) => passageId === question.passageId) : [question],
    );
  return { settings: settingsFrom(quiz), questions: together, passages: kept };
}
