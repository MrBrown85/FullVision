// How this device shows a rubric being marked.
import { keepHere, readHere } from './device.ts';
import type { LevelWords } from './grading.ts';
import { oneOf } from './check.ts';
import { noteChoice } from './changes.ts';

export const readLevelWords = (): LevelWords => oneOf(readHere('rsg-words'), ['show', 'hide']) ?? 'auto';

export function setLevelWords(words: LevelWords): void {
  keepHere('rsg-words', words === 'auto' ? '' : words);
  noteChoice();
}

export const hidesChecklists = (): boolean => readHere('rsg-checklists') === 'hide';
