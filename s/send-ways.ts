// @ts-check
/* send-ways.js — the ways in on Check and Send follow the teacher's five ticks (docs/plans/
   student-work-card-plan.md, slice P1): Photos, Files, Text Editor, Recording, Link.

   The student page's read (`work`, student_submit.work) carries each piece's `takes: { photos, files, writing,
   recording, link }` (migration 2026120205); shared/student-view.js keeps it on the piece as `send.kinds`. A read
   without it (an older server, Demo Mode's sample, an old cached page) gives no kinds, and every way in is
   decided exactly as before: Photos and Text Editor on, Files from students_send, Recording and Link from the
   recording list.

   - Photos: Use the Camera, and images in Choose a File (a page `from: 'photo'`).
   - Files: PDFs in Choose a File (`from: 'pdf'`).
   - Text Editor: Write It Here, and everything Word: a .docx as writing with its pictures as pages, the Word file
     kept for the teacher, a .doc or Pages file sent as it is, and that flow's Send a PDF and Choose a PDF Instead
     (every page of it `from: 'word'`; s/send-word*.js, s/send-kept.js). With Text Editor off, no Word file at all.
   - Recording: Record Here's block (s/rec.js), drawn from the tick without waiting for the recording list, with
     Choose an Audio File and, with Link, its own Paste a Link. Choose a File that would take only audio is left
     out beside it.
   - Link without Recording: Paste a Link here.
   - The order is the board's: Record Here first (its block, above), then Use the Camera, Choose a File, Write It
     Here, Paste a Link; with Record Here on, Choose a File comes before Use the Camera (s/rec.css). The first is
     the filled one; with Text Editor alone, Write It Here is first and filled.
   - The line under them is today's for the ticks it was written for, and none for any other.
   - Preview as Student (teacher/preview-send.js) has no recording screens: Record Here and Paste a Link show
     there as the student would see them, but greyed and not pressable (nothing is sent from a preview).

   What the page does when the ticks change while it is open (kind_off, pages the piece no longer takes) is
   s/send-ways-held.js. Loaded before s/send.js on the student page and in the teacher app, so both draw a piece
   through these same functions. */
import { esc } from '../shared/html.ts';
import type { StudentPageState } from './student.ts';

export const SendWays = (function () {
  'use strict';
  var StudentPage = window.StudentPage;
  var KINDS = ['photos', 'files', 'writing', 'recording', 'link'];
  var S: StudentPageState | null = null;
  var SVG =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">';
  var LINK_ICON =
    SVG +
    '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
  var MIC_ICON =
    SVG + '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>';

  const ICONS = {
    camera: '<path d="M4 8.5h3l1.6-2.2h6.8L17 8.5h3v10H4z"/><circle cx="12" cy="13.2" r="3.2"/>',
    file: '<path d="M7 3.5h6.5L18 8v12.5H7z M13.5 3.5V8H18"/>',
    pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  };
  /** The line icon before a way in's words (the board's paths), by its label; '' for a label with none.
   */
  function iconFor(label: string) {
    const n = /^(Use the Camera|Retake)/.test(label)
      ? 'camera'
      : /^(Choose a File|Choose Another File|Choose a PDF|Hand In a PDF)/.test(label)
        ? 'file'
        : label === 'Write It Here'
          ? 'pencil'
          : '';
    return n ? SVG + ICONS[n] + '</svg>' : '';
  }

  /** A way in's label with its icon before it, escaped.*/
  function labelHtml(label: string) {
    return iconFor(label) + esc(label);
  }

  /** The piece's five kinds as the server read them, or null when the read had none.*/
  function kinds(p: SvPiece | null) {
    var k = p && p.send && p.send.kinds;
    if (!k || typeof k !== 'object') return null;
    var out: Record<string, boolean> = {};
    KINDS.forEach(function (n) {
      out[n] = k![n] === true;
    });
    return out;
  }

  /** Whether piece `p` takes kind `n`. Without kinds, as before: Files from students_send, the rest yes (Recording
      and Link are then the recording list's to say).*/
  function takes(p: SvPiece, n: string) {
    var k = kinds(p);
    if (k) return k[n] === true;
    return n === 'files' ? !!(p && p.send && p.send.takes === 'photos_files') : true;
  }

  /** The piece a send is for, as the page draws it now.*/
  function pieceOf(send: StudentSendJob) {
    var v = S && send && typeof StudentPage.viewOf === 'function' ? StudentPage.viewOf(S) : null;
    return (
      (v &&
        (v.work || []).filter(function (x) {
          return x.id === send.id;
        })[0]) ||
      null
    );
  }

  /**
   * Whether a send's piece takes kind `n`; yes when the piece is not on the page (nothing to go by).
   **/
  function sendTakes(send: StudentSendJob, n: string) {
    var p = pieceOf(send);
    return p ? takes(p, n) : true;
  }

  /** The kind a page needs, by where it came from. A page that does not say needs Photos or Files, as the server
      takes it. @param f a page's `from` (s/send.js) */
  function needs(f: string | undefined) {
    if (f === 'pdf') return ['files'];
    if (f === 'word') return ['writing'];
    return f ? ['photos'] : ['photos', 'files'];
  }

  /**
   * Whether piece `p` takes a page that came from `f`.
   **/
  function takesPage(p: SvPiece, f: string | undefined) {
    return needs(from({ from: f })).some(function (n) {
      return takes(p, n);
    });
  }

  /** Where a page came from, as the server reads it: a photo, a page of a PDF, or a page made in the Word flow;
      undefined when the device does not know (a page kept from before).*/
  function from(pg: { from?: string } | null | undefined) {
    var f = pg && pg.from;
    if (!f) return undefined;
    return f === 'pdf' || f === 'word' ? f : 'photo';
  }

  /** The `from` of pages made from a chosen file: PhotoShrink's kind, or 'word' when the file was chosen inside the
      Word flow (Send a PDF, Choose a PDF Instead: s/send-word-view.js marks those choosers, and the change below
      marks each file as it is chosen, so the mark goes with the file however long it takes to read).
     */
  function pageFrom(file: File | null | undefined, kind: string) {
    return file && file.fvFrom === 'word' ? 'word' : kind;
  }

  /** Whether Use the Camera (and a Retake) is offered on this send.*/
  function camera(send: StudentSendJob | null) {
    return !send || sendTakes(send, 'photos');
  }

  /** Whether the piece takes a recording, for this page: the tick when the read carries it, else the recording
      list (s/rec.js).*/
  function recording(p: SvPiece) {
    var R = window.RecStudent;
    if (!R || !R.on()) return false;
    return kinds(p) ? takes(p, 'recording') : R.takes(p.id);
  }

  /** What Choose a File and Add Page or File take; '' for nothing.*/
  function accept(p: SvPiece) {
    var w = window;
    var own = [takes(p, 'photos') ? 'image/*' : '', takes(p, 'files') ? 'application/pdf' : ''].filter(Boolean);
    var word = w.SendWord ? w.SendWord.accept(p) : ''; // where Text Editor is ticked (s/send-word.js)
    var audio = w.RecFile && recording(p) ? ',audio/*' : ''; // a piece that takes a recording (s/rec-file.js)
    const alone = w.SendKept ? w.SendKept.accept(p) : ''; // PowerPoint, Excel, Keynote, Numbers (s/send-kept.js)
    return (own.join(',') + word + alone + audio).replace(/^,/, '');
  }

  /**
   * A way in that cannot be pressed here (Preview as Student).
   **/
  function shownOnly(icon: string, label: string, cls: string) {
    return '<button type="button" class="sp-btn ' + cls + ' sp-ways-shown" disabled>' + icon + esc(label) + '</button>';
  }

  /** Record Here, in Preview as Student only: the student page draws its own block (s/rec.js).*/
  function previewRecHtml(p: SvPiece) {
    var R = window.RecStudent;
    return !R && S && S.preview && takes(p, 'recording') && kinds(p)
      ? shownOnly(MIC_ICON, 'Record Here', 'sp-btn-primary')
      : '';
  }

  /**
   * Paste a Link, here, for a piece that takes a link and has no Record Here block.
   **/
  function linkHtml(p: SvPiece, cls: string) {
    var R = window.RecStudent;
    if (!kinds(p) || !takes(p, 'link') || recording(p)) return '';
    if (!R) return S && S.preview ? shownOnly(LINK_ICON, 'Paste a Link', cls) : '';
    if (!R.on()) return '';
    return (
      '<button type="button" class="sp-btn ' +
      cls +
      ' sp-ways-link" data-act="rec-link-start" data-piece="' +
      esc(p.id) +
      '">' +
      LINK_ICON +
      'Paste a Link</button>'
    );
  }

  /** The line under the ways in: today's, for the ticks it was written for; '' for any other.*/
  function hint(p: SvPiece) {
    var k = kinds(p);
    var photos = takes(p, 'photos');
    var files = takes(p, 'files');
    var SW = window.SendWriting;
    var writing = !!(SW && SW.on(p));
    // Photos alone: what this page can take of the five (Write It Here only where the editor is loaded).
    var alone = !k || !(files || writing || k.recording || k.link);
    if (!photos) return '';
    if (!files && !writing) return alone ? 'Take a photo of each page.' : '';
    if (!files) return 'Photos, or Word, PowerPoint or Excel files.';
    return writing
      ? 'Photos, PDFs, or Word, PowerPoint or Excel files.'
      : 'Send photos, a PDF, or a PowerPoint or Excel file. Made it in Word or Google? Save it as a PDF first.';
  }

  /**
   * The ways in, before any page is chosen.
   *@param pick s/send.js's file chooser button
   */
  function startHtml(send: StudentSendJob, p: SvPiece, pick: Function) {
    var w = window;
    var file = accept(p);
    var rec = recording(p);
    if (rec && file === 'audio/*') file = ''; // Choose an Audio File is in Record Here's block, above
    var recHere = previewRecHtml(p);
    // Once a page or writing is added, Hand It In is the only filled button: every way in is tinted (Colin, Dec 4
    // 2026). Before, the first way in is filled; with Record Here above, s/rec.css tints them all.
    const added = !!(send && (send.pages.length || w.SendWriting.has(send)));
    var first = !recHere && !added;
    var cls = function () {
      var c = first ? 'sp-btn-primary' : 'sp-btn-tint';
      first = false;
      return c;
    };
    var write = w.SendWriting.startHtml(send, p);
    // Text Editor alone: Write It Here first, and filled.
    var writeFirst = !!write && !takes(p, 'photos') && !takes(p, 'files');
    if (writeFirst) write = write.replace('sp-btn-tint', cls());
    var cam = takes(p, 'photos') ? pick('Use the Camera', cls(), 'image/*', { capture: true }) : '';
    var choose = file ? pick('Choose a File', cls(), file, { multiple: true }) : '';
    var link = linkHtml(p, cls());
    var words = hint(p);
    return (
      '<div class="sp-send-add sp-send-start">' +
      recHere +
      (writeFirst ? write : '') +
      cam +
      choose +
      (writeFirst ? '' : write) +
      link +
      w.SendWord.hintHtml(words) +
      '</div>'
    );
  }

  /** Whether the send has no pages or writing to go and its piece takes none: no note and no send button then
      (a piece that takes only a recording or a link sends from its own screen).*/
  function pagesOff(send: StudentSendJob, p: SvPiece) {
    var SW = window.SendWriting;
    if (!kinds(p) || send.pages.length || SW.has(send)) return false;
    return !takes(p, 'photos') && !takes(p, 'files') && !SW.on(p);
  }

  StudentPage.addScreens({
    file: 'send-ways',
    // Files chosen inside the Word flow (data-from="word") are marked so, each file, before s/send.js reads them.
    change: function (el: HTMLInputElement | null | undefined) {
      var from = el && el.getAttribute ? el.getAttribute('data-from') : '';
      Array.prototype.forEach.call((from && el!.files) || [], function (f: File) {
        f.fvFrom = from!;
      });
    },
    share: function (state: StudentPageState) {
      S = state;
    },
  });

  return {
    KINDS: KINDS,
    kinds: kinds,
    takes: takes,
    piece: pieceOf,
    sendTakes: sendTakes,
    takesPage: takesPage,
    needs: needs,
    from: from,
    pageFrom: pageFrom,
    camera: camera,
    recording: recording,
    accept: accept,
    iconFor: iconFor,
    labelHtml: labelHtml,
    hint: hint,
    startHtml: startHtml,
    pagesOff: pagesOff,
    state: function () {
      return S;
    },
  };
})();

window.SendWays = SendWays; // bridge until the classic files that read it import it
