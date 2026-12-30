// @ts-check
/* card-words.ts: which of the page's sentences (MESSAGES, s/student.ts) says a card's refusal. '' when none does: a call
   that never arrived, or an answer this page has no words for, which says to check the internet and try again. */

const CARD: Record<string, string> = {
  not_found: 'card_not_found',
  closed: 'card_closed',
  card_locked: 'card_locked',
  card_expired: 'card_expired',
  reprint: 'card_reprint',
  card_stopped: 'card_stopped',
  locked: 'locked',
  signed_out: 'signed_out',
};
const PAGE: Record<string, string> = {
  not_found: 'card_gone',
  card_stopped: 'card_stopped',
  card_expired: 'card_expired',
  closed: 'card_closed',
};
const wordIn = (words: Record<string, string>, e: unknown) =>
  typeof e === 'string' && Object.hasOwn(words, e) ? words[e] : '';

/** A card that won't open says why (Colin, Nov 9). */
export function cardWord(e: unknown): string {
  return wordIn(CARD, e);
}
/** A page that won't open: the card or the class can no longer open. */
export function pageWord(e: unknown): string {
  return wordIn(PAGE, e);
}
