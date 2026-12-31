// How this device shows a rubric being marked.
import type { LevelWords } from './grading.ts';
import './layer.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';
import { oneOf } from './check.ts';
import { _safeLSSet } from '../shared/data-local-copies.ts';
import { noteChoice } from './changes.ts';

export const readLevelWords = (): LevelWords => oneOf(getViewPref('rsg-words'), ['show', 'hide']) ?? 'auto';

export function setLevelWords(words: LevelWords): void {
  _safeLSSet('rsg-words', words === 'auto' ? '' : words);
  noteChoice();
}

export const hidesChecklists = (): boolean => getViewPref('rsg-checklists') === 'hide';
