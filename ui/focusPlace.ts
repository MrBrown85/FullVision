/** Gives the keyboard to a part of the page that takes no focus of its own. It can hold it only until it leaves: a click
    on the page would focus the whole of it otherwise. */
export function focusPlace(place: HTMLElement | null): void {
  if (!place) return;
  place.tabIndex = -1;
  place.addEventListener('blur', () => place.removeAttribute('tabindex'), { once: true });
  place.focus({ preventScroll: true });
}
