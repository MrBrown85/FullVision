// The student's first name in a comment written to be used again.
import { RubricComments } from './layer.ts';

/** The words with one student's first name changed to another's. Only the whole name: "Al" in "Also" stays. */
export const withName = (words: string, from: string, to: string): string =>
  RubricComments.fill(RubricComments.slot(words, from), to);

export const hasName = (words: string, name: string): boolean => RubricComments.slot(words, name) !== words;
