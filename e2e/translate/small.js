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

/** As a device sends them. What says when it was made is from a device of its own, as another's changes would all be later. */
export const sentAs = (changes, now = Date.now()) => ({
  device: changes[0].madeAt ? `a-test-${randomUUID()}` : 'a-test',
  changes: changes.map(({ edits, madeAt }) => ({
    id: randomUUID(),
    age: madeAt ? Math.max(0, now - madeAt) : 0,
    edits,
  })),
});
