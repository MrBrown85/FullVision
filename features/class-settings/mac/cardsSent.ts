// Making and changing cards from the Mac, which can't be called back when the server refuses one: it reads the list again a
// moment after each.
import type { CardAsk, MadeCard } from '../../../data-api/cards.ts';
import { makeCards, setUntil, unlockCard, unlockCards } from '../../../data-api/cards.ts';
import type { ClassId } from '../../../data-api/ids.ts';

const readLater = () => {};

export const makeCardsNow = (classId: ClassId, asks: readonly CardAsk[]): Promise<readonly MadeCard[]> =>
  makeCards(classId, asks, () => true);
export const stopCardsOn = (classId: ClassId, day: string | null): void => setUntil(classId, day, readLater);
export const unlockOneCard = (classId: ClassId, id: string): void => unlockCard(classId, id, readLater);
export const unlockAllCards = (classId: ClassId): void => unlockCards(classId, readLater);
