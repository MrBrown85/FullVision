// @ts-check
/* kept-file.js — a .doc, Pages, PowerPoint, Excel, Keynote or Numbers file a student handed in as it is, kept for the teacher to download (Colin,
   Dec 1 2026: "Pages and .doc files are kept for you as downloads too, so a student can Send Just the File; you
   can't comment on those in FullVision"; docs/status/word-files.md, migrations/2026120106_keep_pages_doc.sql).

   The class's list says it on the submission: `kept: { kind, bytes }` (a key of KINDS) (public._submission_json),
   with no pages and no writing. Never behind a flag: the build flag keepFile gates only what a student is offered
   (s/send-kept.js); a kept file that exists always shows to its teacher, flag on or off. Loaded by the desktop
   and the phone (teacher-mobile/grade-kept.js draws the phone's card from it).

   - paneOr(cid, sub, paper): the grader's work pane for it: what it is, a plain line that it can't be marked up
     here, and Download the Pages File (or the Word File); otherwise the grader's own "Handed in on paper" box.
   - words(sub): the grader's line for what came in ("Pages File"), or ''.
   - The download: a 60-second link the edge function makes (studentWorkOriginalLink, teacher-original-link),
     named "<piece> - <student>.pages"; in Demo Mode the sample file in assets/sample-files/. Never shown in the
     page. Every text is escaped. */
import { esc } from './html.ts';

export const KeptFile = (function () {
  'use strict';
  var DOC_ICON =
    '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>';
  var DOWN_ICON = '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>';
  var KINDS = {
    pages: { what: 'Pages File', app: 'Pages', button: 'Download the Pages File' },
    doc: { what: 'Older Word File', app: 'Word', button: 'Download the Word File' },
    // 2026121901 (Colin, Dec 19 2026: "powerpoint files and excel docs as well"), with Apple's two beside Pages.
    pptx: { what: 'PowerPoint File', app: 'PowerPoint', button: 'Download the PowerPoint File' },
    ppt: { what: 'Older PowerPoint File', app: 'PowerPoint', button: 'Download the PowerPoint File' },
    xlsx: { what: 'Excel File', app: 'Excel', button: 'Download the Excel File' },
    xls: { what: 'Older Excel File', app: 'Excel', button: 'Download the Excel File' },
    key: { what: 'Keynote File', app: 'Keynote', button: 'Download the Keynote File' },
    numbers: { what: 'Numbers File', app: 'Numbers', button: 'Download the Numbers File' },
  };
  type Kind = keyof typeof KINDS;
  var DEMO_FILE = '/assets/sample-files/home-front-letter.doc';

  function icon(paths: string) {
    return (
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      paths +
      '</svg>'
    );
  }

  /**
   * The kept file's kind, when the submission is one (a key of KINDS), or ''.
   **/
  function kindOf(sub: GraderWorkSub): Kind | '' {
    const k: string = sub && sub.kept && typeof sub.kept === 'object' ? String(sub.kept.kind) : '';
    return Object.hasOwn(KINDS, k) ? (k as Kind) : '';
  }

  /** The kept files in what is shown: each member's of a group's work (GraderWorkSub.parts), or the one.*/
  function keptIn(sub: GraderWorkSub | PhoneWorkAnswer | null | undefined) {
    const parts = ((sub && (sub as GraderWorkSub).parts) || [sub]) as GraderWorkSub[];
    return parts.filter(kindOf);
  }

  /** The grader's line for what came in, or ''.*/
  function words(sub: GraderWorkSub | PhoneWorkAnswer | null | undefined) {
    return keptIn(sub)
      .map(s => KINDS[kindOf(s) as Kind].what)
      .join(' · ');
  }

  /** The grader's work pane: the kept file, or the grader's own box for work handed in on paper.
   */
  function paneOr(cid: string, sub: GraderWorkSub, paper: string) {
    const kept = keptIn(sub);
    if (!kept.length) return '<div class="grader-work-empty"><p>' + esc(paper) + '</p></div>';
    return kept.map(s => paneOf(cid, s)).join('');
  }
  function paneOf(cid: string, sub: GraderWorkSub) {
    const k = kindOf(sub) as Kind;
    var says = KINDS[k];
    return (
      '<section class="grader-work-empty kept-file" aria-label="' +
      esc(says.what) +
      '"><h3 class="grader-addwork-title kept-file-what"><span class="kept-file-icon">' +
      icon(DOC_ICON) +
      '</span>' +
      esc(says.what) +
      '</h3><p class="kept-file-line">' +
      esc('It can’t be marked up in FullVision. Download it to read it in ' + says.app + '.') +
      '</p><button type="button" class="grader-addwork-choose kept-file-get" data-kept-cid="' +
      esc(cid) +
      '" data-kept-sub="' +
      esc(String(sub.id)) +
      '" data-kept-kind="' +
      k +
      '">' +
      icon(DOWN_ICON) +
      '<span>' +
      esc(says.button) +
      '</span></button></section>'
    );
  }

  /**
   * The link that downloads it: { url, name, local } or null.
   **/
  function link(cid: string, id: string, kind: string) {
    var w = window;
    var mine = w._demoOriginals && w._demoOriginals[id];
    var demo = typeof w._isDemoSession === 'function' && w._isDemoSession();
    if (!mine && demo) {
      var name = (w.KeptFileDemo && w.KeptFileDemo.nameOf(cid, id)) || 'Handed In.' + kind;
      return fetch(DEMO_FILE)
        .then(function (res) {
          return res.ok ? res.blob() : null;
        })
        .then(function (blob) {
          return blob ? { url: URL.createObjectURL(blob), name: name, local: true } : null;
        })
        .then(null, function () {
          return null;
        });
    }
    return typeof w.studentWorkOriginalLink === 'function'
      ? w.studentWorkOriginalLink(cid, { id: id })
      : Promise.resolve(null);
  }

  /** Download pressed: the file saved, never shown. @param b the button */
  function download(b: HTMLButtonElement) {
    var k = b.getAttribute('data-kept-kind');
    if (!k || !Object.hasOwn(KINDS, k) || b.disabled) return;
    const says = KINDS[k as Kind];
    b.disabled = true;
    link(b.getAttribute('data-kept-cid') || '', b.getAttribute('data-kept-sub') || '', k || '').then(function (got) {
      b.disabled = false;
      var label = b.querySelector('span');
      if (label) label.textContent = got ? says.button : 'It Didn’t Download. Try Again';
      if (!got) return;
      var a = document.createElement('a');
      a.href = got.url;
      a.download = got.name;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      if ((got as { local?: boolean }).local)
        window.setTimeout(function () {
          URL.revokeObjectURL(got.url);
        }, 60000);
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', function (e) {
      var t = e.target as Element | null;
      var b = (t && t.closest ? t.closest('.kept-file-get') : null) as HTMLButtonElement | null;
      if (b) download(b);
    });
  }

  return { KINDS: KINDS, icon: icon, kindOf: kindOf, words: words, paneOr: paneOr, link: link };
})();

window.KeptFile = KeptFile; // bridge until the classic files that read it import it
