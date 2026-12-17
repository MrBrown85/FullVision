// @ts-check
/* word-equations.js — a Word equation as one line of text with superscripts and subscripts (W1 of
 * docs/plans/audio-submissions-plan.md; Colin's ruling on math, Dec 1 2026).
 *
 * Word keeps an equation as Office Math (OMML: <m:oMath> in word/document.xml), which mammoth.js leaves out
 * whole. convert(xml) turns each equation that reads well on one line into ordinary Word runs in its place,
 * before mammoth reads the file: x² + 3x − 4 = 0, H₂O, √(b² − 4ac), ∑ᵢxᵢ, sin θ, (a + b)/2. One that does not
 * (a big fraction, a matrix, stacked lines, a superscript inside a superscript, anything not known here) is
 * left as it was, so mammoth still leaves it out, and is counted: Check Your Writing names it with Send a PDF.
 *
 * shared/word-writing.js fetches this file with mammoth, only with the build flag writingMarks on. Plain
 * string work, no DOM: the same in every browser and in the tests.
 *
 *   convert(xml) → { xml, done, left }   done: equations written as text; left: equations that weren't
 */
export const WordEquations = (function () {
  'use strict';

  var NO = { no: true }; // thrown when an equation can't be one line
  var FRACTION_MAX = 8; // characters on each side of a fraction written a/b

  /* ── Reading an equation's XML ───────────────────────────────── */

  /** @param {string} s */
  function decode(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, function (_m, /** @type {string} */ e) {
      var k = e.toLowerCase();
      if (k[0] === '#') return String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
      return /** @type {Record<string, string>} */ ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[k];
    });
  }

  /** An XML fragment as a tree: { n, at, k } elements and { t } texts. @param {string} xml */
  function parse(xml) {
    /** @type {any} */ var root = { n: '#root', at: '', k: [] };
    var stack = [root];
    var re = /<(\/?)([\w:.-]+)([^>]*?)(\/?)>|([^<]+)/g;
    var m;
    while ((m = re.exec(xml))) {
      var top = stack[stack.length - 1];
      if (m[5] !== undefined) top.k.push({ t: decode(m[5]) });
      else if (m[1]) {
        if (stack.length > 1) stack.pop();
      } else {
        /** @type {any} */ var el = { n: m[2], at: m[3] || '', k: [] };
        top.k.push(el);
        if (!m[4]) stack.push(el);
      }
    }
    return root;
  }

  /** @param {any} el @param {string} name */
  function kid(el, name) {
    for (var i = 0; i < el.k.length; i++) if (el.k[i].n === name) return el.k[i];
    return null;
  }

  /** A property's m:val (a character, or a word): from el's <m:…Pr><m:name m:val="…"/>. @param {any} el @param {string} pr @param {string} name */
  function prop(el, pr, name) {
    var p = kid(el, pr);
    var v = p && kid(p, name);
    if (!v) return null;
    var m = /\bm:val\s*=\s*"([^"]*)"/.exec(v.at);
    return m ? decode(m[1]) : '';
  }

  /* ── Writing it as runs ──────────────────────────────────────── */

  /** @param {any[]} runs */
  function text(runs) {
    return runs
      .map(function (r) {
        return r.x;
      })
      .join('');
  }

  /** @param {any[]} runs @param {string} mode '' | 'sup' | 'sub' */
  function as(runs, mode) {
    return runs.map(function (r) {
      /** @type {Record<string, string | boolean>} */
      var o = { x: r.x };
      if (mode) o[mode] = true;
      return o;
    });
  }

  /** The children of el, in order, as runs. @param {any} el @param {string} mode */
  function kids(el, mode) {
    /** @type {Record<string, string | boolean>[]} */
    var out = [];
    (el ? el.k : []).forEach(function (/** @type {any} */ c) {
      out = out.concat(lin(c, mode));
    });
    return out;
  }

  /** Raised or lowered text: flat (nothing raised inside it). @param {any} el @param {string} mode @param {string} want */
  function script(el, mode, want) {
    if (mode) throw NO; // a superscript inside a superscript
    return as(kids(el, want), want);
  }

  /** Words that need brackets when written beside something: more than one character with an operator or space.
      @param {any[]} runs @param {string} mode */
  function grouped(runs, mode) {
    var t = text(runs);
    return Array.from(t).length > 1 && /[\s+\-−±×·÷=<>≤≥]/.test(t) ? bracket(runs, mode) : runs;
  }

  /** @param {any} el @param {string} mode */
  function fraction(el, mode) {
    var type = prop(el, 'm:fPr', 'm:type');
    if (type === 'noBar') throw NO;
    var num = kids(kid(el, 'm:num'), mode);
    var den = kids(kid(el, 'm:den'), mode);
    [num, den].forEach(function (side) {
      var n = Array.from(text(side)).length;
      if (!n || n > FRACTION_MAX || side.some(isRaised)) throw NO;
    });
    return grouped(num, mode).concat(as([{ x: '/' }], mode), grouped(den, mode));
  }

  /** @param {any} r */
  function isRaised(r) {
    return !!(r.sup || r.sub);
  }

  /** @param {any} el @param {string} mode */
  function radical(el, mode) {
    var deg = text(kids(kid(el, 'm:deg'), mode)).trim();
    var sign = !deg || prop(el, 'm:radPr', 'm:degHide') === '1' ? '√' : deg === '3' ? '∛' : deg === '4' ? '∜' : '';
    if (!sign) throw NO;
    var inside = kids(kid(el, 'm:e'), mode);
    return as([{ x: sign }], mode).concat(Array.from(text(inside)).length > 1 ? bracket(inside, mode) : inside);
  }

  /** @param {any[]} runs @param {string} mode */
  function bracket(runs, mode) {
    return as([{ x: '(' }], mode).concat(runs, as([{ x: ')' }], mode));
  }

  /** @param {any} el @param {string} mode */
  function delimited(el, mode) {
    var beg = prop(el, 'm:dPr', 'm:begChr');
    var end = prop(el, 'm:dPr', 'm:endChr');
    var sep = prop(el, 'm:dPr', 'm:sepChr');
    var parts = el.k.filter(function (/** @type {any} */ c) {
      return c.n === 'm:e';
    });
    var out = as([{ x: beg === null ? '(' : beg }], mode);
    parts.forEach(function (/** @type {any} */ p, /** @type {number} */ i) {
      if (i) out.push(as([{ x: sep === null ? '|' : sep }], mode)[0]);
      out = out.concat(kids(p, mode));
    });
    return out.concat(as([{ x: end === null ? ')' : end }], mode));
  }

  /** ∑, ∫ and their kind: the sign, its limits lowered and raised, then what it applies to. @param {any} el @param {string} mode */
  function nary(el, mode) {
    var sign = prop(el, 'm:naryPr', 'm:chr');
    var out = as([{ x: sign || '∫' }], mode);
    if (prop(el, 'm:naryPr', 'm:subHide') !== '1') out = out.concat(script(kid(el, 'm:sub'), mode, 'sub'));
    if (prop(el, 'm:naryPr', 'm:supHide') !== '1') out = out.concat(script(kid(el, 'm:sup'), mode, 'sup'));
    return out.concat(kids(kid(el, 'm:e'), mode));
  }

  /** An accent or a bar over one letter: the letter and the combining mark. @param {any} el @param {string} mode @param {string} mark */
  function accent(el, mode, mark) {
    var base = kids(kid(el, 'm:e'), mode);
    if (Array.from(text(base)).length !== 1) throw NO;
    return as([{ x: text(base) + mark }], mode);
  }

  /** One element as runs, or NO. @param {any} el @param {string} mode */
  function lin(el, mode) {
    if (el.t !== undefined) return [];
    var n = el.n;
    if (n === 'm:t' || n === 'w:t') {
      var words = el.k
        .map(function (/** @type {any} */ c) {
          return c.t || '';
        })
        .join('');
      return as([{ x: words }], mode);
    }
    if (/Pr$/.test(n) || n === 'w:bookmarkStart' || n === 'w:bookmarkEnd' || n === 'w:proofErr') return [];
    if (/^(m:r|w:r|m:e|m:oMath|m:box|m:borderBox|m:phant|m:lim|m:fName|#root)$/.test(n)) return kids(el, mode);
    if (n === 'm:sSup') return kids(kid(el, 'm:e'), mode).concat(script(kid(el, 'm:sup'), mode, 'sup'));
    if (n === 'm:sSub') return kids(kid(el, 'm:e'), mode).concat(script(kid(el, 'm:sub'), mode, 'sub'));
    if (n === 'm:sSubSup')
      return kids(kid(el, 'm:e'), mode).concat(
        script(kid(el, 'm:sub'), mode, 'sub'),
        script(kid(el, 'm:sup'), mode, 'sup'),
      );
    if (n === 'm:limLow') return kids(kid(el, 'm:e'), mode).concat(script(kid(el, 'm:lim'), mode, 'sub'));
    if (n === 'm:limUpp') return kids(kid(el, 'm:e'), mode).concat(script(kid(el, 'm:lim'), mode, 'sup'));
    if (n === 'm:f') return fraction(el, mode);
    if (n === 'm:rad') return radical(el, mode);
    if (n === 'm:d') return delimited(el, mode);
    if (n === 'm:nary') return nary(el, mode);
    if (n === 'm:func') {
      var name = kids(kid(el, 'm:fName'), mode);
      var arg = kids(kid(el, 'm:e'), mode);
      return name.concat(/^[(\[{|]/.test(text(arg)) ? [] : as([{ x: ' ' }], mode), arg);
    }
    if (n === 'm:acc') return accent(el, mode, prop(el, 'm:accPr', 'm:chr') || '̂');
    if (n === 'm:bar' && prop(el, 'm:barPr', 'm:pos') !== 'bot') return accent(el, mode, '̅');
    throw NO; // a matrix, stacked lines, a grouping character, a pre-script, or anything unknown
  }

  /** Runs as Word runs (raised or lowered by w:vertAlign). @param {any[]} runs */
  function wordRuns(runs) {
    return runs
      .filter(function (r) {
        return r.x;
      })
      .map(function (r) {
        var x = r.x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        var va = r.sup ? 'superscript' : r.sub ? 'subscript' : '';
        return (
          '<w:r>' +
          (va ? '<w:rPr><w:vertAlign w:val="' + va + '"/></w:rPr>' : '') +
          '<w:t xml:space="preserve">' +
          x +
          '</w:t></w:r>'
        );
      })
      .join('');
  }

  var OPERATOR = /[=+\-−±×÷<>≤≥≈≠→⇌]/;

  /** Spaces around the operators between terms, as the equation is laid out (x² + 3x − 4 = 0); none after a
      sign that starts a term (−4, (−b), x = −1), none inside raised or lowered text. @param {any[]} runs */
  function spaced(runs) {
    var prev = ''; // the last character written, spaces aside
    var space = true; // whether a space was just written (or nothing yet)
    return runs.map(function (r) {
      if (isRaised(r)) {
        prev = 'x';
        space = false;
        return r;
      }
      var out = '';
      Array.from(r.x).forEach(function (ch) {
        if (/\s/.test(ch) || (OPERATOR.test(ch) && prev && !/[([{|]/.test(prev) && !OPERATOR.test(prev))) {
          if (!space) out += ' ';
          space = true;
          if (/\s/.test(ch)) return;
          out += ch + ' ';
        } else {
          out += ch;
          space = false;
        }
        prev = ch;
      });
      return Object.assign({}, r, { x: out });
    });
  }

  /** One equation's XML as Word runs, or null when it can't be one line. @param {string} xml */
  function one(xml) {
    try {
      var runs = spaced(lin(parse(xml), ''));
      return text(runs).trim() ? wordRuns(runs) : null;
    } catch (e) {
      if (e === NO) return null;
      throw e;
    }
  }

  /** The document's equations written as text where they can be. @param {string} xml (word/document.xml) */
  function convert(xml) {
    var done = 0;
    var left = 0;
    var out = String(xml).replace(/<m:oMath\b[^>]*\/>|<m:oMath\b[^>]*>[\s\S]*?<\/m:oMath>/g, function (eq) {
      var runs = /\/>$/.test(eq) && eq.indexOf('</m:oMath>') < 0 ? null : one(eq);
      if (runs === null) {
        left++;
        return eq;
      }
      done++;
      return runs;
    });
    // A display equation's paragraph wrapper, which mammoth would leave out with what is in it.
    out = out.replace(
      /<m:oMathParaPr\b[^>]*\/>|<m:oMathParaPr\b[^>]*>[\s\S]*?<\/m:oMathParaPr>|<\/?m:oMathPara\b[^>]*>/g,
      '',
    );
    return { xml: out, done: done, left: left };
  }

  return { convert: convert, one: one };
})();

window.WordEquations = WordEquations; // bridge until the classic files that read it import it
