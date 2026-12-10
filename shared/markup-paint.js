// @ts-check
/* markup-paint.js — Mark Up's marks over a page wherever the teacher sees it,
   not only in Mark Up (Colin, Dec 6 2026: "i should be able to see what i've
   marked up on it from all other views, too"): the phone's grading card, its
   Full Screen and peek, and the work viewer (Work Wall, Work tab).

   Still data over the photo, never burned in (DECISIONS, "Grades, photos and
   sign-in" 4), drawn by shared/markup-draw.js's svgHtml. The layer goes right
   after the img, in a parent that is positioned and the img's own size (CSS:
   .markup-over, teacher/work-wall.css). It follows the img's object-fit and
   object-position, so the marks stay on the paper whether the picture is
   cropped (cover), fitted (contain) or at its own shape. Drawn again when a
   picture loads (the thumbnail, then the page) and only when the marks
   change; no marks, no layer. The teacher's working copy is drawn
   (getPageMarkup), never what a student was given.

   MarkupPaint.paint(img, marks)        one page
   MarkupPaint.all(root, cid, fileOf)   every whole page in root: fileOf(img) is its file */
export const MarkupPaint = (function () {
  'use strict';

  /** @param {any} marks */
  function _has(marks) {
    return !!(marks && Array.isArray(marks.marks) && marks.marks.length);
  }

  /** The SVG's preserveAspectRatio that draws the page where the img draws its picture. @param {HTMLImageElement} img */
  function _fit(img) {
    const cs = window.getComputedStyle(img);
    const fit = cs.objectFit;
    if (fit !== 'cover' && fit !== 'contain') return 'none';
    const pos = String(cs.objectPosition || '50% 50%').split(/\s+/);
    /** @param {string | undefined} v */
    const at = function (v) {
      if (v === '0%' || v === '0px' || v === 'left' || v === 'top') return 'Min';
      if (v === '100%' || v === 'right' || v === 'bottom') return 'Max';
      return 'Mid';
    };
    return 'x' + at(pos[0]) + 'Y' + at(pos[1] || '50%') + (fit === 'cover' ? ' slice' : ' meet');
  }

  /** @param {HTMLImageElement} img @param {any} marks */
  function paint(img, marks) {
    if (!img || !img.parentNode) return;
    const held = /** @type {any} */ (img);
    const next = img.nextElementSibling;
    const layer = next && next.classList.contains('markup-over') ? /** @type {any} */ (next) : null;
    held._fvMarks = _has(marks) ? marks : null;
    if (!held._fvMarks || !(img.naturalWidth > 0)) {
      if (layer) layer.remove();
      if (held._fvMarks && !held._fvMarksWait) {
        held._fvMarksWait = true;
        img.addEventListener('load', function () {
          if (held._fvMarks) paint(img, held._fvMarks);
        });
      }
      return;
    }
    const D = /** @type {any} */ (window).MarkupDraw;
    const svg = D.svgHtml(marks, D.aspect(img)).replace(
      'preserveAspectRatio="none"',
      'preserveAspectRatio="' + _fit(img) + '"',
    );
    if (layer && layer._svg === svg) return;
    // Read as SVG, not HTML: svgHtml formats every number and escapes a note's words.
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    if (doc.documentElement.nodeName !== 'svg') return;
    const box = layer || document.createElement('div');
    box.className = 'markup-over';
    box.setAttribute('aria-hidden', 'true');
    box.replaceChildren(document.importNode(doc.documentElement, true));
    box._svg = svg;
    if (!layer) img.insertAdjacentElement('afterend', box);
  }

  /** @param {ParentNode | null} root @param {string} cid @param {(img: Element) => any} fileOf */
  function all(root, cid, fileOf) {
    if (!root) return;
    root.querySelectorAll('img[data-work-pic][data-work-which="page"]').forEach(function (img) {
      const f = fileOf(img);
      const row = f && f.id ? getPageMarkup(cid, f.id) : null;
      paint(/** @type {HTMLImageElement} */ (img), row && row.marks);
    });
  }

  return { paint: paint, all: all };
})();

window.MarkupPaint = MarkupPaint; // bridge until the classic files that read it import it
