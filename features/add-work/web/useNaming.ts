import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Took } from '../model/pieceNames.ts';
import { namesFor, returnTakes, tabTakes } from '../model/pieceNames.ts';
import type { PieceShown } from '../model/split.ts';
import type { PieceActs } from './usePieceActs.ts';
import type { Split } from './useSplit.ts';

/** Letters typed and not taken yet. */
interface Typing {
  readonly letters: string;
  /** The offer lit, which Return takes. */
  readonly lit: number;
  /** The arrows chose it. */
  readonly isPicked: boolean;
}

function offersFor(piece: PieceShown, { page, students }: Split, letters: string) {
  const others = page.pieces.filter(({ at }) => at !== piece.at);
  const used = new Map(others.flatMap(({ at, studentId }) => (studentId ? [[studentId, at] as const] : [])));
  return namesFor(students, letters, used);
}

/** Typing a name on a piece: who the letters could be, and what each key does. */
export function useNaming(piece: PieceShown, split: Split, acts: PieceActs, onButtons: () => void) {
  const [typing, setTyping] = useState<Typing | null>(null);
  const { letters, lit, isPicked } = typing ?? { letters: piece.name, lit: 0, isPicked: false };
  const isChanged = letters !== piece.name;
  const isEmpty = !letters.trim();
  const offers = isChanged ? offersFor(piece, split, letters) : [];
  const take = ({ studentId, said }: Took, then: 'next' | number): boolean => {
    if (said) split.say(said);
    if (studentId === undefined || (studentId === null && !piece.studentId)) return false;
    setTyping(null);
    acts.onName(piece, studentId, then);
    return true;
  };
  const arrow = (by: 1 | -1): boolean => {
    if (offers.length) setTyping({ letters, isPicked: true, lit: (lit + by + offers.length) % offers.length });
    else if (by > 0) onButtons();
    return true;
  };
  const enter = (): boolean => {
    const isTaken =
      (offers.length > 0 || isEmpty) && take(returnTakes(offers, { lit, isPicked, typed: letters }), 'next');
    if (!isTaken && (!isChanged || isEmpty)) acts.onNext(piece); // letters that fit nobody stay
    return true;
  };
  const tab = (to: number): boolean => {
    const has = split.page.pieces[to] !== undefined;
    if (isChanged && take(tabTakes(split.students, letters), has ? to : 'next')) return true;
    if (has) acts.onPiece(to);
    return has;
  };
  const letGo = (act: () => void): boolean => {
    setTyping(null);
    act();
    return true;
  };
  const keys = { arrow, enter, tab, letGo, isResting: !isChanged || isEmpty, hasOffers: offers.length > 0 };
  return {
    letters,
    offers,
    lit,
    onType: (typed: string) => setTyping({ letters: typed, lit: 0, isPicked: false }),
    onLeave: () => setTyping(null), // letters never taken are not a name
    onTake: (studentId: StudentId) => take({ studentId, said: '' }, 'next'),
    onKey: (event: KeyboardEvent) => {
      if (!pressed(event, piece, acts, keys)) return;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

interface Keys {
  readonly arrow: (by: 1 | -1) => boolean;
  readonly enter: () => boolean;
  readonly tab: (to: number) => boolean;
  readonly letGo: (act: () => void) => boolean;
  /** No letters are being typed. */
  readonly isResting: boolean;
  readonly hasOffers: boolean;
}

/** Whether the key was the box's own. */
function pressed({ key, shiftKey }: KeyboardEvent, piece: PieceShown, acts: PieceActs, keys: Keys): boolean {
  switch (key) {
    case 'ArrowDown':
      return keys.arrow(1);
    case 'ArrowUp':
      return keys.arrow(-1);
    case 'Enter':
      return keys.enter();
    case 'Tab':
      return keys.tab(piece.at + (shiftKey ? -1 : 1));
    case '[':
      return keys.letGo(() => acts.onFewer(piece));
    case ']':
      return keys.letGo(() => acts.onMore(piece));
    case ' ':
      return keys.isResting && keys.letGo(() => acts.onSee(piece, piece.first));
    case 'Escape':
      return keys.hasOffers && keys.letGo(() => {});
    default:
      return false;
  }
}
