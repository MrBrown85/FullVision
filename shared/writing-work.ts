// @ts-check
/* writing-work.js — a student's writing, read by the teacher (Write Your Work, W5;
   docs/plans/student-writing-plan.md, "The teacher: reading and commenting in the grader").

   A submission can carry writing: the class's list gives `writing: {chars, start}` on it (public._submission_json,
   migrations/2026112702_student_writing.sql: its length and its first 280 characters of plain text), and the whole
   of it comes from get_submission_writing(submission), for the class's teacher only. Writing alone is work handed
   in, never "on paper".

   - In the grader it is the first page of the work pane: a white sheet at Fit Width, Whole Page and the zoom
     like a photo page (teacher/grader-view.js sizes it), its words scaled with the sheet; any photos follow it.
     It is not a page surface, so Mark Up and Rotate stay with the photos.
   - Assignments, the Work Wall and the teacher's student page show its first lines on a sheet where a photo's
     thumbnail would be.

   Demo Mode's sample writing (shared/seed-data.js, with the build flag studentWriting on) keeps its whole
   document on the submission, as `writing.body`; nothing here calls the server for it. Every word is escaped
   (WritingHtml). */
import { KeptFile } from './kept-file.ts';

export const WritingWork = (function () {
  'use strict';
  /** A submission whose writing is read (its id may be a number from the grader). */
  type WorkSub = Omit<FvWorkSubmission, 'id'> & { id?: string | number };
  var BASE_PX = 16;
  var loaded: Record<string, import('../types/strict/L0-04').WrittenWork> = {}; // submission id → { body } | { failed: true }, held while the class is open
  var asked: Record<string, Promise<import('../types/strict/L0-04').WrittenWork | null>> = {}; // submission id → the promise of its writing

  function esc(s: string) {
    return window.WritingHtml.esc(s);
  }

  /** The submissions with writing in what is shown: each member's of a group's work (GraderWorkSub.parts), or the one.*/
  function written(sub: GraderWorkSub | FvWorkSubmission | WorkSub | undefined | null) {
    const parts: WorkSub[] = (sub && (sub as GraderWorkSub).parts) || (sub ? [sub] : []);
    return parts.filter(s => !!s.writing && s.writing.chars > 0);
  }

  /** Whether a submission carries writing.*/
  function has(sub: Parameters<typeof written>[0]) {
    return written(sub).length > 0;
  }

  /** The grader's line for what came in: "Writing · 2 photos", "3 photos · 1 link".
     @param photos (the grader's words for the photos)*/
  function words(sub: GraderWorkSub | PhoneWorkAnswer | undefined | null, photos: string, links: number) {
    var n = ((sub && sub.files) || []).length;
    var parts = [];
    if (has(sub)) parts.push('Writing');
    // A .doc or Pages file handed in as it is (shared/kept-file.js; shown whatever keepFile says): "Pages File".
    const kept = KeptFile.words(sub);
    if (kept) parts.push(kept);
    if (n || !parts.length) parts.push(photos);
    if (links) parts.push(links + (links === 1 ? ' link' : ' links'));
    return parts.join(' · ');
  }

  /**
   * Its first lines, for a sheet: the title line, then up to `more` lines after it.
   **/
  function firstLines(sub: FvWorkSubmission | undefined | null, more: number) {
    var lines = String((sub && sub.writing && sub.writing.start) || '')
      .split('\n')
      .map(function (l) {
        return l.replace(/\t/g, ' ').trim();
      })
      .filter(Boolean);
    return { title: lines[0] || '', rest: lines.slice(1, 1 + more) };
  }

  /** A small white sheet of its first lines, where a photo's thumbnail would be; '' with no writing.
     @param label (what a screen reader says: whose writing) */
  function thumbHtml(sub: FvWorkSubmission | undefined | null, label: string) {
    if (!has(sub)) return '';
    var f = firstLines(sub, 6);
    return (
      '<span class="wr-thumb" role="img" aria-label="' +
      esc(label) +
      '"><span class="wr-thumb-title">' +
      esc(f.title) +
      '</span>' +
      f.rest
        .map(function (l) {
          return '<span class="wr-thumb-line">' + esc(l) + '</span>';
        })
        .join('') +
      '</span>'
    );
  }

  /**
   * The See the Work glance's first page: its first lines on a sheet `w` × `h` px.
   **/
  function glanceHtml(sub: FvWorkSubmission, w: number, h: number) {
    return (
      '<span class="ww-glance-writing" style="width:' +
      Math.round(w) +
      'px;height:' +
      Math.round(h) +
      'px">' +
      thumbHtml(sub, '') +
      '</span>'
    );
  }

  /** Whose writing `one` is, "Ana Avila’s Writing", where a group sent two or more; else ''.*/
  function whose(cid: string, sub: GraderWorkSub | PhoneWorkAnswer, one: WorkSub) {
    const st = written(sub).length > 1 && getStudents(cid).find((s: FvStudent) => s.id === one.enrollment_id);
    return st ? displayNameWithLast(st) + '’s Writing' : '';
  }

  /** The grader's first page: a sheet the writing is drawn into (fill); '' with no writing.*/
  function sheetHtml(cid: string, sub: GraderWorkSub) {
    return written(sub)
      .map(s => oneSheetHtml(s, whose(cid, sub, s)))
      .join('');
  }
  function oneSheetHtml(sub: WorkSub, by: string) {
    return (
      '<section class="grader-work-sheet is-writing" aria-label="' +
      esc(by || 'Writing') +
      '" data-sub="' +
      esc(String(sub.id)) +
      '">' +
      (by ? '<h3 class="grader-writing-by">' + esc(by) + '</h3>' : '') +
      '<div class="grader-work-page"><div class="grader-work-writing" data-sub="' +
      esc(String(sub.id)) +
      '"><p class="grader-writing-wait" role="status">Opening the writing…</p></div></div></section>'
    );
  }

  /** The pages the grader's pane shows: the writing's sheet and the photos. Notes on `w` how many are photos
      (w.photoPages), for the tool bar's Rotate.*/
  function pages(sub: GraderWorkSub | null, w: GraderWorkView | null | undefined) {
    var n = ((sub && sub.files) || []).length;
    if (w) {
      w.photoPages = n;
      w.hasWriting = has(sub);
    }
    return n + written(sub).length;
  }

  /**
   * The whole writing of a submission: a promise of { body } or null when it cannot be had.
   **/
  function load(cid: string, sub: WorkSub) {
    var id = String(sub.id);
    if (loaded[id]) return Promise.resolve(loaded[id].failed ? null : loaded[id]);
    if (sub.writing && sub.writing.body) {
      loaded[id] = { body: sub.writing.body };
      return Promise.resolve(loaded[id]);
    }
    if (typeof _isDemoSession === 'function' && _isDemoSession()) return Promise.resolve(null);
    if (!asked[id]) {
      asked[id] = _callRpcWithAuthGuard(
        'get_submission_writing',
        { p_submission_id: id },
        { suppressSessionExpiredModal: true },
      ).then(
        function (res) {
          var data = res && !res.error ? _rpcObject(res.data) : null;
          delete asked[id];
          if (!data || !data.body) return null; // asked again the next time it is shown
          // The working comments come with it (shared/data-writing-comments.js reads them).
          loaded[id] = {
            body: data.body,
            comments: data.comments || [],
            rev: data.rev || 0,
            waiting: !!data.waiting,
            original: Number(data.original_bytes) || 0, // the Word file it came from, kept (2026113001)
          };
          return loaded[id];
        },
        function () {
          delete asked[id];
          return null;
        },
      );
    }
    return asked[id];
  }

  /**
   * The writing drawn into the grader's sheet in `pane`, once it is in.
   **/
  function fill(pane: HTMLElement | null | undefined, cid: string, sub: WorkSub | null) {
    const boxes = pane ? pane.querySelectorAll<HTMLElement>('.grader-work-writing') : [];
    written(sub).forEach((s, i) => fillOne(boxes[i], cid, s));
  }
  function fillOne(box: HTMLElement | undefined, cid: string, sub: WorkSub) {
    if (!box || box.dataset.drawn === String(sub!.id)) return;
    load(cid, sub!).then(function (got) {
      // The pane moved on (another student or version): this sheet is not on screen.
      if (!box!.isConnected || box!.dataset.sub !== String(sub!.id)) return;
      if (!got) {
        box!.innerHTML =
          '<p class="grader-writing-wait" role="status">The writing didn’t open. Check your connection, then open it again.</p>';
        return;
      }
      box!.dataset.drawn = String(sub!.id);
      // html-safe: WritingHtml.toHTML escapes every text and address, and draws only the rule's elements.
      box!.innerHTML = window.WritingHtml.toHTML(got.body) || '<p></p>';
      // old-app-only: start
      // The teacher's comments on it (teacher/writing-comments.js, where it is loaded) draw over it.
      if (window.WritingComments) window.WritingComments.mount(box!, cid, sub as Loose<GraderWorkSub>, got.body);
      // old-app-only: end
      originalButton(box!, cid, sub!, got);
    });
  }

  /** Download the Word File, above the sheet, when the Word file the writing came from is kept (Colin, Dec 1
      2026). It saves the file; the writing stays what is graded.*/
  function originalButton(
    box: HTMLElement,
    cid: string,
    sub: WorkSub,
    got: import('../types/strict/L0-04').WrittenWork,
  ) {
    var w = window;
    var page = box.closest && box.closest('.grader-work-page');
    if (!page || typeof w.studentWorkOriginal !== 'function' || !w.studentWorkOriginal(sub, got)) return;
    var old = page.parentNode!.querySelector('.grader-original');
    if (old) old.remove();
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'grader-bar-btn grader-original';
    b.textContent = 'Download the Word File';
    b.addEventListener('click', function () {
      b.disabled = true;
      w.studentWorkOriginalLink(cid, sub).then(function (link) {
        b.disabled = false;
        if (!link) {
          b.textContent = 'The Word File Didn’t Download. Try Again';
          return;
        }
        var a = document.createElement('a');
        a.href = link.url;
        a.download = link.name;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        if ((link as { local?: boolean }).local)
          window.setTimeout(function () {
            URL.revokeObjectURL(link.url);
          }, 60000);
        b.textContent = 'Download the Word File';
      });
    });
    page.parentNode!.insertBefore(b, page);
  }

  /** The words' size at a zoom (1 is 100%): a reading size, 16 px at 100%. Writing reflows to its sheet rather
      than shrinking with it, so it stays readable beside the comment column (W6, the council's reading).*/
  function fontPx(z: number) {
    return BASE_PX * z;
  }

  /** The class closed or the teacher signed out: nothing of the writing is kept. */
  function forget() {
    loaded = {};
    asked = {};
  }

  return {
    has: has,
    words: words,
    firstLines: firstLines,
    thumbHtml: thumbHtml,
    glanceHtml: glanceHtml,
    whose: whose,
    sheetHtml: sheetHtml,
    pages: pages,
    load: load,
    fill: fill,
    fontPx: fontPx,
    forget: forget,
  };
})();

window.WritingWork = WritingWork; // bridge until the classic files that read it import it
