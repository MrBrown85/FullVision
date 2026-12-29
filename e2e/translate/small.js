/** JSON kept as text, or `none` when there is none. */
export function fieldsIn(text, none) {
  if (!text) return none;
  try {
    return JSON.parse(text) ?? none;
  } catch {
    return none;
  }
}
export const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other);
