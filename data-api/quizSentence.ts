// Fill in the Blanks as the teacher writes it: one sentence, each blank's answer in [brackets].
import './layer.ts';
import { quizTrim } from '../shared/data-quizzes.ts';

/** Words, or a blank: `blank` is its place, from 0, and `words` its answer. */
export interface SentencePart {
  readonly words: string;
  /** Null for the words between two blanks. */
  readonly blank: number | null;
}

/** Trimmed as the server trims it, whatever kind of space it is. */
export const quizWords = (text: string): string => quizTrim(text);

export function sentenceParts(sentence: string): readonly SentencePart[] {
  const parts: SentencePart[] = [];
  let [at, blank] = [0, 0];
  for (const found of sentence.matchAll(/\[([^\]]*)\]/g)) {
    if (found.index > at) parts.push({ words: sentence.slice(at, found.index), blank: null });
    parts.push({ words: found[1] ?? '', blank });
    blank += 1;
    at = found.index + found[0].length;
  }
  if (at < sentence.length) parts.push({ words: sentence.slice(at), blank: null });
  return parts;
}

/** Each blank's answer, trimmed. */
export const blankWords = (sentence: string): readonly string[] =>
  sentenceParts(sentence).flatMap(({ words, blank }) => (blank === null ? [] : [quizWords(words)]));

/** What a blank takes: its answer, then Also Accept split at commas, each once. */
export function blankAnswers(word: string, also: string): readonly string[] {
  const all = [word, ...also.split(',')].map(quizWords).filter(Boolean);
  return [...new Set(all)];
}

/** The same on every device, whatever its language: another order would be a change the students are told of. */
export function wordBank(sentence: string): readonly string[] {
  const less = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return blankWords(sentence)
    .filter(Boolean)
    .sort((a, b) => less(a.toLowerCase(), b.toLowerCase()) || less(a, b));
}
