// @ts-check
/* send-word-from.js — Your Work Is in Google Docs, Word or Pages (artboard 66 of the board's row "Word Files Become
   Writing"; docs/plans/word-files-plan.md): the sheet the Help button opens on Check and Hand In ("Where Is Your Work?"; Colin, Dec 4 2026).
   Copy and paste into Write It Here comes first; then how to send it as a Word file. The steps are for the device
   in use (a finger or a mouse). They are drafts: Colin's review asks for each to be checked on a real iPhone, iPad
   and computer before they ship. s/send-word-view.js draws it; every text is escaped. */
import { esc } from '../shared/html.js';

export const SendWordFrom = (function () {
  'use strict';
  var X = '<path d="M18 6L6 18"/><path d="M6 6l12 12"/>';
  var CLIP =
    '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>';

  /** @param {string} paths @param {number} [size] */
  function icon(paths, size) {
    var n = String(size || 18);
    return (
      '<svg viewBox="0 0 24 24" width="' +
      n +
      '" height="' +
      n +
      '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      paths +
      '</svg>'
    );
  }

  /** A phone or tablet (a finger, not a mouse): the steps say press and tap. */
  function touch() {
    try {
      return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    } catch (e) {
      return false;
    }
  }
  /** How to copy every word, on this device. */
  function copySteps() {
    return touch()
      ? 'Press and hold the words, tap Select All, then Copy. Come back and tap Paste It Here.'
      : 'Select all the words (Ctrl+A, or ⌘A on a Mac), then copy them (Ctrl+C or ⌘C). Come back and click Paste It Here.';
  }

  /* Getting the work out of Google Docs, Word or Pages (66). Drafts: Colin's review asks for each to be checked
     on a real iPhone, iPad and computer before they ship. */
  var FROM = {
    docs: {
      tab: 'Google Docs',
      title: 'Your Work Is in Google Docs',
      copy: ['In Google Docs, open your work.', 'COPY'],
      file: [
        'Tap ⋯, then Share and Export, then Send a Copy.',
        'Choose Word (.docx), then Save to Files.',
        'Come back and tap Choose a File.',
      ],
    },
    word: {
      tab: 'Word',
      title: 'Your Work Is in Word',
      copy: ['In Word, open your work.', 'COPY'],
      file: [
        'In Word on a phone or online: File, then Save a Copy (or Download a Copy).',
        'Keep it as a Word Document (.docx), in Files or your Downloads.',
        'Come back and tap Choose a File.',
      ],
    },
    pages: {
      tab: 'Pages',
      title: 'Your Work Is in Pages',
      copy: ['In Pages, open your work.', 'COPY'],
      file: ['Tap ⋯, then Export, then Word.', 'Save it to Files.', 'Come back and tap Choose a File.'],
    },
  };

  /** @param {string[]} steps */
  function steps(steps) {
    var copy = touch()
      ? 'Press and hold the words, tap Select All, then Copy.'
      : 'Select all the words (Ctrl+A, or ⌘A on a Mac), then copy them (Ctrl+C or ⌘C).';
    return (
      '<ol class="sp-wd-steps">' +
      steps
        .map(function (s) {
          return '<li>' + esc(s === 'COPY' ? copy : s) + '</li>';
        })
        .join('') +
      '</ol>'
    );
  }

  /** The sheet (66). @param {string} app */
  function html(app) {
    var f = FROM[/** @type {keyof typeof FROM} */ (app)] || FROM.docs;
    return (
      '<div class="sp-wd-sheet-back" data-act="word-from-close" aria-hidden="true"></div>' +
      '<section class="sp-wd-sheet" role="dialog" aria-modal="true" aria-labelledby="sp-wd-from-title">' +
      '<div class="sp-wd-sheet-head"><h2 class="sp-wd-sheet-title" id="sp-wd-from-title" tabindex="-1">' +
      'Where Is Your Work?' +
      '</h2><button type="button" class="sp-wd-close" data-act="word-from-close" aria-label="Close">' +
      icon(X, 14) +
      '</button></div><div class="sp-wd-tabs" role="tablist">' +
      Object.keys(FROM)
        .map(function (k) {
          var on = FROM[/** @type {keyof typeof FROM} */ (k)] === f;
          return (
            '<button type="button" role="tab" class="sp-wd-tab" data-act="word-from-' +
            k +
            '" aria-selected="' +
            on +
            '">' +
            esc(FROM[/** @type {keyof typeof FROM} */ (k)].tab) +
            '</button>'
          );
        })
        .join('') +
      '</div><div class="sp-wd-way"><h3 class="sp-wd-way-title">Easiest: Copy and Paste</h3>' +
      steps(f.copy.concat([touch() ? 'Come back and tap Paste It Here.' : 'Come back and click Paste It Here.'])) +
      '<button type="button" class="sp-btn sp-btn-primary sp-wd-paste" data-act="word-paste">' +
      icon(CLIP) +
      '<span>Paste It Here</span></button></div>' +
      '<div class="sp-wd-way"><h3 class="sp-wd-way-title">Or Hand It In as a Word File</h3>' +
      steps(f.file) +
      '</div></section>'
    );
  }

  return { html: html, touch: touch, copySteps: copySteps, icon: icon };
})();

window.SendWordFrom = SendWordFrom; // bridge until the classic files that read it import it
