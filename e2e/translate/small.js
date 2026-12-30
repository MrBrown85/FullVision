import { randomUUID } from 'node:crypto';
import { isAlike, partKey } from '../../layer/change.ts';
import { copyOf } from '../../layer/view.ts';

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

/** Whether a student's grade waits for a Return: what they were given isn't what it now is. */
export const isDraftOf = (whole, { student, work, given }) => {
  const mark = whole.marks.find(each => each.student === student && each.work === work);
  const parts = Object.fromEntries((mark?.parts ?? []).map(held => [partKey(held), held]));
  return !isAlike(given ?? [], copyOf({ parts, returned: {} }));
};
