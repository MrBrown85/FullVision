// What a question's editor says of the answers it takes.
import type { MadeNumber, MadeQuestion, MadeSpelling } from '../../../data-api/quizMade.ts';
import { madePoints } from '../../../data-api/quizMadeSave.ts';
import { fractionsOf, numberWords } from '../../../data-api/quizMaking.ts';
import { blankWords } from '../../../data-api/quizSentence.ts';
import { plural } from './card.ts';

const listed = (words: readonly string[], last: 'and' | 'or'): string =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1) ?? ''}` : (words[0] ?? '');

/** "Ignores Capitals and Extra Spaces", or "Exact Match". */
export function spellingText({ ignoresCapitals, ignoresSpaces, ignoresAccents }: MadeSpelling): string {
  const all = [
    ignoresCapitals ? 'Capitals' : '',
    ignoresSpaces ? 'Extra Spaces' : '',
    ignoresAccents ? 'Accents' : '',
  ].filter(Boolean);
  return all.length ? `Ignores ${listed(all, 'and')}` : 'Exact Match';
}

const decimals = (typed: string): number => typed.split('.')[1]?.length ?? 0;

/** "Accepts 12.4 to 12.6", "Accepts 2.25 Only", "Accepts 2.25, 9/4 or 2 1/4". '' until there is a number. */
export function acceptsText(number: MadeNumber): string {
  const [answer, within] = [number.answer.trim(), number.within.trim()];
  const [middle, near] = [Number(answer), Number(within)];
  if (!answer || !Number.isFinite(middle) || !Number.isFinite(near) || near < 0) return '';
  const forms = number.takesFractions ? fractionsOf(number) : [];
  if (forms.length) return `Accepts ${listed([numberWords(middle), ...forms], 'or')}`;
  if (!near) return `Accepts ${answer} Only`;
  const scale = 10 ** Math.max(decimals(answer), decimals(within));
  const at = (sign: 1 | -1) => String((Math.round(middle * scale) + sign * Math.round(near * scale)) / scale);
  return `Accepts ${at(-1)} to ${at(1)}`;
}

/** The share of a question's points: "0.67 Points per Blank". */
function shareText(question: MadeQuestion, parts: number, of: string): string {
  const each = Math.round(((madePoints(question) ?? 0) / Math.max(1, parts)) * 100) / 100;
  return `${plural(each, 'Point')} per ${of}`;
}
export const perBlankText = (question: MadeQuestion): string =>
  shareText(question, blankWords(question.blanks.sentence).length, 'Blank');
/** '' where it is all or nothing. */
export const perPairText = (question: MadeQuestion): string =>
  question.matching.isEach ? shareText(question, question.matching.pairs.length, 'Pair') : '';

export const TEST_WORDS = { right: 'Right', waiting: 'To Assess', wrong: 'Wrong' } as const;

/** What a screen reader hears when an item is moved. */
export const itemMoved = (text: string, to: number, of: number): string =>
  `${text.trim() || 'Item'} moved to ${to + 1} of ${of}.`;
