// What this device alone remembers of how a teacher left a screen: a zoom, a width, a place in a recording. Never a mark,
// a comment or a student's work, which are the layer's to keep.

/** Null for nothing, or where the browser keeps none. */
export function readHere(key: string): string | null {
  try {
    // oxlint-disable-next-line no-restricted-globals -- how a screen was left, on this device alone
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** With no room for it, the screen is only as it first was the next time. */
export function keepHere(key: string, words: string): void {
  try {
    // oxlint-disable-next-line no-restricted-globals -- how a screen was left, on this device alone
    localStorage.setItem(key, words);
  } catch {
    // As the comment above says.
  }
}

export function dropHere(key: string): void {
  // oxlint-disable-next-line no-restricted-globals -- what keepHere kept
  localStorage.removeItem(key);
}
