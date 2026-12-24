const RINGED = 1600;

/** Goes to what stops an approval, puts the keyboard there and rings it for a moment. */
export function goToSettle(what: 'deadline' | 'sentence'): void {
  const found = document.querySelector<HTMLElement>(what === 'deadline' ? '[data-deadline]' : '[data-change]');
  if (!found) return;
  const button = found instanceof HTMLButtonElement ? found : found.querySelector<HTMLElement>('button');
  found.scrollIntoView({ block: 'center' });
  button?.focus({ preventScroll: true });
  found.dataset['settle'] = '';
  setTimeout(() => delete found.dataset['settle'], RINGED);
}
