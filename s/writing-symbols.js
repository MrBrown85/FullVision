// @ts-check
/* writing-symbols.js — Write It Here's Highlight, Superscript, Subscript and Symbols (W1 of
   docs/plans/audio-submissions-plan.md; artboard 74). Behind the build flag writingMarks: with it off, the
   toolbar is drawn exactly as before (withPanels and toolsHtml give nothing new).

   The four buttons sit in the toolbar after the headings. Highlight opens a row of four colours and No
   Highlight; Symbols opens the panel under the toolbar, with tabs Math, Greek, Arrows and Recent. Each symbol
   is a real button with its spoken name; Recent is kept on this device only (localStorage), never sent.
   A symbol is a plain character typed at the caret: no mark, nothing new in the writing's rule.

   Pressing keeps the caret in the page (a press never takes the focus from it). From the keyboard, the page's
   last selection is put back before the change and the focus returns to the button after it, so a student
   can type several symbols in a row. Escape closes the row or the panel. What changed is said aloud in a
   polite line (Highlighted Yellow, Superscript On, × Typed). */
window.WritingSymbols = (function () {
  'use strict';
  var MR = window.WritingMarkRule;
  var RECENT_KEY = 'fv-writing-recent-symbols';
  var RECENT_MAX = 16;
  var TABS = [
    ['math', 'Math'],
    ['greek', 'Greek'],
    ['arrows', 'Arrows'],
    ['recent', 'Recent'],
  ];
  /** @type {Record<string, string[][]>} each symbol with its spoken name */
  var KEYS = {
    math: [
      ['×', 'Times'],
      ['÷', 'Divided By'],
      ['±', 'Plus or Minus'],
      ['≈', 'About Equal To'],
      ['≠', 'Not Equal To'],
      ['≤', 'Less Than or Equal To'],
      ['≥', 'Greater Than or Equal To'],
      ['√', 'Square Root'],
      ['π', 'Pi'],
      ['°', 'Degrees'],
      ['∞', 'Infinity'],
      ['Δ', 'Delta'],
      ['θ', 'Theta'],
      ['µ', 'Micro'],
      ['∑', 'Sum'],
      ['∠', 'Angle'],
      ['½', 'One Half'],
      ['¼', 'One Quarter'],
      ['¾', 'Three Quarters'],
      ['→', 'Arrow'],
      ['⊥', 'Perpendicular'],
      ['∥', 'Parallel'],
      ['%', 'Percent'],
      ['′', 'Prime'],
    ],
    greek: [
      ['α', 'Alpha'],
      ['β', 'Beta'],
      ['γ', 'Gamma'],
      ['δ', 'Small Delta'],
      ['ε', 'Epsilon'],
      ['ζ', 'Zeta'],
      ['η', 'Eta'],
      ['θ', 'Theta'],
      ['λ', 'Lambda'],
      ['μ', 'Mu'],
      ['π', 'Pi'],
      ['ρ', 'Rho'],
      ['σ', 'Small Sigma'],
      ['τ', 'Tau'],
      ['φ', 'Phi'],
      ['ω', 'Small Omega'],
      ['Γ', 'Capital Gamma'],
      ['Δ', 'Delta'],
      ['Θ', 'Capital Theta'],
      ['Λ', 'Capital Lambda'],
      ['Σ', 'Capital Sigma'],
      ['Φ', 'Capital Phi'],
      ['Ψ', 'Capital Psi'],
      ['Ω', 'Omega'],
    ],
    arrows: [
      ['→', 'Arrow'],
      ['←', 'Left Arrow'],
      ['↑', 'Up Arrow'],
      ['↓', 'Down Arrow'],
      ['↔', 'Left Right Arrow'],
      ['⇌', 'Equilibrium Arrows'],
      ['⇒', 'Implies'],
      ['⇔', 'If and Only If'],
      ['↗', 'Up Right Arrow'],
      ['↘', 'Down Right Arrow'],
      ['↙', 'Down Left Arrow'],
      ['↖', 'Up Left Arrow'],
      ['↕', 'Up Down Arrow'],
      ['↺', 'Counterclockwise'],
      ['↻', 'Clockwise'],
      ['↦', 'Maps To'],
    ],
  };
  var ICONS = {
    hl: '<path d="M14.5 4.5l5 5L10 19H5v-5z"/><path d="M12 7l5 5"/><path d="M3 21h18"/>',
    sup: '<path d="M3.5 9l8 10M11.5 9l-8 10"/><path d="M15 5.5a2 2 0 1 1 3.3 1.5L15 10.5h4.5"/>',
    sub: '<path d="M3.5 5l8 10M11.5 5l-8 10"/><path d="M15 14.5a2 2 0 1 1 3.3 1.5L15 19.5h4.5"/>',
    sym: '<path d="M4.5 20h4.5v-2.8a7 7 0 1 1 6 0V20h4.5"/>',
    none: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
  };

  var open = ''; // '' | 'hl' | 'sym'
  var tab = 'math';
  /** @type {any} */ var S = null;
  /** @type {any} */ var root = null;
  /** @type {any} */ var saved = null; // the page's last selection, as two {line, offset} points

  function on() {
    return MR.on();
  }

  /** @param {string} s */
  function esc(s) {
    return window.WritingHtml.esc(s);
  }

  /** @param {string} paths */
  function icon(paths) {
    return (
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      paths +
      '</svg>'
    );
  }

  /** @param {string} act @param {string} label @param {string} paths @param {string} more */
  function tool(act, label, paths, more) {
    return (
      '<button type="button" class="sp-wr-tool" data-act="' +
      act +
      '" aria-label="' +
      label +
      '" title="' +
      label +
      '"' +
      more +
      '>' +
      icon(paths) +
      '</button>'
    );
  }

  /** The four buttons, put in the toolbar after the headings by writing-view.js; '' with the flag off. */
  function toolsHtml() {
    if (!on()) return '';
    return (
      tool(
        'writing-hl-open',
        'Highlight',
        ICONS.hl,
        ' aria-controls="sp-wr-hl" aria-expanded="' + (open === 'hl') + '"',
      ) +
      tool('writing-mark', 'Superscript', ICONS.sup, ' data-tool="sup" aria-pressed="false"') +
      tool('writing-mark', 'Subscript', ICONS.sub, ' data-tool="sub" aria-pressed="false"') +
      tool(
        'writing-sym-open',
        'Symbols',
        ICONS.sym,
        ' aria-controls="sp-wr-sym" aria-expanded="' + (open === 'sym') + '"',
      ) +
      '<span class="sp-wr-gap" aria-hidden="true"></span>'
    );
  }

  /** The row of highlight colours. */
  function colourRow() {
    return (
      '<div class="sp-wr-hl" id="sp-wr-hl" role="group" aria-label="Highlight Colours"' +
      (open === 'hl' ? '' : ' hidden') +
      '>' +
      MR.COLOURS.map(function (/** @type {string} */ c) {
        return (
          '<button type="button" class="sp-wr-key sp-wr-hl-key" data-act="writing-hl" data-hl="' +
          c +
          '" aria-pressed="false"><span class="sp-wr-swatch wm-hl-' +
          c +
          '" aria-hidden="true"></span>' +
          MR.NAMES[c] +
          '</button>'
        );
      }).join('') +
      '<button type="button" class="sp-wr-key sp-wr-hl-key" data-act="writing-hl" data-hl="">' +
      icon(ICONS.none) +
      'No Highlight</button></div>'
    );
  }

  /** The symbols of a tab, each a button with its name. @param {string} t */
  function keysHtml(t) {
    var list = t === 'recent' ? recent() : KEYS[t] || [];
    if (!list.length) return '<p class="sp-wr-sym-none">No Recent Symbols</p>';
    return list
      .map(function (k) {
        return (
          '<button type="button" class="sp-wr-key sp-wr-sym-key" data-act="writing-sym" data-sym="' +
          esc(k[0]) +
          '" aria-label="' +
          esc(k[1]) +
          '" title="' +
          esc(k[1]) +
          '">' +
          esc(k[0]) +
          '</button>'
        );
      })
      .join('');
  }

  /** The Symbols panel. */
  function panel() {
    return (
      '<section class="sp-wr-sym" id="sp-wr-sym" aria-label="Symbols"' +
      (open === 'sym' ? '' : ' hidden') +
      '><div class="sp-wr-tabs" role="tablist" aria-label="Kinds of Symbols">' +
      TABS.map(function (t) {
        var sel = t[0] === tab;
        return (
          '<button type="button" class="sp-wr-tab" role="tab" id="sp-wr-tab-' +
          t[0] +
          '" data-act="writing-sym-tab" data-tab="' +
          t[0] +
          '" aria-selected="' +
          sel +
          '" aria-controls="sp-wr-sym-keys" tabindex="' +
          (sel ? '0' : '-1') +
          '">' +
          t[1] +
          '</button>'
        );
      }).join('') +
      '</div><div class="sp-wr-sym-keys" id="sp-wr-sym-keys" role="tabpanel" aria-labelledby="sp-wr-tab-' +
      tab +
      '">' +
      keysHtml(tab) +
      '</div></section>'
    );
  }

  /** The toolbar with its row and panel under it, all kept in view together; the toolbar alone with the flag off. @param {string} bar */
  function withPanels(bar) {
    if (!on()) return bar;
    return (
      '<div class="sp-wr-bar">' +
      bar +
      colourRow() +
      panel() +
      '<p class="sp-vh sp-wr-say" aria-live="polite"></p></div>'
    );
  }

  /* ── Recent, on this device ──────────────────────────────────── */

  /** @returns {string[][]} */
  function recent() {
    var names = {};
    Object.keys(KEYS).forEach(function (t) {
      KEYS[t].forEach(function (k) {
        names[k[0]] = k[1];
      });
    });
    var got = [];
    try {
      got = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    } catch (e) {
      got = [];
    }
    return (Array.isArray(got) ? got : [])
      .filter(function (c) {
        return typeof c === 'string' && names[c];
      })
      .slice(0, RECENT_MAX)
      .map(function (c) {
        return [c, names[c]];
      });
  }

  /** @param {string} c */
  function remember(c) {
    var list = recent()
      .map(function (k) {
        return k[0];
      })
      .filter(function (x) {
        return x !== c;
      });
    list.unshift(c);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_MAX)));
    } catch (e) {
      /* private browsing: Recent stays as it was */
    }
  }

  return {
    on: on,
    toolsHtml: toolsHtml,
    withPanels: withPanels,
    keysHtml: keysHtml,
    recent: recent,
    remember: remember,
    TABS: TABS,
    state: function () {
      return { open: open, tab: tab, S: S, root: root, saved: saved };
    },
    set: function (/** @type {any} */ o) {
      if ('open' in o) open = o.open;
      if ('tab' in o) tab = o.tab;
      if ('S' in o) S = o.S;
      if ('root' in o) root = o.root;
      if ('saved' in o) saved = o.saved;
    },
    say: function (/** @type {string} */ words) {
      var el = root && root.querySelector('.sp-wr-say');
      if (!el || !words) return;
      el.textContent = '';
      window.setTimeout(function () {
        el.textContent = words;
      }, 50);
    },
  };
})();
