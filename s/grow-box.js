// @ts-check
/* A typing box grows with what is in it (s/student.js draws every screen,
   s/questionnaire.js and s/send-note.js grow a box as it is typed in). A box
   is measured by letting its height go, and for that moment the page is
   shorter. Safari keeps no place in a page that shrinks (it has no scroll
   anchoring), so pressing a rating or typing near the bottom of a reflection
   moved the page up under the student (Colin, Dec 4 2026). The page goes
   back to where it was. */
export const StudentGrowBox = (function () {
  'use strict';

  function scrollTop() {
    return window.scrollY || window.pageYOffset || 0;
  }

  /** @param {number} y */
  function keepPlace(y) {
    if (typeof window.scrollTo === 'function' && Math.abs(scrollTop() - y) > 1) window.scrollTo(0, y);
  }

  /** @param {HTMLElement} el */
  function grow(el) {
    const y = scrollTop();
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
    keepPlace(y);
  }

  /* Every box at once: all heights let go, then all read, then all set (one layout, not one a box).
     `y`: where the page was before it was drawn again (StudentGrowBox.at(), read before the new
     screen goes in: reading it after would lay out the new boxes short first). */
  /** @param {ArrayLike<HTMLElement>} list @param {number} [y] */
  function growAll(list, y) {
    if (y == null) y = scrollTop();
    const els = Array.prototype.slice.call(list);
    els.forEach(function (el) {
      el.style.height = 'auto';
    });
    els
      .map(function (el) {
        return el.scrollHeight;
      })
      .forEach(function (h, i) {
        els[i].style.height = h + 2 + 'px';
      });
    keepPlace(y);
  }

  return { at: scrollTop, grow: grow, growAll: growAll };
})();

window.StudentGrowBox = StudentGrowBox; // bridge until the classic files that read it import it
