import { createContext, use, useEffect, useState, useSyncExternalStore } from 'react';
import type { ClassId } from '../../../../data-api/ids.ts';
import type { Deck, DeckNow } from './deck.ts';
import { makeDeck } from './deck.ts';

export const DeckContext = createContext<Deck | null>(null);

/** The page's. Its sound stops as the page is left. */
export function useNewDeck(classId: ClassId): Deck {
  const [deck] = useState(() => makeDeck(classId));
  useEffect(() => () => deck.close(), [deck]);
  return deck;
}

export function useDeck(): Deck {
  const deck = use(DeckContext);
  if (!deck) throw new Error('This part belongs inside the Assignments page.');
  return deck;
}

/** Drawn again only as what `read` answers with changes. */
export const useDeckNow = <T>(deck: Deck, read: (now: DeckNow) => T): T =>
  useSyncExternalStore(deck.listen, () => read(deck.now()));

export const useDeckTime = <T extends number | string>(deck: Deck, read: () => T): T =>
  useSyncExternalStore(deck.times, read);
