// @ts-check
/* ── add-work-files.js — a teacher's files, made into pages of work ──────
   Add Work's Choose Files on the teacher's computer: each file shrunk the
   way a student's are (PhotoShrink.prepare), its pages kept in order, then
   recorded as the teacher's work (addStudentWorkPages and friends, in
   shared/data-student-work.js). The grader's Add Work, the row's + (Attach
   Work) on the Assignments page and Add Work for the Class
   (teacher/add-work-class.js) all use these. Moved from
   teacher/page-assignments.js on 2026-11-17, unchanged. The refusals say
   what the phone's Add Work says (teacher-mobile/add-work.js).

   AddWorkFiles.prepare(files, opts)  Promise of { pages, said, writing }:
                                `said` is the first refusal ('' when every
                                file is used). With opts.word (the grader's
                                Add Work and the row's +), a Word file becomes
                                writing (shared/word-writing.js, fetched with
                                the paste cleaner the first time one is
                                chosen; docs/status/word-files.md): its
                                pictures join the pages, and `writing` is the
                                document. Without it, "Save it as a PDF first."
   AddWorkFiles.hand(cid, sid, aid, got)   new work for one student from what
                                prepare gave: the writing first, then the
                                pages added to it (addStudentWorkWriting,
                                shared/data-teacher-writing.js); pages alone
                                as before.
   AddWorkFiles.refusal(res)    the words for a file PhotoShrink refused.
   AddWorkFiles.answer(res)     the words for a data-layer answer that
                                isn't "added". */
export type AddWorkPrepared = { pages: PsPage[]; said: string; writing?: unknown; original?: File | null };
export type WordResult =
  | { ok: false; reason: string }
  | { ok: true; doc: unknown; pictures: { type: string; bytes: Uint8Array<ArrayBuffer> }[] };

export const AddWorkFiles = (function () {
  'use strict';

  // What WordWriting.convert answers.

  function refusal(res: { reason?: unknown; kind?: unknown; locked?: unknown } | null | undefined) {
    var R = (window.PhotoShrink && PhotoShrink.REASONS) || {};
    if (res && res.reason === R.OFFICE) return 'Save it as a PDF first.';
    // A PDF becomes pages through shared/photo-readers.js (pdf.js, PR 1073).
    if (res && res.kind === 'pdf' && res.locked)
      return 'That PDF has a password. Save a copy without one, then add it.';
    if (res && res.kind === 'pdf' && res.reason === R.NO_DECODER)
      return "The PDF reader couldn't load. Check the connection and try again.";
    if (res && (res.reason === R.TOO_MANY_PAGES || res.reason === R.PDF_TOO_LARGE))
      return 'That PDF is too long to add here.';
    if (res && res.kind === 'heic' && res.reason === R.NO_DECODER)
      return 'Save that photo as a JPEG first, then add it.';
    return "That file couldn't be used. Try another photo.";
  }

  // A Word file that can't become writing: what to do instead (the student page's steps, for the teacher).
  var WORD: Record<string, string> = {
    pages: 'That is a Pages file. Export it from Pages as a Word file, then add it.',
    old_doc: 'That is an older Word file (.doc). Save it as a Word Document (.docx), then add it.',
    macros: 'That Word file has macros. Save it as a Word Document (.docx), then add it.',
    locked: 'That Word file has a password. Save a copy without one, then add it.',
    too_long: 'That Word file is over 60,000 characters. Save it as a PDF, then add it.',
    no_words: 'That Word file has no words in it. Save it as a PDF, then add it.',
    too_big: 'That Word file is over 20 MB. Save it as a PDF, then add it.',
    no_reader: "The Word file reader couldn't load. Check the connection and try again.",
  };
  function wordRefusal(res: { reason: string }) {
    return WORD[res && res.reason] || "That file couldn't be read as a Word file. Try another file.";
  }
  const ONE_WORD = 'Add one Word file at a time.';
  var WORDISH = /\.(docx|docm|dotx|dotm|doc|dot|pages)$/i;
  function isWord(file: File) {
    if (window.WordWriting) return window.WordWriting.isWordish(file);
    return (
      !!file && (WORDISH.test(String(file.name || '')) || /wordprocessingml|msword/i.test(String(file.type || '')))
    );
  }

  /* The converter and the paste cleaner it uses, fetched the first time a Word file is chosen: three modules, each by
     its own import() (a literal path, so a build that follows imports finds it), one after the other in this order.
     One that cannot be fetched is passed over; without the converter, fromWord says the reader couldn't load. */
  var fetching: Promise<void> | null = null;
  var CONVERTER: (() => Promise<unknown>)[] = [
    () => import('./writing-paste-lines.ts'),
    () => import('./writing-paste.ts'),
    () => import('./word-writing.ts'),
  ];
  function converter(): Promise<void> {
    if (window.WordWriting) return Promise.resolve();
    if (!fetching) {
      fetching = CONVERTER.reduce(function (p: Promise<void>, load) {
        return p.then(function () {
          return load().then(
            function () {},
            function () {},
          );
        });
      }, Promise.resolve()).then(function () {
        fetching = null;
      });
    }
    return fetching;
  }

  /* One Word file: { writing, pages } or { said }. Its pictures become pages, as a photo's would. */
  function fromWord(file: File): Promise<{ said?: string; writing?: unknown; pages?: PsPage[]; original?: File }> {
    return converter()
      .then(function () {
        return window.WordWriting ? window.WordWriting.convert(file) : { ok: false as const, reason: 'no_reader' };
      })
      .then(function (res: WordResult) {
        if (!res.ok) return { said: wordRefusal(res) };
        var pages: PsPage[] = [];
        return res.pictures
          .reduce(function (p: Promise<void>, pic: { type: string; bytes: Uint8Array<ArrayBuffer> }, i: number) {
            return p.then(function () {
              var ext = (/image\/(\w+)/.exec(pic.type) || [])[1] || 'bin';
              var f = new File([pic.bytes], 'picture-' + (i + 1) + '.' + ext, { type: pic.type });
              return PhotoShrink.prepare(f, { maxPages: 1 }).then(
                function (got) {
                  // A picture the browser can't draw, or too small to read, is left out.
                  if (got && got.ok) pages = pages.concat(got.pages);
                },
                function () {},
              );
            });
          }, Promise.resolve())
          .then(function () {
            return { writing: res.doc, pages: pages, original: file };
          });
      });
  }

  /* New work from what prepare gave: the writing, then its pages added to it. */
  function hand(cid: string, sid: string, aid: string, got: AddWorkPrepared) {
    if (!got.writing) return addStudentWorkPages(cid, sid, aid, got.pages, { mode: 'new' });
    return addStudentWorkWriting(cid, sid, aid, got.writing as Parameters<typeof addStudentWorkWriting>[3], {
      mode: 'new',
    }).then(function (res: { result: string; submission?: { id?: unknown } | null }) {
      if (res.result !== 'sent') return res;
      // The Word file itself, kept for the teacher (Colin, Dec 1 2026): quietly, beside the rest.
      if (got.original && res.submission && res.submission.id)
        keepStudentWorkOriginal(cid, String(res.submission.id), got.original);
      if (!got.pages.length) return res;
      return addStudentWorkPages(cid, sid, aid, got.pages, { mode: 'add' });
    });
  }

  function answer(res: { result?: string }) {
    if (res.result === 'has_writing') return 'This work has writing already. Delete it first to add a Word file.';
    if (res.result === 'offline') return 'Connect to the internet to add a Word file.';
    if (res.result === 'invalid')
      return "That Word file couldn't be turned into writing. Save it as a PDF, then add it.";
    if (res.result === 'too_many_pages') return 'A piece of work can have 30 pages at most.';
    if (res.result === 'storage_full') return 'This computer is full. Free some space, then try again.';
    if (res.result === 'already_sent') return 'Work came in for this student meanwhile. It is shown now.';
    if (res.result === 'not_available') return 'Adding work is not ready for signed-in classes yet.';
    if (res.result === 'class_full') return 'This class has no room for more photos.';
    if (res.result === 'nothing_sent') return 'That work was taken away meanwhile. Add it again as new work.';
    if (res.result === 'uploading') return "That work is still uploading. Try again when it's in.";
    if (res.result === 'on_paper') return 'This was handed in on paper. Use Replace Them to add photos.';
    if (res.result === 'not_found') return 'This student is no longer in this class.';
    return "The photos couldn't be kept. Try again.";
  }

  /* Each file shrunk in turn, its pages kept in order; with opts.word, one Word file becomes writing. */
  function prepare(files: File[], opts?: { word?: boolean }): Promise<AddWorkPrepared> {
    var pages: PsPage[] = [];
    var said = '';
    var writing: unknown = null;
    var original: File | null | undefined = null;
    var word = !!(opts && opts.word);
    if (
      word &&
      files.filter(function (f) {
        return isWord(f);
      }).length > 1
    ) {
      return Promise.resolve({ pages: [], said: ONE_WORD, writing: null });
    }
    return files
      .reduce(function (p, file) {
        return p.then(function () {
          if (said) return;
          if (word && isWord(file)) {
            return fromWord(file).then(function (got) {
              if (got.said) said = got.said;
              else {
                writing = got.writing;
                original = got.original;
                pages = pages.concat(got.pages as PsPage[]);
              }
            });
          }
          return PhotoShrink.prepare(file, { openPdf: window.PhotoReaders && PhotoReaders.openPdf }).then(
            function (res) {
              if (!res || !res.ok) said = refusal(res);
              else pages = pages.concat(res.pages);
              if (!said && pages.length > STUDENT_WORK_MAX_PAGES) said = 'A piece of work can have 30 pages at most.';
            },
          );
        });
      }, Promise.resolve())
      .then(function () {
        if (!said && pages.length > STUDENT_WORK_MAX_PAGES) said = 'A piece of work can have 30 pages at most.';
        return { pages: pages, said: said, writing: writing, original: original };
      });
  }

  return {
    prepare: prepare,
    hand: hand,
    refusal: refusal,
    answer: answer,
    // For an app, which reads the files itself (data-api/madeFiles.ts).
    wordRefusal: wordRefusal,
    ONE_WORD: ONE_WORD,
  };
})();

window.AddWorkFiles = AddWorkFiles; // bridge until the classic files that read it import it
