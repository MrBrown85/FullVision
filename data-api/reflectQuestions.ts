// A question students answer on their page's Reflect tab, in one shape whatever kind it is.
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import './layer.ts';
import { uid } from '../shared/data-utilities.ts';

/** Those a teacher builds with. `section` is a heading. */
export const OWN_KINDS = ['choice', 'text', 'rating', 'date', 'ranking', 'likert', 'section'] as const;
export type OwnKind = (typeof OWN_KINDS)[number];
/** The ready-made reflections have four more: several short answers, the Core Competencies' four steps, how a goal is
 * going, and a competency to pick. */
const KINDS = [...OWN_KINDS, 'short_set', 'scale4', 'goal_status', 'core_pick'] as const;
type QuestionKind = (typeof KINDS)[number];

export interface ReflectQuestion {
  /** '' until it is saved. */
  readonly id: string;
  readonly kind: QuestionKind;
  readonly words: string;
  readonly subtitle: string;
  readonly isRequired: boolean;
  /** Only the teacher sees the answer. */
  readonly isPrivate: boolean;
  /** A choice's options, a ranking's items, or how a goal can be going. */
  readonly choices: readonly string[];
  /** A choice takes more than one. */
  readonly isMultiple: boolean;
  /** A choice has an "Other" students type. */
  readonly hasOther: boolean;
  readonly isDropDown: boolean;
  readonly isShuffled: boolean;
  /** Text takes more than a line. */
  readonly isLong: boolean;
  /** A rating's steps, and the words for its two ends. */
  readonly levels: number;
  readonly low: string;
  readonly high: string;
  /** A Likert's rows and columns. */
  readonly statements: readonly string[];
  readonly columns: readonly string[];
  /** What each of several short answers is for. */
  readonly labels: readonly string[];
  /** The Core Competencies it is about. */
  readonly cores: readonly string[];
}

/** For telling one card of a draft from another. */
export const newCardKey = (): string => uid();

const wordsIn = (list: unknown): readonly string[] => listOf(list).map(textOf);

export function questionOf(row: unknown): ReflectQuestion {
  const saved = fieldsOf(row);
  const options = fieldsOf(saved['options']);
  const kind = oneOf(saved['kind'], KINDS) ?? 'text';
  const isLikert = kind === 'likert';
  return {
    id: textOf(saved['id']),
    kind,
    words: textOf(saved['prompt']),
    subtitle: textOf(options['subtitle']),
    isRequired: options['required'] === true,
    isPrivate: saved['teacher_only'] === true,
    choices: isLikert ? [] : wordsIn(options['choices']),
    isMultiple: kind === 'choice' && options['multiple'] !== false,
    hasOther: options['other'] === true,
    isDropDown: options['dropdown'] === true,
    isShuffled: options['shuffle'] === true,
    isLong: options['long'] !== false,
    levels: numberOf(options['levels']) || 5,
    low: textOf(options['low']),
    high: textOf(options['high']),
    statements: wordsIn(options['statements']),
    columns: isLikert ? wordsIn(options['choices']) : [],
    labels: wordsIn(options['labels']),
    cores: wordsIn(saved['core_ids']),
  };
}

/** What of a question is kept, by its kind: nothing the kind has no use for. */
function optionsOf(question: ReflectQuestion) {
  const { kind, choices, isMultiple, hasOther, isDropDown, isShuffled, isLong, levels, low, high } = question;
  if (kind === 'text') return isLong ? {} : { long: false };
  if (kind === 'ranking') return { choices };
  if (kind === 'likert') return { statements: question.statements, choices: question.columns };
  if (kind === 'rating') return { levels, ...(low && { low }), ...(high && { high }) };
  if (kind !== 'choice') return {};
  return {
    choices,
    ...(!isMultiple && { multiple: false }),
    ...(hasOther && { other: true }),
    ...(isDropDown && !isMultiple && { dropdown: true }),
    ...(isShuffled && { shuffle: true }),
  };
}

/** One of the teacher's own, as it is saved. */
export function toRow(question: ReflectQuestion) {
  const { id, kind, words, subtitle, isRequired } = question;
  return {
    ...(id && { id }),
    prompt: words,
    kind,
    options: {
      ...(kind !== 'section' && isRequired && { required: true }),
      ...(subtitle && { subtitle }),
      ...optionsOf(question),
    },
    core_ids: [],
    repeated_key: null,
    teacher_only: false,
  };
}
