// The cards that open a student's page. A code is made once, printed or shown, and never kept: no screen can read it again.
import type { CardAsk, MadeCard, PageCard, UntilDays } from '../data-api/cards.ts';
import { fieldsOf, listOf, numberOf, textOf } from '../data-api/check.ts';
import { may } from './access.ts';
import { readTerms } from './classes.ts';
import { dropHere, keepHere, readHere } from './device.ts';
import type { ClassId } from './ids.ts';
import { toStudentId } from './ids.ts';
import { layer } from './parts.ts';
import { cards } from './session.ts';
import { asidesOfClass } from './setAside.ts';

export { cardAddress } from '../data-api/cards.ts';
export type * from '../data-api/cards.ts';

const LOCKS_AFTER = 5;

const classIn = (classId: ClassId) => layer().things.read(classId, 'class', classId);

/* A card that went to the printer may be in a student's hand, so it must never read as Not Printed, which the next press
   replaces without asking. What this device printed is kept here until the server's own list says so too. */
const PRINTED = 'fv-cards-printed-';
const asidesFrom = (classId: ClassId): readonly string[] => asidesOfClass(PRINTED + classId);
const printedHere = (classId: ClassId): readonly string[] => {
  const kept = [PRINTED + classId, ...asidesFrom(classId)].map(name => readHere(name) ?? '');
  return [...new Set(kept.join(' ').split(' '))].filter(Boolean);
};
const keepPrinted = (classId: ClassId, ids: readonly string[]): void => keepHere(PRINTED + classId, ids.join(' '));

/** Tells the server what it doesn't know was printed. No answer: it is told at the next read. */
const tellPrinted = (classId: ClassId, ids: readonly string[]): void => {
  if (ids.length) cards.printed(classId, ids).catch(() => undefined);
};

function cardOf(row: unknown, isPrinted: boolean, chosen: string | null): PageCard {
  const card = fieldsOf(row);
  const tries = numberOf(card['wrongTries']) ?? 0;
  return {
    id: textOf(card['id']),
    studentId: toStudentId(card['student']),
    number: numberOf(card['seq']),
    made: textOf(card['madeAt']),
    printed: textOf(card['printedAt']) || (isPrinted ? textOf(card['madeAt']) : ''),
    opened: textOf(card['openedAt']),
    locked: textOf(card['lockedAt']),
    wrongTries: tries >= LOCKS_AFTER ? tries : (numberOf(card['wrongThisWeek']) ?? 0),
    until: chosen ?? textOf(card['worksUntil']),
    needsNew: card['needsNew'] === true,
  };
}

/** By class, the unlocks asked for so far. It is done once each has an answer, a refusal or none coming. */
const unlocking = new Map<ClassId, Promise<unknown>>();

/** The class's cards, from the server, once it has answered any Unlock. Null when they couldn't be read. */
export async function readCards(classId: ClassId): Promise<readonly PageCard[] | null> {
  await unlocking.get(classId);
  const here = printedHere(classId);
  const said = await cards.read(classId).catch(() => null);
  if (!Array.isArray(said)) return null;
  const isKnown = new Map(said.map(row => [textOf(fieldsOf(row)['id']), Boolean(fieldsOf(row)['printedAt'])]));
  const owed = here.filter(id => isKnown.get(id) === false);
  // One made since the list was asked for isn't in it, and stays.
  keepPrinted(classId, [...owed, ...printedHere(classId).filter(id => !here.includes(id))]);
  asidesFrom(classId).forEach(dropHere);
  tellPrinted(classId, owed);
  const chosen = classIn(classId)?.cardsWorkUntil ?? null;
  return said.map(row => cardOf(row, owed.includes(textOf(fieldsOf(row)['id'])), chosen));
}

/** The most students one request takes. */
const BATCH = 250;

const madeOf = (row: Readonly<Record<string, unknown>>): MadeCard => ({
  studentId: toStudentId(row['enrollment_id']),
  id: textOf(row['card_id']),
  number: numberOf(row['seq']),
  code: textOf(row['code']),
  password: textOf(row['password']),
});

/** One batch. A card whose code was lost on the way back is made again, in place of itself. Null: no answer came. */
async function makeBatch(
  classId: ClassId,
  asks: readonly CardAsk[],
  isAgain = false,
): Promise<readonly MadeCard[] | null> {
  const wanted = asks.map(({ studentId, replaces }) => ({ enrollment_id: studentId, replaces }));
  const said = await cards.make(classId, wanted);
  if (!said) return null;
  const made = said.filter(row => row['result'] === 'made' && row['card_id']).map(madeOf);
  const lost = isAgain ? [] : made.filter(({ code }) => !code);
  if (!lost.length) return made;
  const again = await makeBatch(
    classId,
    lost.map(({ studentId, id }) => ({ studentId, replaces: id })),
    true,
  );
  return made.map(card => again?.find(({ studentId, code }) => code && studentId === card.studentId) ?? card);
}

/** Makes the cards, a batch at a time, and stops as soon as one gets no answer or the screen has gone. Only those made
 * are given back: whatever is missing was refused, or isn't known. */
export async function makeCards(
  classId: ClassId,
  asks: readonly CardAsk[],
  isStillHere: () => boolean,
): Promise<readonly MadeCard[]> {
  if (!may(classId, 'manage')) return [];
  const made: MadeCard[] = [];
  for (let at = 0; at < asks.length && isStillHere(); at += BATCH) {
    const batch = await makeBatch(classId, asks.slice(at, at + BATCH));
    if (!batch) break;
    made.push(...batch);
  }
  return made;
}

/** A card shown on the screen has been handed out too. */
export function markPrinted(classId: ClassId, printed: readonly MadeCard[]): void {
  const ids = printed.map(({ id }) => id);
  keepPrinted(classId, [...new Set([...printedHere(classId), ...ids])]);
  tellPrinted(classId, ids);
}

/** Not kept to be sent later: with no answer the card is as locked as it was, and the next list read says so. */
function unlock(classId: ClassId, which: () => Promise<readonly string[]>, onRefused: () => void): void {
  if (!may(classId, 'manage')) return;
  const asked = which()
    .then(ids => cards.unlock(classId, ids))
    .catch(onRefused);
  unlocking.set(classId, Promise.all([unlocking.get(classId), asked]));
}

/** `onRefused`: the server said no, or gave no answer, so the list should be read again. */
export const unlockCard = (classId: ClassId, id: string, onRefused: () => void): void =>
  unlock(classId, async () => [id], onRefused);

export const unlockCards = (classId: ClassId, onRefused: () => void): void =>
  unlock(
    classId,
    async () => {
      const said = await cards.read(classId);
      return listOf(said).flatMap(row => (textOf(fieldsOf(row)['lockedAt']) ? textOf(fieldsOf(row)['id']) : []));
    },
    onRefused,
  );

/** The next June 30. */
const summer = (today: string): string => {
  const year = Number(today.slice(0, 4));
  return `${today <= `${year}-06-30` ? year : year + 1}-06-30`;
};

export function readUntil(classId: ClassId): UntilDays {
  const today = layer().today(classId);
  const ahead = readTerms(classId)
    .map(({ ends }) => ends)
    .filter(day => day >= today)
    .sort();
  const courseEnds = ahead.at(-1) ?? summer(today);
  const chosen = classIn(classId)?.cardsWorkUntil ?? null;
  const [termEnds = ''] = ahead;
  return {
    day: chosen ?? courseEnds,
    chosen,
    courseEnds,
    hasReporting: ahead.length > 0,
    termEnds: termEnds === courseEnds ? '' : termEnds,
    today,
  };
}

/** Null goes back to the end of the course. Kept with the class, so there is no answer to wait for. */
export function setUntil(classId: ClassId, day: string | null, _onRefused: () => void): void {
  if (may(classId, 'manage')) layer().things.set(classId, 'class', classId, { cardsWorkUntil: day });
}
