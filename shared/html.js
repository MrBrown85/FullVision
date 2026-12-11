// @ts-check
/* Text into HTML: the one escape helper every page loads first (desktop,
   phone, the student page and sign-in). Safe in element content and in a
   quoted attribute value; not for a URL, a script or a style. Nothing
   (null, undefined, false, NaN) prints as ''; any other value, 0 included,
   prints as its text.
   A module (docs/plans/es-modules-plan.md, slice 2): a module imports these; the classic files still read them
   as globals, which the bridge below sets. */
export function esc(value) {
  if (value == null || value === false || (typeof value === 'number' && isNaN(value))) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** A 16 px icon, hidden from screen readers and drawn in the text's colour: a line drawing from fixed SVG markup
   (never typed text), as the quiz screens' arrows, chevrons, book and eye are. @param {string} body */
export function icon16(body) {
  return (
    '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" ' +
    'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
    body +
    '</svg>'
  );
}

/* The grip on an item that moves (an Ordering's items): six dots, 16 px, hidden from screen readers. */
export const ICON16_GRIP =
  '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">' +
  [4, 8, 12]
    .map(y => '<circle cx="6" cy="' + y + '" r="1.1"></circle><circle cx="10" cy="' + y + '" r="1.1"></circle>')
    .join('') +
  '</svg>';

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { esc, icon16, ICON16_GRIP });

/* A picture that cannot load (a link that ran out, a photo still on its
   way, no connection) shows a light grey box with a small picture icon,
   not the browser's broken-picture mark (Colin, 2026-11-14). Every page
   loads this file first, so one listener covers them all: an image's
   error marks it fv-img-broken, and teacher/styles.css and s/student.css
   draw the box in the image's own size. Its source and alt text are not
   touched. A later load takes the mark off. Errors do not bubble, so it
   listens on the way down. */
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener(
    'error',
    function (e) {
      var t = /** @type {any} */ (e.target);
      if (t && t.tagName === 'IMG' && t.classList) t.classList.add('fv-img-broken');
    },
    true,
  );
  document.addEventListener(
    'load',
    function (e) {
      var t = /** @type {any} */ (e.target);
      if (t && t.tagName === 'IMG' && t.classList) t.classList.remove('fv-img-broken');
    },
    true,
  );
}
