// @ts-check
/* bulletin-reactions.ts — a student's reaction to a bulletin: one of the six Messages has, by the word the server keeps
   (migrations/2026121902). Got It and Done, kept before it, both read as a thumbs up. */

export const BULLETIN_REACTIONS = [
  { id: 'heart', emoji: '\u2764\ufe0f', name: 'Heart' },
  { id: 'thumbs_up', emoji: '\ud83d\udc4d', name: 'Thumbs Up' },
  { id: 'thumbs_down', emoji: '\ud83d\udc4e', name: 'Thumbs Down' },
  { id: 'haha', emoji: '\ud83d\ude02', name: 'Ha Ha' },
  { id: 'emphasize', emoji: '\u203c\ufe0f', name: 'Exclamation Marks' },
  { id: 'question', emoji: '\u2753', name: 'Question Mark' },
] as const;
export type BulletinReactionWord = (typeof BULLETIN_REACTIONS)[number]['id'];

/** One student's reaction as one of the six, or none.*/
export function reactionWord(w: unknown): BulletinReactionWord | null {
  const word = w === 'got_it' || w === 'done' ? 'thumbs_up' : w;
  return BULLETIN_REACTIONS.find(x => x.id === word)?.id || null;
}

/** One value for each of the six.*/
export function eachReaction<T>(of: (word: BulletinReactionWord) => T) {
  return Object.fromEntries(BULLETIN_REACTIONS.map(x => [x.id, of(x.id)])) as Record<BulletinReactionWord, T>;
}

/** How many gave each, from the server's counts. A server not yet on 2026121902 sends got_it and done.*/
export function reactionCounts(kept: unknown) {
  const k = (kept && typeof kept === 'object' ? kept : {}) as Record<string, unknown>;
  const count = (word: string) => Number(k[word]) || 0;
  return eachReaction(w => (w === 'thumbs_up' && !(w in k) ? count('got_it') + count('done') : count(w)));
}

/** A list of ids, or none.*/
export function idList(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String) : [];
}

/** Who gave each, from the server's lists or a device's sample; each student once.*/
export function reactionIds(kept: unknown) {
  const k = (kept && typeof kept === 'object' ? kept : {}) as Record<string, unknown>;
  return eachReaction(w => [...new Set(w === 'thumbs_up' ? [k[w], k.got_it, k.done].flatMap(idList) : idList(k[w]))]);
}

// The bridge: the files that read the six as a global until each imports them.
Object.assign(window, { BULLETIN_REACTIONS });
