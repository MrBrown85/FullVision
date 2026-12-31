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

/** What was kept as JSON. Null for nothing, or for what can't be read. */
export function readJsonHere(key: string): unknown {
  try {
    return JSON.parse(readHere(key) ?? 'null');
  } catch {
    return null;
  }
}
