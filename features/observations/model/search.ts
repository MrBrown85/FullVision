// Finding a line in a list by typing part of it.

/** Letters and numbers alone, of any script, without capitals or Latin accents: "Zoë M." is "zoem". A mark on any other
    letter stays: a vowel in Punjabi is one. */
export const folded = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '');
