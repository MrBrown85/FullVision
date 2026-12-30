import { randomUUID } from 'node:crypto';

/** JSON kept as text, or `none` when there is none. */
export function fieldsIn(text, none) {
  if (!text) return none;
  try {
    return JSON.parse(text) ?? none;
  } catch {
    return none;
  }
}
/** All of it but these. */
export const without = (all, ...names) =>
  Object.fromEntries(Object.entries(all).filter(([name]) => !names.includes(name)));
export const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other);

/** What was written at a time of its own is from a device of its own: one device's changes are each later than the last. */
export const sentAs = (edits, madeAt, now = Date.now()) => ({
  device: madeAt ? `a-test-${randomUUID()}` : 'a-test',
  changes: [{ id: randomUUID(), age: madeAt ? Math.max(0, now - madeAt) : 0, edits }],
});
