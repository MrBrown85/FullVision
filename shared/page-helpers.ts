// @ts-check
/* Small helpers more than one page file needs, over the browser: a pressed element, a picture's link, the cursor. */

/** Reads the pressed element's attributes; '' for one it lacks. */
export function attributesOf(el: Element | null | undefined): (name: string) => string {
  return name => (el && el.getAttribute && el.getAttribute(name)) || '';
}

/** A picture from its link, sent with no cookies and no referrer; null when it does not come. */
export function fetchPicture(url: string): Promise<Blob | null> {
  if (typeof fetch !== 'function') return Promise.resolve(null);
  return fetch(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }).then(
    res => (res && res.ok ? res.blob() : null),
    () => null,
  );
}

/** Whether the cursor is in a box being typed in. */
export function isTyping(): boolean {
  const a = document.activeElement;
  return a instanceof HTMLElement && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}

/** Whether Write Your Work is on in this browser. */
export function writingIsOn(): boolean {
  return typeof BuildFlags !== 'undefined' && BuildFlags.on('studentWriting');
}
