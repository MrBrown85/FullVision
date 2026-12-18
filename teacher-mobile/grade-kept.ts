// @ts-check
/* grade-kept.js — a .doc or Pages file a student handed in as it is, on the phone's grading card (Colin, Dec 1
   2026: "Pages and .doc files are kept for you as downloads too ... you can't comment on those in FullVision";
   docs/plans/word-files-plan.md). The desktop grader's pane in the phone's card: what it is, a plain line that it
   can't be marked up, and its download. shared/kept-file.js holds the kind, the words, the icon and the download
   (its one listener saves the file, never shows it). Never behind a flag: a kept file that exists always shows.
   teacher-mobile/grade-writing.js puts it on the card where writing would be (html); the card's line says what
   came in ("Sent Dec 1 · Pages File", shared/writing-work.js). Every text is escaped. */
import { esc } from '../shared/html.ts';

export const MKeptFile = (function () {
  'use strict';
  var DOWN_ICON = '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>';
  var DOC_ICON =
    '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>';

  /** Whether a submission is a kept file.*/
  function has(sub: Parameters<typeof WritingWork.has>[0]) {
    return !!(window.KeptFile && window.KeptFile.kindOf(sub as GraderWorkSub));
  }

  /**
   * The kept file's place on a card.
   **/
  function html(cid: string, sub: Parameters<typeof WritingWork.has>[0]) {
    var K = window.KeptFile;
    var k = has(sub) ? K.kindOf(sub as GraderWorkSub) : '';
    if (!k) return '';
    var says = K.KINDS[k as 'doc' | 'pages'];
    return (
      '<section class="m-kept" aria-label="' +
      esc(says.what) +
      '"><h3 class="m-kept-what"><span class="m-kept-icon">' +
      K.icon(DOC_ICON) +
      '</span>' +
      esc(says.what) +
      '</h3><p class="m-kept-line">' +
      esc('It can’t be marked up in FullVision. Download it to read it in ' + says.app + '.') +
      '</p><button type="button" class="m-kept-get kept-file-get" data-kept-cid="' +
      esc(cid) +
      '" data-kept-sub="' +
      esc(String(sub!.id)) +
      '" data-kept-kind="' +
      k +
      '">' +
      K.icon(DOWN_ICON) +
      '<span>' +
      esc(says.button) +
      '</span></button></section>'
    );
  }

  return { has: has, html: html };
})();

window.MKeptFile = MKeptFile; // bridge until the classic files that read it import it
