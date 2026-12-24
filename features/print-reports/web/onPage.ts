// What a teacher can do to a report where it prints: only in One Student, and never on paper. With none of it given, a
// part is drawn bare.
import { createContext, use } from 'react';
import type { PartKey, WordedKey } from '../model/partList.ts';
import type { RowRef } from '../model/setup.ts';
import type { WordList } from '../model/wording.ts';

/** Which words of a form these are. A heading goes by its first statement. */
export type WordsAt =
  | { readonly in: 'intro' | 'checkHead' }
  | { readonly in: 'heading' | 'statement' | 'prompt' | 'scale' | WordList; readonly i: number };

export interface OnPage {
  readonly takeOff: (key: PartKey, row: RowRef) => void;
  /** Whether rows of this part can be taken off one at a time: not Missing Work's. */
  readonly canTakeOff: (key: PartKey) => boolean;
  readonly rename: (key: PartKey, title: string) => void;
  readonly typed: (key: WordedKey, at: WordsAt, text: string) => void;
  readonly pressed: (key: WordedKey, at: WordsAt, event: KeyboardEvent) => void;
  readonly pasted: (key: WordedKey, at: WordsAt, text: string) => void;
}

export const OnPageContext = createContext<OnPage | null>(null);
export const useOnPage = () => use(OnPageContext);
