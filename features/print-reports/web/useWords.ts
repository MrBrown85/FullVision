import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import type { WordedKey } from '../model/partList.ts';
import { setWording } from '../model/setup.ts';
import { readSetup } from '../model/shown.ts';
import type { Words } from '../model/wording.ts';
import {
  addHeading,
  addLine,
  addStatement,
  pasteStatements,
  savedWords,
  setStatement,
  wordsOf,
} from '../model/wording.ts';
import type { RowAt, WordsAt } from '../model/wordsAt.ts';
import { movedTo, placeName, stepAt, textAt, typedAt } from '../model/wordsAt.ts';
import type { NewRow, WordsActs } from './onPage.ts';
import type { PrintReportsPage } from './usePrintReports.ts';
import type { Soon } from './useSoon.ts';

export const placeOf = (key: WordedKey, at: WordsAt): string => `[data-words-at="${key}|${placeName(at)}"]`;

/** The name a place goes by on Undo: its words, or what it is when it is cleared. */
const said = (text: string): string => (text.trim() ? `“${text.trim()}”` : 'a blank line');

const CLEARED: Readonly<Record<WordsAt['in'], string>> = {
  statement: 'statement',
  prompt: 'the line under a statement',
  heading: 'heading in the table',
  scale: 'scale word',
  open: 'question',
  checks: 'item to tick',
  fields: 'line to fill in',
  intro: 'instructions',
  checkHead: 'heading over the items to tick',
};

export interface Wording {
  readonly wordsOf: (key: WordedKey) => Words;
  /** Saves them for the class. False when nothing is different. */
  readonly save: (key: WordedKey, words: Words, done: string, isSmall?: boolean) => boolean;
  readonly move: (key: WordedKey, at: RowAt, by: 1 | -1) => void;
}

/** The class's words for each form, and saving them. */
export function useWording({ classId, change }: PrintReportsPage, soon: Soon): Wording {
  // From the door, not the last draw: a key can save what was typed and move the row in one go.
  const wordsNow = (key: WordedKey) => wordsOf(key, readSetup(classId).wording[key]);
  const save: Wording['save'] = (key, words, done, isSmall) => {
    const next = savedWords(key, words);
    if (JSON.stringify(next) === JSON.stringify(savedWords(key, wordsNow(key)))) return false;
    change(setWording(readSetup(classId), key, next), `${done} for everyone`, isSmall);
    return true;
  };
  return {
    wordsOf: wordsNow,
    save,
    move: (key, at, by) => {
      const before = wordsNow(key);
      const after = stepAt(before, at, by);
      const to = movedTo(before, at, after);
      const text = textAt(before, at);
      if (!save(key, after, `Moved ${at.in === 'heading' ? 'the heading ' : ''}${said(text)}`)) return;
      if (to) soon({ find: placeOf(key, to), words: text });
    },
  };
}

type Typing = Pick<WordsActs, 'typed' | 'pressed' | 'pasted' | 'newRow' | 'add' | 'fill' | 'addHeading'>;

const isRow = (at: WordsAt): at is RowAt => 'i' in at && at.in !== 'prompt' && at.in !== 'scale';

/** A row is not saved blank: one to type in is put on the page where it will go, and its first words save it. */
function useNewRow({ wordsOf: wordsNow, save }: Wording, soon: Soon) {
  const [newRow, setNewRow] = useState<NewRow | null>(null);
  const add = (row: NewRow) => {
    setNewRow(row);
    soon({ find: '[data-new-row]' });
  };
  return {
    newRow,
    add,
    fill: (text: string, isByEnter: boolean) => {
      setNewRow(null);
      if (!newRow || !text) return;
      const { of: key, i, group } = newRow;
      const words = wordsNow(key);
      const after =
        newRow.in === 'statement'
          ? setStatement(addStatement(words, i, group), i, { label: text })
          : addLine(words, newRow.in, i, text);
      save(key, after, `Added ${said(text)}`);
      if (!isByEnter) return;
      if (newRow.in === 'statement') soon({ find: placeOf(key, { in: 'prompt', i }) });
      else add({ ...newRow, i: i + 1 });
    },
    addHeading: (key: WordedKey, i: number) => {
      const words = addHeading(wordsNow(key), i);
      const group = words.items[i]?.group ?? '';
      save(key, words, `Added the heading ${said(group)}`);
      soon({ find: placeOf(key, { in: 'heading', i }), words: group, isAll: true });
    },
  };
}

/** Typing over the words where they print. Each change is saved as the box is left. */
export function useTyping(wording: Wording, soon: Soon): Typing {
  const { save, move } = wording;
  const rows = useNewRow(wording, soon);
  const next = (key: WordedKey, at: WordsAt) => {
    const words = wording.wordsOf(key);
    if (at.in === 'statement') soon({ find: placeOf(key, { in: 'prompt', i: at.i }) });
    else if (at.in === 'heading') soon({ find: placeOf(key, { in: 'statement', i: at.i }) });
    else if (at.in === 'prompt')
      rows.add({ of: key, in: 'statement', i: at.i + 1, group: words.items[at.i]?.group ?? '' });
    else if (at.in === 'open' || at.in === 'checks' || at.in === 'fields')
      rows.add({ of: key, in: at.in, i: at.i + 1, group: '' });
  };
  return {
    ...rows,
    typed: (key, at, text) => {
      const words = typedAt(wording.wordsOf(key), at, text);
      save(key, words, text ? `Changed ${said(text)}` : `Cleared ${CLEARED[at.in]}`);
    },
    pressed: (key, at, event: KeyboardEvent<HTMLElement>) => {
      const by = { ArrowUp: -1 as const, ArrowDown: 1 as const }[event.key];
      const isMove = event.altKey && by !== undefined && isRow(at);
      if (!isMove && (event.key !== 'Enter' || event.shiftKey)) return;
      event.preventDefault();
      // Leaving the box saves it, and what comes next starts from the saved words.
      event.currentTarget.blur();
      if (isMove) move(key, at, by);
      else next(key, at);
    },
    pasted: (key, at, text) => {
      if (at.in !== 'statement') return;
      const words = wording.wordsOf(key);
      const group = words.items[at.i]?.group ?? '';
      const after = pasteStatements(words, at.i + 1, group, text);
      save(key, after, `Added ${after.items.length - words.items.length} statements`);
    },
  };
}
