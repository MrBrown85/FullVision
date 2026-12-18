// @ts-check
/* Demo Mode's quiz stores read without a change: parsed once while the text kept under `key` stays the same. To Grade
   and the Return counts ask every piece of the class whether it is a quiz on each draw, and Assignments counts
   Returns after every click and key, so with the quizCard switch on each read parsed the class's quizzes and tries
   again (G8: building a quiz by the keyboard took three times as long). The answer is shared: read it, never change
   it; a save loads its own copy (_quizDemoLoad, _qtLoad). */
export const _quizReadSeen: Record<string, { raw: string | null; value: unknown }> = {};
export function _quizStoreRead<T>(key: string, load: () => T): T {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch (e) {
    raw = null;
  }
  const seen = _quizReadSeen[key];
  if (seen && seen.raw === raw) return seen.value as T;
  const value = load();
  _quizReadSeen[key] = { raw: raw, value: value };
  return value;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { _quizStoreRead });
