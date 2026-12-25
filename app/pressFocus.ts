/** Gives what is pressed the keyboard, as Chrome and Firefox do. Safari gives it to whatever is round the button instead,
    so keys pressed next went nowhere, and a list open round the button closed before the press counted. One with a place in
    the Tab order of its own takes the keyboard there too, so it is given one until the keyboard leaves. */
export function focusPressed({ target }: Event): void {
  if (!(target instanceof Element)) return;
  const pressed = target.closest('button, a[href], input, summary, label');
  const control = pressed instanceof HTMLLabelElement ? pressed.control : pressed;
  if (!control || control.hasAttribute('tabindex')) return;
  control.setAttribute('tabindex', '0');
  control.addEventListener('blur', () => control.removeAttribute('tabindex'), { once: true });
}
