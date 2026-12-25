/** Gives the keyboard to the first of these places that is there, once the change just made is drawn. */
export function focusSoon(...places: readonly string[]): void {
  setTimeout(() => {
    for (const place of places) {
      const found = document.querySelector<HTMLElement>(place);
      if (found) return found.focus();
    }
  });
}

export const rowPlace = (key: string): string => `[data-row="${CSS.escape(key)}"]`;
/** The question or passage, open or not. */
export const itemPlace = (key: string): string => `[data-glide="${CSS.escape(key)}"]`;
/** Its ⋯. */
export const morePlace = (key: string): string => `${itemPlace(key)} [aria-haspopup]`;
export const FIRST_ROW = '[data-row]';
export const UNDO_PLACE = '[data-quiz-questions] [data-undo]';
