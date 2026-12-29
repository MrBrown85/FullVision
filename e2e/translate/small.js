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
