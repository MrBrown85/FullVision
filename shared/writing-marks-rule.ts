// @ts-check
/* writing-marks-rule.js — highlight, superscript and subscript in a student's writing (W1 of
 * docs/plans/audio-submissions-plan.md; artboard 74, Colin's rulings in the board's Word note).
 *
 * A run may carry, beside b, i, u and a:
 *   h: 'y' | 'g' | 'b' | 'p'    highlighted yellow, green, blue or pink (the student's own emphasis)
 *   sup: true / sub: true       superscript or subscript, never both on one run
 *
 * Everything here is behind the build flag writingMarks. With it off, the rule is the database's as it is
 * live (public._writing_plain): writing-rule.js refuses the three keys and normalize drops them, the paste
 * cleaner and Word files keep none, and nothing is drawn. So a browser with the flag off never sends a run
 * the live database would refuse, and no screen changes. writing-rule.js, writing-html.js, the paste
 * cleaner and word-writing.js each ask this file; the database's rule changes with it in
 * migrations/2026120105_writing_marks.sql.
 *
 * Symbols (× ÷ ± √ π …) are plain characters: no mark at all.
 */
export const WritingMarkRule = (function () {
  'use strict';

  const COLOURS = ['y', 'g', 'b', 'p'];
  const NAMES: Record<string, string> = { y: 'Yellow', g: 'Green', b: 'Blue', p: 'Pink' };
  /** The colour drawn for each (shared/writing-marks.css draws the same). */
  const HEX: Record<string, string> = { y: '#fff176', g: '#b9f6ca', b: '#b3e5fc', p: '#f8bbd0' };
  /** The hue each stands for, for the nearest of four. */
  const HUE: Record<string, number> = { p: 330, y: 60, g: 120, b: 210 };
  const KEYS = ['x', 'b', 'i', 'u', 'a'];
  const KEYS_ON = KEYS.concat(['h', 'sup', 'sub']);
  // Word's highlight colours (w:highlight w:val, and mso-highlight in Word's clipboard), each to the nearest.
  // Grey and black are a highlight with no hue: the student meant to highlight, so yellow, the usual one.
  const WORD: Record<string, string> = {
    yellow: 'y',
    darkyellow: 'y',
    lightgray: 'y',
    darkgray: 'y',
    black: 'y',
    green: 'g',
    darkgreen: 'g',
    cyan: 'b',
    darkcyan: 'b',
    blue: 'b',
    darkblue: 'b',
    magenta: 'p',
    darkmagenta: 'p',
    red: 'p',
    darkred: 'p',
  };
  const CSS_NAMES: Record<string, number[]> = {
    yellow: [255, 255, 0],
    lime: [0, 255, 0],
    green: [0, 128, 0],
    cyan: [0, 255, 255],
    aqua: [0, 255, 255],
    blue: [0, 0, 255],
    magenta: [255, 0, 255],
    fuchsia: [255, 0, 255],
    pink: [255, 192, 203],
    red: [255, 0, 0],
    orange: [255, 165, 0],
    purple: [128, 0, 128],
    navy: [0, 0, 128],
    teal: [0, 128, 128],
    maroon: [128, 0, 0],
    olive: [128, 128, 0],
    white: [255, 255, 255],
    black: [0, 0, 0],
  };
  const INLINE = /^(span|mark|font|b|strong|i|em|u|ins|a|sup|sub|small|big|code|q|cite|abbr)$/;

  function on() {
    try {
      const F = window.BuildFlags;
      return !!(F && F.on('writingMarks'));
    } catch (e) {
      return false;
    }
  }

  /** The keys a run may have. */
  function runKeys() {
    return on() ? KEYS_ON : KEYS;
  }

  /** What the rule says of a run's h, sup and sub: null when they are right (or absent).*/
  function check(r: import('../types/strict/L0-04').WritingRun) {
    if ('h' in r && COLOURS.indexOf(r.h!) < 0) return 'a highlight is y, g, b or p';
    if (('sup' in r && r.sup !== true) || ('sub' in r && r.sub !== true)) return 'sup and sub must be true';
    if (r.sup && r.sub) return 'a run is never both superscript and subscript';
    return null;
  }

  /**
   * The three marks of `from` onto `run`, as the rule keeps them (superscript wins over subscript).
   **/
  function copy(
    from: import('../types/strict/L0-04').PasteMarks | null | undefined,
    run: import('../types/strict/L0-04').WritingRun,
  ) {
    if (!on() || !from) return run;
    if (COLOURS.indexOf(from.h!) >= 0) run.h = from.h;
    if (from.sup) run.sup = true;
    else if (from.sub) run.sub = true;
    return run;
  }

  function same(r: import('../types/strict/L0-04').PasteMarks, s: import('../types/strict/L0-04').PasteMarks) {
    return (r.h || '') === (s.h || '') && !!r.sup === !!s.sup && !!r.sub === !!s.sub;
  }

  /**
   * A run's markup inside its highlight and its raised or lowered text.
   **/
  function wrap(r: import('../types/strict/L0-04').WritingRun, html: string) {
    if (!on()) return html;
    if (r.sup) html = '<sup>' + html + '</sup>';
    else if (r.sub) html = '<sub>' + html + '</sub>';
    if (COLOURS.indexOf(r.h!) >= 0) html = '<mark class="wm-hl wm-hl-' + r.h + '">' + html + '</mark>';
    return html;
  }

  function fromRgb(r: number, g: number, b: number, alpha?: number) {
    if (alpha === 0) return '';
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // Greys, white and black, and the faint tints web pages lay behind text, are no highlight.
    if (!max || (max - min) / max < 0.2 || max - min < 40) return '';
    const d = max - min;
    let hue = max === r ? ((g - b) / d) * 60 : max === g ? ((b - r) / d) * 60 + 120 : ((r - g) / d) * 60 + 240;
    hue = (hue + 360) % 360;
    let best = '';
    let gap = 999;
    Object.keys(HUE).forEach(function (k) {
      let x = Math.abs(hue - HUE[k]);
      x = Math.min(x, 360 - x);
      if (x < gap) {
        gap = x;
        best = k;
      }
    });
    return best;
  }

  /** A CSS colour as the nearest highlight, or '' for none (transparent, white, a grey).*/
  function nearest(css: string) {
    const s = String(css || '')
      .trim()
      .toLowerCase();
    let m = /^#([0-9a-f]{3}|[0-9a-f]{6})\b/.exec(s);
    if (m) {
      const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
      return fromRgb(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16));
    }
    m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?/.exec(s);
    if (m) {
      const a = m[4] === undefined ? 1 : /%$/.test(m[4]) ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      return fromRgb(+m[1], +m[2], +m[3], a === 0 ? 0 : 1);
    }
    const name = /^[a-z]+/.exec(s);
    const rgb = name && CSS_NAMES[name[0]];
    return rgb ? fromRgb(rgb[0], rgb[1], rgb[2]) : '';
  }

  /** A Word highlight colour's name as the nearest highlight; '' for none or white.*/
  function wordColour(name: string) {
    return WORD[String(name || '').toLowerCase()] || '';
  }

  function styleValue(st: string, prop: string) {
    const m = new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*([^;]+)').exec(st);
    return m ? m[1].trim() : null;
  }

  /**
   * The highlight an element asks for: a colour, '' for none, or null when it says nothing.
   **/
  function highlightOf(el: Element, tag: string, st: string) {
    const cls = String((el.getAttribute && el.getAttribute('class')) || '');
    if (tag === 'mark' && !/\bwc-(mark|num)\b/.test(cls)) {
      const named = /\bwm-hl-([ygbp])\b/.exec(cls);
      if (named) return named[1];
    }
    // Word's clipboard names its highlight by a CSS colour (lime, aqua, silver…): grey is still a highlight.
    const mso = styleValue(st, 'mso-highlight');
    if (mso) return wordColour(mso) || nearest(mso) || (/^(none|white|transparent)$/.test(mso) ? '' : 'y');
    if (!INLINE.test(tag)) return null;
    let bg = styleValue(st, 'background-color');
    if (bg === null) {
      const short = styleValue(st, 'background');
      bg = short === null ? null : short.split(/\s+(?![^(]*\))/)[0];
    }
    if (bg !== null) return nearest(bg);
    return tag === 'mark' && !/\bwc-(mark|num)\b/.test(cls) ? 'y' : null;
  }

  /** The paste cleaner's marks inside an element: its highlight and its raised or lowered text.
     @param st (its style, lower case) @param m (changed) */
  function fromElement(el: Element, tag: string, st: string, m: import('../types/strict/L0-04').PasteMarks) {
    if (!on()) return m;
    const h = highlightOf(el, tag, st);
    if (h !== null) m.h = h || undefined;
    const va = styleValue(st, 'vertical-align');
    if (tag === 'sup' || va === 'super') {
      m.sup = true;
      m.sub = false;
    } else if (tag === 'sub' || va === 'sub') {
      m.sub = true;
      m.sup = false;
    } else if (va === 'baseline') m.sup = m.sub = false;
    return m;
  }

  // The page's comments on writing become outlines (shared/writing-marks.css), with the flag on.
  if (on() && typeof document !== 'undefined' && document.documentElement)
    document.documentElement.classList.add('wm-marks-on');

  return {
    COLOURS: COLOURS,
    NAMES: NAMES,
    HEX: HEX,
    on: on,
    runKeys: runKeys,
    check: check,
    copy: copy,
    same: same,
    wrap: wrap,
    nearest: nearest,
    wordColour: wordColour,
    fromElement: fromElement,
  };
})();

window.WritingMarkRule = WritingMarkRule; // bridge until the classic files that read it import it
