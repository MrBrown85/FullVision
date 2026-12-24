// One place in the words of a form, and what can be done there: typed over, stepped, taken away.
import type { WordList, Words } from './wording.ts';
import {
  removeHeading,
  removeLine,
  removeStatement,
  renameHeading,
  runAt,
  setLine,
  setStatement,
  stepHeading,
  stepLine,
  stepStatement,
} from './wording.ts';

/** Which words of a form these are. A heading goes by its first statement. */
export type WordsAt =
  | { readonly in: 'intro' | 'checkHead' }
  | { readonly in: 'heading' | 'statement' | 'prompt' | 'scale' | WordList; readonly i: number };

/** A row: what can be moved, added below and removed. */
export type RowAt = Extract<WordsAt, { readonly i: number }> & { readonly in: 'heading' | 'statement' | WordList };

export const placeName = (at: WordsAt): string => ('i' in at ? `${at.in}.${at.i}` : at.in);

export function textAt(words: Words, at: WordsAt): string {
  switch (at.in) {
    case 'intro':
    case 'checkHead':
      return words[at.in];
    case 'heading':
      return words.items[at.i]?.group ?? '';
    case 'statement':
      return words.items[at.i]?.label ?? '';
    case 'prompt':
      return words.items[at.i]?.prompt ?? '';
    case 'scale':
    case 'checks':
    case 'fields':
    case 'open':
      return words[at.in][at.i] ?? '';
  }
}

/** Clearing a heading takes it off and keeps its statements. */
export function typedAt(words: Words, at: WordsAt, text: string): Words {
  switch (at.in) {
    case 'intro':
    case 'checkHead':
      return { ...words, [at.in]: text };
    case 'heading':
      return text ? renameHeading(words, at.i, text) : removeHeading(words, at.i);
    case 'statement':
      return setStatement(words, at.i, { label: text });
    case 'prompt':
      return setStatement(words, at.i, { prompt: text });
    case 'scale':
    case 'checks':
    case 'fields':
    case 'open':
      return setLine(words, at.in, at.i, text);
  }
}

export function stepAt(words: Words, at: RowAt, by: 1 | -1): Words {
  if (at.in === 'heading') return stepHeading(words, at.i, by);
  return at.in === 'statement' ? stepStatement(words, at.i, by) : stepLine(words, at.in, at.i, by);
}

export function removeAt(words: Words, at: RowAt): Words {
  if (at.in === 'heading') return removeHeading(words, at.i);
  return at.in === 'statement' ? removeStatement(words, at.i) : removeLine(words, at.in, at.i);
}

/** Where a row is once it has moved: the same words, so the keyboard can stay with them. */
export function movedTo(before: Words, at: RowAt, after: Words): RowAt | null {
  const moved = before.items[at.i];
  const i =
    at.in === 'statement'
      ? after.items.findIndex(({ label, prompt }) => label === moved?.label && prompt === moved.prompt)
      : at.in === 'heading'
        ? after.items.findIndex(({ group }) => group === moved?.group)
        : after[at.in].indexOf(before[at.in][at.i] ?? '');
  return i < 0 ? null : { in: at.in, i };
}

/** A statement dropped above row `next`: it goes under the heading above, or under the first when there is none. Null for
 * the foot of the list. */
export function dropPlace(words: Words, next: RowAt | null): { readonly before: number; readonly group: string } {
  const { items } = words;
  const before = next ? next.i : items.length;
  const under = next?.in === 'statement' ? items[before] : items[before - 1];
  return { before, group: (under ?? items[0])?.group ?? '' };
}

/** Whether a statement is the first under its heading, so no new heading can start at it. */
export const isFirstOfRun = (words: Words, i: number): boolean => runAt(words.items, i).from === i;
