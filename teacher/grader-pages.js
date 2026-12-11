// @ts-check
/* grader-pages.js — the pictures in the grader's work pane (teacher/assign-grader-work.js draws the pane).

   Every picture comes through one WorkThumbs holder for the dialog (shared/work-thumbs.js), so:
   - a page's thumbnail stands in the moment the pane is drawn, when it is in memory already (a tile on the Work
     tab or the Work Wall showed it), and otherwise as soon as it comes (it is asked for with the page, and is
     about a tenth of its size); the whole page takes its place when it is in, and nothing flashes;
   - a pane drawn again shows what the dialog holds and asks for nothing;
   - once the pages on screen are in, the pages of the students one step before and after are fetched, so a step
     to the next student shows their work at once.

   Held in memory only, and only while the dialog is open: the pages of the student shown and of the two beside
   them. GraderPages.release lets all of it go (the dialog closed, or its piece changed); the thumbnails go back to
   WorkKept's care (shared/work-kept.js) and the whole pages are let go. */
import { WorkThumbs } from '../shared/work-thumbs.js';

/**
 * A file of a submission, as the work list gives it.
 * @typedef {{ id: string, path?: string, thumb_path?: string }} GraderPageFile
 */
/**
 * What a dialog's work state keeps for its pictures.
 * @typedef {{ holder: ReturnType<typeof WorkThumbs.holder>, seen: Set<string>, timer: ReturnType<typeof setTimeout> | undefined }} GraderPagesState
 */

export const GraderPages = (function () {
  'use strict';

  // The neighbours' pages are asked for after this long even if a page on screen is still on its way.
  const AHEAD_MS = 2500;

  /** @param {GraderPageFile} file @param {string} [which] */
  function _hidden(file, which) {
    const img = document.createElement('img');
    img.setAttribute('data-work-pic', '');
    if (which) img.setAttribute('data-work-which', which);
    img.setAttribute('data-file-id', String(file.id));
    img.alt = '';
    return img;
  }

  // A whole page, not its thumbnail standing in: longer than a thumbnail's long side.
  /** @param {HTMLImageElement} img */
  function _whole(img) {
    return img.complete && Math.max(img.naturalWidth, img.naturalHeight) > PhotoShrink.THUMB_LONG_SIDE;
  }

  // Pictures asked for and held without being shown: each page's thumbnail, then the neighbours' pages.
  /** @param {HTMLElement} pane @param {GraderPageFile[]} files */
  function _aheadBox(pane, files) {
    const old = pane.querySelector('.grader-work-ahead');
    if (old) old.remove();
    const box = document.createElement('div');
    box.className = 'grader-work-ahead';
    box.hidden = true;
    files.forEach(function (f) {
      box.appendChild(_hidden(f));
    });
    pane.appendChild(box);
    return box;
  }

  /**
   * The pane was drawn for one student: its pictures go in.
   * @param {{ pages?: GraderPagesState | null }} w the dialog's work state
   * @param {HTMLElement} pane .grader-work-scroll
   * @param {string} cid
   * @param {GraderPageFile[]} files the pages shown
   * @param {() => GraderPageFile[]} near the pages of the students one step before and after
   */
  function show(w, pane, cid, files, near) {
    const st = (w.pages = w.pages || { holder: WorkThumbs.holder(), seen: new Set(), timer: undefined });
    clearTimeout(st.timer);
    const box = _aheadBox(pane, files);
    let pool = files;
    const lookup = function (/** @type {Element} */ img) {
      const at = /** @type {HTMLElement | null} */ (img.closest('[data-file-id]'));
      return pool.find(function (f) {
        return !!at && String(f.id) === at.dataset.fileId;
      });
    };
    const imgs = /** @type {HTMLImageElement[]} */ (Array.from(pane.querySelectorAll('.grader-work-img')));
    const ahead = function () {
      if (!box.isConnected || box.dataset.ahead) return;
      box.dataset.ahead = '1';
      clearTimeout(st.timer);
      const others = near();
      pool = files.concat(others);
      others.forEach(function (f) {
        box.appendChild(_hidden(f, 'page'));
      });
      st.holder.fill(pane, cid, lookup);
      // The pages of a student two steps away are let go.
      st.holder.sweep();
    };
    const loaded = function (/** @type {HTMLImageElement} */ img) {
      const surface = img.closest('.grader-work-surface');
      if (surface) surface.classList.add('is-loaded');
    };
    imgs.forEach(function (img) {
      img.addEventListener('load', function () {
        st.seen.add(String(img.getAttribute('src')));
        loaded(img);
        if (imgs.every(_whole)) ahead();
      });
    });
    st.holder.fill(pane, cid, lookup);
    // A picture this dialog has shown before is not grey for a frame while the browser puts it back.
    imgs.forEach(function (img) {
      if (st.seen.has(String(img.getAttribute('src')))) loaded(img);
    });
    st.timer = setTimeout(ahead, AHEAD_MS);
  }

  /** @param {{ pages?: GraderPagesState | null } | null | undefined} w */
  function release(w) {
    if (!w || !w.pages) return;
    clearTimeout(w.pages.timer);
    w.pages.holder.releaseAll();
    w.pages = null;
  }

  return { show: show, release: release, AHEAD_MS: AHEAD_MS };
})();

window.GraderPages = GraderPages; // bridge until the classic files that read it import it
