// @ts-check
/* writing-paste.js — HTML into a student's writing (Write Your Work, W2).
 *
 * fromDOM(node) reads any markup into a document: what the editor shows
 * (writing-html.js), a paste from Google Docs or Word, a web page. Only
 * what Colin's decision 2 allows comes through: bold, italic, underline,
 * two heading sizes, bulleted and numbered lists, tables, and a link's
 * address (kept as text). Fonts, colours, sizes, pictures, scripts and
 * everything else are dropped, so the allow-list holds on the way in; the
 * result goes through WritingRule.normalize before it is kept.
 *
 * How the sources mark things up:
 *   Google Docs  wraps the whole paste in <b style="font-weight:normal">;
 *                bold, italic and underline are spans with font-weight:700,
 *                font-style:italic, text-decoration:underline; a list
 *                item's level is aria-level.
 *   Word         lists are paragraphs with mso-list:lN levelN in their
 *                style and the bullet or number in a mso-list:Ignore span;
 *                MsoTitle and MsoSubtitle paragraphs are headings.
 * fromText(text) is a plain paste: one paragraph a line.
 */
export const WritingPaste = (function () {
  'use strict';

  const Rule = window.WritingRule;
  const Lines = window.WritingPasteLines;
  const SKIP =
    /^(script|style|head|title|meta|link|img|svg|video|audio|iframe|object|embed|template|noscript|button|input|select|textarea|canvas|math)$/;
  const BLOCK =
    /^(p|div|h[1-6]|blockquote|pre|section|article|header|footer|figure|figcaption|address|center|dd|dt|main|aside|nav)$/;

  const tagOf = Lines.tagOf;

  function styleOf(el: Element) {
    return String((el.getAttribute && el.getAttribute('style')) || '').toLowerCase();
  }

  /**
   * The marks inside el: its tag, then its style (Docs' outer bold is font-weight:normal).
   **/
  function marksOf(el: Element, marks: import('../types/strict/L0-04').PasteMarks) {
    const m = { b: marks.b, i: marks.i, u: marks.u, a: marks.a, h: marks.h, sup: marks.sup, sub: marks.sub };
    const tag = tagOf(el);
    const st = styleOf(el);
    if (tag === 'b' || tag === 'strong') m.b = true;
    if (tag === 'i' || tag === 'em') m.i = true;
    if (tag === 'u' || tag === 'ins') m.u = true;
    const w = /font-weight\s*:\s*([a-z0-9]+)/.exec(st);
    if (w) m.b = w[1] === 'bold' || w[1] === 'bolder' || Number(w[1]) >= 600;
    const fs = /font-style\s*:\s*([a-z]+)/.exec(st);
    if (fs) m.i = fs[1] === 'italic' || fs[1] === 'oblique';
    if (/text-decoration(-line)?\s*:[^;]*underline/.test(st)) m.u = true;
    const href = tag === 'a' ? el.getAttribute('href') : el.getAttribute && el.getAttribute('data-wm-link');
    if (href) m.a = String(href).trim();
    // Highlight, superscript and subscript, with the flag writingMarks on (writing-marks-rule.js).
    return window.WritingMarkRule ? window.WritingMarkRule.fromElement(el, tag, st, m) : m;
  }

  /** What kind of line a block element starts.*/
  function blockKind(el: Element) {
    const tag = tagOf(el);
    const cls = String((el.getAttribute && el.getAttribute('class')) || '');
    if (tag === 'h1' || /\bMsoTitle\b/.test(cls)) return 'h1';
    if (/^h[2-6]$/.test(tag) || /\bMsoSubtitle\b/.test(cls)) return 'h2';
    return 'p';
  }

  /** A Word list paragraph: {t, lvl}, or null.*/
  function wordListItem(el: Element) {
    const st = styleOf(el);
    const m = /mso-list\s*:\s*l\d+\s+level(\d+)/.exec(st);
    if (!m) return null;
    let marker = '';
    (function find(n) {
      Lines.kids(n).forEach(function (c) {
        if (!marker && c.nodeType === 1) {
          if (/mso-list\s*:\s*ignore/.test(styleOf(c))) marker = String(c.textContent || '').trim();
          else find(c);
        }
      });
    })(el);
    const t = /^(\d+|[a-z]|[ivxlc]+)[.)]/i.test(marker) ? 'ol' : 'ul';
    return { t: t, lvl: Math.max(0, Number(m[1]) - 1) };
  }

  /**
   *@param b the line builder (WritingPasteLines)
   */
  function walk(
    node: Element,
    marks: import('../types/strict/L0-04').PasteMarks,
    b: import('../types/strict/L0-04').PasteBuilder,
  ) {
    Lines.kids(node).forEach(function (n) {
      if (n.nodeType === 3) b.text(n.nodeValue || '', marks);
      else if (n.nodeType === 1) element(n, marks, b);
    });
  }

  function element(
    el: Element,
    marks: import('../types/strict/L0-04').PasteMarks,
    b: import('../types/strict/L0-04').PasteBuilder,
  ) {
    const tag = tagOf(el);
    const st = styleOf(el);
    if (SKIP.test(tag) || /display\s*:\s*none|mso-list\s*:\s*ignore/.test(st)) return;
    if (tag === 'br') return b.br();
    if (tag === 'table')
      return b.table(el, function (cell: Element, cb: import('../types/strict/L0-04').PasteBuilder) {
        walk(cell, marks, cb);
      });
    if (tag === 'ul' || tag === 'ol')
      return b.list(tag, function () {
        walk(el, marks, b);
      });
    if (tag === 'li') {
      const aria = Number(el.getAttribute('aria-level'));
      return b.listItem(aria >= 1 ? aria - 1 : null, function () {
        walk(el, marks, b);
      });
    }
    const word = BLOCK.test(tag) ? wordListItem(el) : null;
    if (word)
      return b.wordItem(word, function () {
        walk(el, marksOf(el, marks), b);
      });
    if (BLOCK.test(tag))
      return b.block(blockKind(el), tag === 'pre', function () {
        walk(el, marksOf(el, marks), b);
      });
    walk(el, marksOf(el, marks), b);
  }

  /**
   * Any markup as a document the rule accepts; paste: empty lines at its ends dropped.
   *
   */
  function fromDOM(root: Element | Document, opts?: { paste?: boolean }) {
    const b = Lines.builder();
    walk(root as Element, {}, b);
    return Rule.normalize(b.done(!!(opts && opts.paste)));
  }

  /**
   * An HTML string, parsed with parser (DOMParser in the browser).
   *
   */
  function fromHTML(html: string, parser?: DOMParser) {
    let src = String(html);
    // A fragment gets a body around it, as a browser's parser gives it; a whole page (Word's) keeps its own.
    if (!/<body[\s>]/i.test(src)) src = '<!doctype html><html><head></head><body>' + src + '</body></html>';
    const doc = (parser || new DOMParser()).parseFromString(src, 'text/html');
    return fromDOM(doc.body || doc, { paste: true });
  }

  /** A plain-text paste: one paragraph a line.*/
  function fromText(text: string) {
    const blocks = String(text)
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map(function (s) {
        return { t: 'p', c: [{ x: s.replace(/\t/g, ' ') }] };
      });
    return Rule.normalize({ v: 1, blocks: blocks });
  }

  return { fromDOM: fromDOM, fromHTML: fromHTML, fromText: fromText };
})();

window.WritingPaste = WritingPaste; // bridge until the classic files that read it import it
