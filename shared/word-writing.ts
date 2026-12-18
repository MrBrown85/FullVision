// @ts-check
/* word-writing.js — a Word file turned into a student's writing (docs/plans/word-files-plan.md).
 *
 * convert(file) reads a .docx on the student's own device and answers the
 * same JSON writing Write It Here makes ({v: 1, blocks}), or why it can't.
 * The conversion sends nothing anywhere. (The file itself may then be kept for the teacher, Dec 1 2026:
 * s/send-word.js handedIn and shared/data-teacher-writing.js, through the edge function.)
 *
 *   1. The bytes say what the file is, not its name: a zip with
 *      word/document.xml is a Word document; word/vbaProject.bin or a
 *      macro-enabled content type is refused; Index/ parts are a Pages file;
 *      the OLE signature is an older .doc, or a .docx with a password (Word
 *      encrypts into OLE). fflate (vendor/fflate) reads the zip's parts.
 *   2. mammoth.js (vendor/mammoth) turns the document into HTML; Title and
 *      Subtitle are headings, underline is kept, comments are left out, and
 *      tracked changes come as if accepted. Pictures come as bytes.
 *   3. The paste cleaner (writing-paste.js) keeps only what the writing rule
 *      allows; footnotes' back-links (↑) go first.
 *   4. The limits the database holds writing to: 60,000 characters, 5,000
 *      blocks, 600,000 bytes; the result passes WritingRule.validate.
 *
 * Both libraries are fetched the first time a Word file is chosen (load),
 * never with the page. Tests hand them in as opts.mammoth, opts.fflate and
 * opts.parser.
 *
 * → Promise of
 *   {ok: true, doc, chars, words, pictures: [{bytes, type}], tracked, comments}
 *   {ok: false, reason: 'pages' | 'old_doc' | 'macros' | 'locked' | 'too_long' | 'no_words' | 'too_big'
 *                       | 'not_word' | 'unreadable' | 'no_reader', chars?, pictures?}
 */
/** The unzip library's two calls this file makes (vendor/fflate). */
interface WordFflate {
  unzipSync(
    bytes: Uint8Array,
    opts?: { filter?: (f: { name: string; originalSize: number }) => boolean },
  ): Record<string, Uint8Array>;
  zipSync(files: Record<string, Uint8Array>): Uint8Array;
}

/** The Word reader's calls this file makes (vendor/mammoth). */
interface WordMammoth {
  images: {
    imgElement(
      read: (img: { read(): Promise<ArrayBuffer>; contentType?: string }) => Promise<{ src: string }>,
    ): unknown;
  };
  convertToHtml(
    input: { arrayBuffer: ArrayBuffer },
    opts: { styleMap: string[]; convertImage: unknown },
  ): Promise<{ value: string }>;
}

/** Both readers. */
interface WordReaders {
  mammoth: WordMammoth;
  fflate: WordFflate;
}

/** What a caller may hand convert: its own readers and HTML parser (tests do). */
interface WordOpts {
  mammoth?: WordMammoth;
  fflate?: WordFflate;
  parser?: DOMParser;
}

/** A zip's names and the two parts read. */
interface WordParts {
  refused?: undefined;
  names: string[];
  types: string;
  body: string;
}

/** A file that is not writing, and why. */
export interface WordFail {
  ok: false;
  reason: string;
  pictures?: number;
  chars?: number;
}

/** The writing read from a file, before its pictures and what did not come across are added. */
interface WordOkBase {
  ok: true;
  doc: ReturnType<typeof window.WritingPaste.fromDOM>;
  chars: number;
  words: number;
}

/** What convert answers for a Word file: the writing, its pictures and what did not come across. */
export interface WordOk extends WordOkBase {
  pictures: { bytes: Uint8Array<ArrayBuffer>; type: string }[];
  tracked: boolean;
  comments: boolean;
  highlight: boolean;
  notes: number;
  equations: number;
}

export const WordWriting = (function () {
  'use strict';

  var MAX_BYTES = 20 * 1024 * 1024; // the PDF limit: a Word file this big is pictures, mostly
  var MAX_XML = 50 * 1024 * 1024; // word/document.xml unzipped; a zip bomb is refused before it is read
  var MAMMOTH = '/vendor/mammoth/mammoth.browser.min.js';
  var FFLATE = '/vendor/fflate/fflate.min.js';
  var STYLES = [
    'u => u',
    "p[style-name='Title'] => h1:fresh",
    "p[style-name='Subtitle'] => h2:fresh",
    'comment-reference => !',
  ];
  var WORDISH = /\.(docx|docm|dotx|dotm|doc|dot|pages)$/i;
  var WORD_TYPES = /wordprocessingml|msword|ms-word|apple\.pages|x-iwork-pages/i;
  var EQUATIONS = '/shared/word-equations.ts';
  // With the build flag writingMarks on (shared/writing-marks-rule.js): Word's highlights, each colour to the
  // nearest of four, as <mark class="wm-hl-…">, which the paste cleaner keeps; mammoth already gives <sup>/<sub>.
  var HIGHLIGHTS = [
    ['y', 'yellow darkYellow lightGray darkGray black'],
    ['g', 'green darkGreen'],
    ['b', 'cyan darkCyan blue darkBlue'],
    ['p', 'magenta darkMagenta red darkRed'],
  ];

  function marksOn() {
    return !!(window.WritingMarkRule && window.WritingMarkRule.on());
  }

  /** The style map: highlights only with the flag on. */
  function styles() {
    if (!marksOn()) return STYLES;
    var more: string[] = [];
    HIGHLIGHTS.forEach(function (h) {
      h[1].split(' ').forEach(function (c) {
        more.push("highlight[color='" + c + "'] => mark.wm-hl-" + h[0]);
      });
    });
    return STYLES.concat(more);
  }

  /** A file a student may mean as writing: by its name or type, before its bytes are read.*/
  function isWordish(file: File) {
    return !!file && (WORDISH.test(String(file.name || '')) || WORD_TYPES.test(String(file.type || '')));
  }

  function extOf(name: string) {
    var m = /\.([a-z0-9]{1,5})$/i.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }

  function startsWith(b: Uint8Array, sig: number[]) {
    if (b.length < sig.length) return false;
    for (var i = 0; i < sig.length; i++) if (b[i] !== sig[i]) return false;
    return true;
  }
  var ZIP = [0x50, 0x4b, 0x03, 0x04];
  var OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

  /* ── Loading the libraries ───────────────────────────────────── */

  var fetching: Record<string, Promise<void> | undefined> = {};
  /* A file fetched once, by `load`; a failed fetch is forgotten, so the next Word file tries again. */
  function once(src: string, load: () => Promise<unknown>): Promise<void> {
    if (fetching[src]) return fetching[src];
    fetching[src] = load().then(
      function () {},
      function () {
        delete fetching[src];
        throw new Error('no_reader');
      },
    );
    return fetching[src];
  }
  /** A reader, a vendor file: a classic script tag.*/
  function script(src: string) {
    return once(src, function () {
      return new Promise(function (done, fail) {
        var el = document.createElement('script');
        el.src = src;
        el.onload = done;
        el.onerror = fail;
        document.head.appendChild(el);
      });
    });
  }
  /** The equations' reader (a module): its own import(), a literal path a build that follows imports finds. */
  function equationsReader() {
    return once(EQUATIONS, function () {
      return import('./word-equations.ts');
    });
  }

  /** Both readers, fetched if they are not in.*/
  function readers(opts: WordOpts) {
    var w = window as any;
    if (opts.mammoth && opts.fflate) return Promise.resolve({ mammoth: opts.mammoth, fflate: opts.fflate });
    var eq = marksOn() && !w.WordEquations ? equationsReader() : null; // equations as text (writingMarks)
    return Promise.all([w.mammoth ? null : script(MAMMOTH), w.fflate ? null : script(FFLATE), eq]).then(function () {
      if (!w.mammoth || !w.fflate) throw new Error('no_reader');
      return { mammoth: w.mammoth, fflate: w.fflate };
    });
  }

  /* ── What the file is ────────────────────────────────────────── */

  /**
   * The zip's part names and the two parts read: {names, types, body} or a refusal.
   **/
  function parts(fflate: WordFflate, bytes: Uint8Array): WordParts | { refused: string } {
    var names: string[] = [];
    var tooBig = false;
    var got: Record<string, Uint8Array>;
    try {
      got = fflate.unzipSync(bytes, {
        filter: function (f) {
          names.push(f.name);
          var want = f.name === '[Content_Types].xml' || f.name === 'word/document.xml';
          if (want && f.originalSize > MAX_XML) tooBig = true;
          return want && !tooBig;
        },
      });
    } catch (e) {
      return { refused: 'unreadable' };
    }
    if (tooBig) return { refused: 'too_long' };
    var text = function (n: string) {
      return got[n] ? new TextDecoder('utf-8').decode(got[n]) : '';
    };
    return { names: names, types: text('[Content_Types].xml'), body: text('word/document.xml') };
  }

  /**
   * What a zip holds: null for a Word document, or why not.
   **/
  function zipKind(p: WordParts, ext: string) {
    var has = function (n: string) {
      return p.names.indexOf(n) >= 0;
    };
    var pages = p.names.some(function (n: string) {
      return /^Index\//.test(n) || n === 'index.xml' || n === 'index.xml.gz';
    });
    if (pages || (ext === 'pages' && !has('word/document.xml'))) return 'pages';
    if (!has('word/document.xml')) return 'not_word';
    if (has('word/vbaProject.bin') || /macroEnabled/i.test(p.types)) return 'macros';
    return null;
  }

  /* ── Turning it into writing ─────────────────────────────────── */

  /** Footnotes' and endnotes' ↑ links back to the text, which mean nothing in writing.*/
  function dropBackLinks(root: ParentNode) {
    var links = root.querySelectorAll('a[href^="#footnote-ref"], a[href^="#endnote-ref"]');
    Array.prototype.forEach.call(links, function (a: Element) {
      a.parentNode!.removeChild(a);
    });
  }

  function wordCount(plain: string) {
    var m = plain.match(/\S+/g);
    return m ? m.length : 0;
  }

  /**
   * mammoth's HTML as writing, held to the database's limits.
   **/
  function writingOf(html: string, opts: WordOpts, pictures: number): WordOkBase | WordFail {
    var M = window.WritingModel;
    var parser = opts.parser || new DOMParser();
    var page = parser.parseFromString(
      '<!doctype html><html><head></head><body>' + html + '</body></html>',
      'text/html',
    );
    dropBackLinks(page.body || page);
    var doc = window.WritingPaste.fromDOM(page.body || page, { paste: true });
    var chars = M.charCount(doc as Parameters<typeof M.charCount>[0]);
    var L = M.LIMITS;
    if (!chars) return { ok: false, reason: 'no_words', pictures: pictures };
    var bytes = new TextEncoder().encode(JSON.stringify(doc)).length;
    if (chars > L.chars || doc.blocks.length > L.blocks || bytes > L.bytes) {
      return { ok: false, reason: 'too_long', chars: chars };
    }
    if (window.WritingRule.validate(doc)) return { ok: false, reason: 'unreadable' };
    return {
      ok: true,
      doc: doc,
      chars: chars,
      words: wordCount(M.plainText(doc as Parameters<typeof M.plainText>[0])),
    };
  }

  /** With writingMarks on, the file with its equations written as text where they can be: {bytes, left}, left
      null when nothing was tried.*/
  function equations(fflate: WordFflate, bytes: Uint8Array, body: string) {
    var W = window.WordEquations;
    if (!marksOn() || !W || !/<m:oMath\b/.test(body)) return { bytes: bytes, left: null };
    var got = W.convert(body);
    if (!got.done) return { bytes: bytes, left: got.left };
    var all = fflate.unzipSync(bytes);
    all['word/document.xml'] = new TextEncoder().encode(got.xml);
    return { bytes: fflate.zipSync(all), left: got.left };
  }

  /** A Word document's bytes through mammoth, its pictures kept as bytes. @param r the readers
     @param p its parts*/
  function fromWord(r: WordReaders, bytes: Uint8Array, p: WordParts, opts: WordOpts) {
    var pictures: { bytes: Uint8Array<ArrayBuffer>; type: string }[] = [];
    var image = r.mammoth.images.imgElement(function (img) {
      return img.read().then(function (b) {
        pictures.push({ bytes: new Uint8Array(b), type: String(img.contentType || '') });
        return { src: '' };
      });
    });
    var eq = equations(r.fflate, bytes, p.body);
    bytes = eq.bytes;
    var ab = (bytes.buffer as ArrayBuffer).slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    return r.mammoth
      .convertToHtml({ arrayBuffer: ab }, { styleMap: styles(), convertImage: image })
      .then(function (res) {
        var got = writingOf(String(res.value || ''), opts, pictures.length) as WordOk | WordFail;
        if (!got.ok) return got;
        got.pictures = pictures;
        got.tracked = /<w:(ins|del|moveFrom|moveTo)\b/.test(p.body);
        got.comments = p.names.indexOf('word/comments.xml') >= 0;
        // What the writing has no place for, named on Check Your Writing: highlighting, and notes moved to the end.
        got.highlight = !marksOn() && /<w:highlight\b/.test(p.body);
        got.notes = (p.body.match(/<w:(footnote|endnote)Reference\b/g) || []).length;
        // Word's equations (OMML): mammoth leaves them out whole, so each is named as not having come across.
        // With writingMarks on, those that read well on one line came across as text (shared/word-equations.js).
        got.equations = eq.left === null ? (p.body.match(/<m:oMath\b/g) || []).length : eq.left;
        return got;
      });
  }

  function convert(file: File, opts?: WordOpts): Promise<WordOk | WordFail> {
    opts = opts || {};
    if (!file || !file.size) return Promise.resolve({ ok: false as const, reason: 'unreadable' });
    if (file.size > MAX_BYTES) return Promise.resolve({ ok: false as const, reason: 'too_big' });
    var ext = extOf(file.name);
    return Promise.resolve(file.arrayBuffer())
      .then(function (buf) {
        var bytes = new Uint8Array(buf);
        if (startsWith(bytes, OLE))
          return { ok: false as const, reason: /^do[ct][xm]$/.test(ext) ? 'locked' : 'old_doc' };
        if (!startsWith(bytes, ZIP)) {
          return { ok: false as const, reason: ext === 'doc' || ext === 'dot' ? 'old_doc' : 'not_word' };
        }
        return readers(opts).then(function (r) {
          var p = parts(r.fflate, bytes);
          if (p.refused) return { ok: false as const, reason: p.refused };
          var kind = zipKind(p as WordParts, ext);
          return kind ? { ok: false as const, reason: kind } : fromWord(r, bytes, p as WordParts, opts);
        });
      })
      .then(null, function (e) {
        return { ok: false as const, reason: e && e.message === 'no_reader' ? 'no_reader' : 'unreadable' };
      });
  }

  return { convert: convert, isWordish: isWordish, MAX_BYTES: MAX_BYTES };
})();

window.WordWriting = WordWriting; // bridge until the classic files that read it import it
