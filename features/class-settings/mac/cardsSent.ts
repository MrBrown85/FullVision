// Making and changing cards from the Mac, which can't be called back when the server refuses one: it reads the list again a
// moment after each.
import type { CardAsk, MadeCard } from '../../../data-api/cards.ts';
import { makeCards, setUntil, unlockCard, unlockCards } from '../../../data-api/cards.ts';
import type { ClassId } from '../../../data-api/ids.ts';

const readLater = () => {};

/** Goes up with each press, and as the tab is left: a press that is not the last sends no more batches. */
let press = 0;
export const makeCardsNow = (classId: ClassId, asks: readonly CardAsk[]): Promise<readonly MadeCard[]> => {
  press += 1;
  const mine = press;
  return makeCards(classId, asks, () => mine === press);
};
/** The teacher has left: what is already sent is made, and nothing more is sent. */
export function stopMaking(): void {
  press += 1;
}
export const stopCardsOn = (classId: ClassId, day: string | null): void => setUntil(classId, day, readLater);
export const unlockOneCard = (classId: ClassId, id: string): void => unlockCard(classId, id, readLater);
export const unlockAllCards = (classId: ClassId): void => unlockCards(classId, readLater);
