// @ts-check
/* bulletin-edit-files.js — the files of a sent bulletin in the desktop's Edit box (teacher/page-bulletins.js), each
   with Remove (Colin, Dec 9 2026: "do all 9 things"). A file taken off is only marked until Save
   (shared/data-bulletin-files.js saveBulletinChanges); Cancel puts it back. New files are the box's own chips, as
   for a new bulletin. */
import { esc } from '../shared/html.js';

export const BulletinEditFiles = (function () {
  'use strict';

  /** The bulletin's files still kept. @param {any} b @param {string[]} removed */
  function kept(b, removed) {
    return ((b && b.files) || []).filter(function (/** @type {any} */ f) {
      return removed.indexOf(f.id) < 0;
    });
  }

  /** Their pages, for the 20-page limit. @param {any} b @param {string[]} removed */
  function pages(b, removed) {
    return kept(b, removed).reduce(function (/** @type {number} */ n, /** @type {any} */ f) {
      return n + (Number(f.page_count) || 1);
    }, 0);
  }

  /** The kept files' chips, each with Remove. html-safe: titles go through esc. @param {any} b @param {string[]} removed */
  function chipsHtml(b, removed) {
    return kept(b, removed)
      .map(function (/** @type {any} */ f) {
        const n = Number(f.page_count) || 1;
        return (
          '<div class="bulletin-chip"><span class="bulletin-chip-name">' +
          esc(f.title || (f.kind === 'pdf' ? 'PDF' : 'Photo')) +
          '</span><span class="bulletin-chip-pages">' +
          esc(n + (n === 1 ? ' page' : ' pages')) +
          '</span><button type="button" class="bulletin-text-btn is-danger" data-bulletin="remove-file" data-file-id="' +
          esc(f.id) +
          '">Remove</button></div>'
        );
      })
      .join('');
  }

  return { kept: kept, pages: pages, chipsHtml: chipsHtml };
})();

window.BulletinEditFiles = BulletinEditFiles; // bridge until the classic files that read it import it
