// The id of a thing there is only one of for what it is about: one student on one competency, one of a teacher's choices.
// It is worked out from that, so every device gives it the same id and two that write on it write on the same one.

const FULL = (1n << 128n) - 1n;

/** Those worked out since the app opened: a screen asks for the same few hundred at every change. */
const known = new Map<string, string>();

/** These, as one id: their FNV-1a hash of 128 bits, marked as version 8, which no id made at random is. */
export function slotId(...about: readonly (string | number)[]): string {
  const words = JSON.stringify(about);
  const before = known.get(words);
  if (before) return before;
  let hash = 0x6c62272e07bb014262b821756295c58dn;
  for (const byte of new TextEncoder().encode(words)) {
    hash = ((hash ^ BigInt(byte)) * 0x1000000000000000000013bn) & FULL;
  }
  const hex = hash.toString(16).padStart(32, '0');
  const parts = [hex.slice(0, 8), hex.slice(8, 12), `8${hex.slice(13, 16)}`, `8${hex.slice(17, 20)}`, hex.slice(20)];
  const id = parts.join('-');
  known.set(words, id);
  return id;
}
