// @ts-check
/* gb-ui.js — Shared UI components for FullVision */

/* ── Colour popover ────────────────────────────────────────── */
/* A colour swatch opens this small popover under it: the preset colours,
   then a Custom row (a colour well and a hex box), so a teacher can pick
   any colour in any browser. It lives on <body> so a page render doesn't
   remove it, and follows its swatch as the page scrolls or re-renders.
   opts: key (which swatch is open), colors, current, label,
   findSwatch() (the live swatch after a render), onPick(color). */
/** @typedef {HTMLElement & { _fvSettle?: (() => void) | null, _fvCancel?: (() => void) | null }} UiSettleElement */
/** @typedef {{ key: string, colors: string[], current: string, label?: string, findSwatch: () => HTMLElement | null, onPick: (color: string) => void, pending?: string, orig?: string }} UiColorPopOpts */
import { FocusBack } from './focus-back.js';
import { SidebarKeep } from './sidebar-keep.js';
import { courseShowsLetterGrades, levelFigure, studentRosterBadges } from '../shared/calc.js';
import { getViewPref } from '../shared/data-term-ratings.js';

/** @type {UiColorPopOpts | null} */
export var _colorPopOpts = null;
export var _COLOR_POP_HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
export function normHexColor(/** @type {unknown} */ v) {
  var m = _COLOR_POP_HEX_RE.exec(String(v || '').trim());
  if (!m) return null;
  var h = m[1].toLowerCase();
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return '#' + h;
}
export function closeColorPop() {
  if (!_colorPopOpts) return;
  var pop = document.getElementById('color-pop');
  if (pop) pop.remove();
  _colorPopOpts = null;
  document.removeEventListener('mousedown', _colorPopOutside, true);
  document.removeEventListener('keydown', _colorPopKey, true);
  window.removeEventListener('scroll', _placeColorPop, true);
  window.removeEventListener('resize', _placeColorPop);
}
export function _placeColorPop() {
  var pop = document.getElementById('color-pop');
  if (!pop || !_colorPopOpts) return;
  var sw = _colorPopOpts.findSwatch();
  if (!sw) return _colorPopAway();
  var r = sw.getBoundingClientRect();
  var w = pop.offsetWidth;
  var h = pop.offsetHeight;
  var top = r.bottom + 6;
  if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
  pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
  pop.style.top = top + 'px';
}
// Closing by clicking away or on the swatch keeps a custom colour the
// teacher has previewed; Escape drops it.
export function _colorPopAway() {
  var opts = _colorPopOpts;
  var pending = opts && opts.pending;
  closeColorPop();
  // pending is only set while a pop is open, so opts is there.
  if (pending) /** @type {UiColorPopOpts} */ (opts).onPick(pending);
}
export function _colorPopOutside(/** @type {MouseEvent} */ e) {
  if (/** @type {HTMLElement} */ (e.target).closest('#color-pop')) return;
  var sw = _colorPopOpts && _colorPopOpts.findSwatch();
  if (sw && sw.contains(/** @type {Node} */ (e.target))) return;
  _colorPopAway();
}
export function _colorPopKey(/** @type {KeyboardEvent} */ e) {
  if (e.key !== 'Escape') return;
  e.stopPropagation();
  var opts = _colorPopOpts;
  closeColorPop();
  var sw = opts && opts.findSwatch();
  if (sw) {
    sw.style.background = /** @type {string} */ (/** @type {UiColorPopOpts} */ (opts).orig);
    sw.focus();
  }
}
export function openColorPop(/** @type {HTMLElement} */ swatch, /** @type {UiColorPopOpts} */ opts) {
  var wasThis = _colorPopOpts && _colorPopOpts.key === opts.key;
  _colorPopAway();
  if (wasThis) return;
  var current = normHexColor(opts.current) || opts.colors[0];
  _colorPopOpts = opts;
  opts.orig = current;
  opts.pending = '';
  var pop = document.createElement('div');
  pop.id = 'color-pop';
  pop.className = 'color-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', opts.label || 'Colour');
  var grid = document.createElement('div');
  grid.className = 'color-pop-grid';
  opts.colors.forEach(function (c) {
    var opt = document.createElement('button');
    opt.type = 'button';
    opt.className = 'color-pop-opt' + (c === current ? ' selected' : '');
    opt.dataset.color = c;
    opt.style.background = c;
    opt.setAttribute('aria-label', c);
    opt.setAttribute('aria-pressed', String(c === current));
    grid.appendChild(opt);
  });
  var custom = document.createElement('div');
  custom.className = 'color-pop-custom';
  var label = document.createElement('span');
  label.className = 'color-pop-custom-label';
  label.textContent = 'Custom';
  var well = document.createElement('input');
  well.type = 'color';
  well.className = 'color-pop-well';
  well.value = current;
  well.setAttribute('aria-label', 'Choose a custom colour');
  var hex = document.createElement('input');
  hex.type = 'text';
  hex.className = 'color-pop-hex';
  hex.value = current;
  hex.maxLength = 7;
  hex.spellcheck = false;
  hex.autocomplete = 'off';
  hex.setAttribute('aria-label', 'Hex colour');
  custom.appendChild(label);
  custom.appendChild(well);
  custom.appendChild(hex);
  pop.appendChild(grid);
  pop.appendChild(custom);
  document.body.appendChild(pop);
  _placeColorPop();

  function apply(/** @type {string | null | undefined} */ color) {
    closeColorPop();
    if (color && color !== current) opts.onPick(color);
  }
  pop.addEventListener('click', function (e) {
    var opt = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('.color-pop-opt'));
    if (opt) apply(opt.dataset.color);
  });
  // The well and the hex box preview on the swatch as the teacher picks;
  // the colour is saved when the well's picker closes or Enter is pressed.
  function preview(/** @type {string} */ color) {
    var sw = opts.findSwatch();
    if (sw) sw.style.background = color;
    opts.pending = color === current ? '' : color;
  }
  well.addEventListener('input', function () {
    hex.value = well.value;
    hex.classList.remove('invalid');
    preview(well.value);
  });
  well.addEventListener('change', function () {
    apply(normHexColor(well.value));
  });
  hex.addEventListener('input', function () {
    var c = normHexColor(hex.value);
    hex.classList.toggle('invalid', !c && hex.value.trim() !== '');
    if (c) {
      well.value = c;
      preview(c);
    }
  });
  hex.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    var c = normHexColor(hex.value);
    if (c) apply(c);
    else hex.classList.add('invalid');
  });

  document.addEventListener('mousedown', _colorPopOutside, true);
  document.addEventListener('keydown', _colorPopKey, true);
  window.addEventListener('scroll', _placeColorPop, true);
  window.addEventListener('resize', _placeColorPop);
  var sel = /** @type {HTMLElement | null} */ (
    pop.querySelector('.color-pop-opt.selected') || pop.querySelector('.color-pop-opt')
  );
  if (sel) sel.focus({ preventScroll: true });
}

/* ── HTML sanitizer for contenteditable output ──────────────── */
export function sanitizeHtml(/** @type {string} */ raw) {
  var allowed = ['B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'BR', 'P', 'DIV', 'SPAN'];
  // Parsed into a <template>, whose content is inert: an <img onerror> in
  // it doesn't load or fire while it is cleaned, as it could in a <div>.
  var holder = document.createElement('template');
  // html-safe: parsed into an inert <template> only to be cleaned; never shown as is.
  holder.innerHTML = raw;
  var root = /** @type {Element} */ (/** @type {unknown} */ (holder.content || holder));
  (function walk(node) {
    for (var i = node.childNodes.length - 1; i >= 0; i--) {
      var child = /** @type {Element} */ (node.childNodes[i]);
      if (child.nodeType === 1) {
        if (allowed.indexOf(child.tagName) === -1) {
          child.replaceWith(document.createTextNode(/** @type {string} */ (child.textContent)));
        } else {
          /** @type {Attr[]} */ ([].slice.call(child.attributes)).forEach(function (a) {
            child.removeAttribute(a.name);
          });
          walk(child);
        }
      }
    }
  })(root);
  if (root === holder) return holder.innerHTML;
  var out = document.createElement('div');
  out.appendChild(root);
  return out.innerHTML;
}

/* ── Printing one sheet (grade sheets, rubrics, QR slips) ──── */
/* The page rule for a sheet that prints on its own: the paper ("letter
   portrait", "legal portrait") and one margin on every page, :left, :right
   and :first included, so reports.css's duplex margins can't apply. */
export function printPageCss(/** @type {string} */ size, /** @type {string} */ margin) {
  return (
    '@page { size: ' +
    size +
    '; margin: ' +
    margin +
    '; }\n@page :left { margin: ' +
    margin +
    '; }\n@page :right { margin: ' +
    margin +
    '; }\n@page :first { margin: ' +
    margin +
    '; }'
  );
}

/* Turns a sheet's print mode on: its page rule, last in <head> every time
   so a page rule another screen left behind can't win, and the body class
   that shows only the sheet. */
export function setPrintMode(
  /** @type {string} */ styleId,
  /** @type {string} */ bodyClass,
  /** @type {string} */ size,
  /** @type {string} */ margin,
) {
  var style = document.getElementById(styleId) || document.createElement('style');
  style.id = styleId;
  style.textContent = printPageCss(size, margin);
  document.head.appendChild(style);
  document.body.classList.add(bodyClass);
}

export function clearPrintMode(/** @type {string} */ styleId, /** @type {string} */ bodyClass) {
  document.body.classList.remove(bodyClass);
  var style = document.getElementById(styleId);
  if (style) style.remove();
}

/* The name Save as PDF suggests for a print. The browser names the file
   from document.title as print() runs, so every print in the app names
   itself here: what was printed, then the student, class and term where
   they apply, e.g. "Progress Report – Cece Ahn – Science 8 Block B – Term 1".
   Blank parts drop out; characters a file name can't hold become spaces. */
export var PRINT_NAME_BAD = /[\\/:*?"<>|\u0000-\u001f\u007f]/g;
export var PRINT_NAME_MAX = 150;
export function printFileName(/** @type {unknown[] | null | undefined} */ parts) {
  var name = (parts || [])
    .map(function (p) {
      return String(p == null ? '' : p)
        .replace(PRINT_NAME_BAD, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[\s.]+|[\s.]+$/g, '');
    })
    .filter(Boolean)
    .join(' – ');
  if (name.length > PRINT_NAME_MAX) name = name.slice(0, PRINT_NAME_MAX).replace(/[\s.–]+$/, '');
  return name;
}

/* A class as a file name shows it: "Science 8 Block B", the name alone when
   it already says its block. */
export function printClassName(/** @type {FvCourse | null | undefined} */ course) {
  if (!course) return '';
  var name = course.name || '';
  var block = typeof courseBlockLabel === 'function' ? courseBlockLabel(course) : '';
  if (!block || name.toLowerCase().indexOf(block.toLowerCase()) >= 0) return name;
  return (name + ' ' + block).trim();
}

/* Sets the page title to `parts`' file name for a print and returns the
   function that puts the old title back. No name leaves the title as it is. */
export function setPrintTitle(/** @type {unknown[] | null | undefined} */ parts) {
  var name = printFileName(parts);
  var before = document.title;
  if (name) document.title = name;
  return function () {
    if (name && document.title === name) document.title = before;
  };
}

/* window.print(), then `cleanup` once. Chrome returns from print() when its
   dialog closes; a browser that returns at once fires afterprint later.
   `titleParts` names the saved PDF (printFileName) until then. */
export function printThen(/** @type {() => void} */ cleanup, /** @type {unknown[] | null | undefined} */ titleParts) {
  var finished = false;
  var restoreTitle = setPrintTitle(titleParts);
  function done() {
    if (finished) return;
    finished = true;
    window.removeEventListener('afterprint', done);
    restoreTitle();
    cleanup();
  }
  window.addEventListener('afterprint', done);
  window.print();
  setTimeout(done, 0);
}

/* ── Shared HTML: Unified Toolbar ──────────────────────────── */
export const OFFLINE_BANNER_COPY = "You're offline. Changes will sync when connection returns.";
export let _syncUIBound = false;
/** @type {(() => void) | null} */
export let _syncUIUnsubscribe = null;
/** @type {Record<string, () => unknown>} */
export let _sessionExpiredRetries = {};
/** @type {(() => string) | null} */
export let _sessionExpiredCopyDraft = null;
export let _sessionExpiredModalOpen = false;

/* The Demo Mode pill at the left of the top bar, in Demo Mode only. Its
   panel says what Demo Mode is and offers the ways out: Create an Account
   and Sign In, which leave Demo Mode first (leaveDemoMode in shared/data.js),
   and Reset Demo Data, the same action as the account menu's. It is a small
   dialog, not a menu, because it holds a sentence. */
export const DEMO_CHEVRON_SVG =
  '<svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3.5l3 3 3-3"/></svg>';
export const DEMO_MENU_TITLE = 'Demo Mode';
export const DEMO_MENU_TEXT = 'A sample Science 8 class. Nothing is saved to an account.';

// html-safe: fixed strings only.
export function demoPillHTML() {
  if (typeof isDemoMode !== 'function' || !isDemoMode()) return '';
  return `<div class="tb-demo-menu">
      <button type="button" class="tb-demo-pill" data-action="toggleDemoMenu" aria-expanded="false" aria-haspopup="dialog" aria-controls="tb-demo-panel" aria-label="Demo Mode">Demo<span class="tb-demo-pill-more"> Mode</span>${DEMO_CHEVRON_SVG}</button>
      <div class="tb-demo-panel" id="tb-demo-panel" role="dialog" aria-labelledby="tb-demo-title" hidden>
        <div class="tb-demo-head">
          <h2 class="tb-demo-title" id="tb-demo-title">${DEMO_MENU_TITLE}</h2>
          <p class="tb-demo-text">${DEMO_MENU_TEXT}</p>
        </div>
        <div class="tb-demo-actions">
          <a class="btn btn-primary tb-demo-btn" href="/login.html#signup" data-action="leaveDemoMode">Create an Account</a>
          <a class="btn btn-ghost tb-demo-btn" href="/login.html" data-action="leaveDemoMode">Sign In</a>
        </div>
        <div class="tb-demo-rule"></div>
        <button type="button" class="tb-demo-reset" data-action="resetDemoData">Reset Demo Data</button>
      </div>
    </div>`;
}

/**
 * @param {boolean} open
 * @param {boolean} [focusButton]
 */
export function _setDemoMenu(open, focusButton) {
  var wrap = document.querySelector('.tb-demo-menu');
  if (!wrap) return;
  var btn = /** @type {HTMLElement} */ (wrap.querySelector('.tb-demo-pill'));
  var panel = /** @type {HTMLElement} */ (wrap.querySelector('.tb-demo-panel'));
  wrap.classList.toggle('open', !!open);
  panel.hidden = !open;
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (!open && focusButton) btn.focus();
}

document.addEventListener('click', function (e) {
  var wrap = document.querySelector('.tb-demo-menu.open');
  if (!wrap) return;
  // A click outside closes it; so does Reset Demo Data, which opens its own confirm.
  if (
    !wrap.contains(/** @type {Node} */ (e.target)) ||
    /** @type {Element} */ (e.target).closest('[data-action="resetDemoData"]')
  )
    _setDemoMenu(false);
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape' || !document.querySelector('.tb-demo-menu.open')) return;
  _setDemoMenu(false, true);
  e.preventDefault();
});

/* ── Help panel ──────────────────────────────────────────────
   The Help button (between the sync dot and the account button) opens a
   400px panel beside the page: #page-layout gains it as a last column, so
   the page narrows, as with the roster, and the top bar is never covered.
   The panel lists the help site's articles for this page and Getting
   Started, searches titles and summaries, and shows an article inside the
   panel. Articles come from the help site: /help/index.json
   ([{slug, title, section, pages, summary, video, demo}]) and
   /help/fragments/<slug>.html. Open or closed is remembered per device. */
export const HELP_ICON_SVG =
  '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><circle cx="8" cy="8" r="6.5"/><path d="M6.2 6.2a1.9 1.9 0 0 1 3.6.7c0 1.3-1.8 1.6-1.8 2.7"/><circle cx="8" cy="11.6" r="0.4" fill="currentColor"/></svg>';
export const HELP_SEARCH_SVG =
  '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="6" cy="6" r="4.5"/><path d="M9.5 9.5L13 13"/></svg>';
export const HELP_OPEN_KEY = 'td-help-open';
export const HELP_LOAD_ERROR = 'Help articles could not be loaded.';
export let _helpOpen = false;
try {
  _helpOpen = localStorage.getItem(HELP_OPEN_KEY) === '1';
} catch (e) {
  _helpOpen = false;
}
export const helpIsOpen = () => _helpOpen; // for other files: a module cannot share the let itself
/** @type {{ slug: string, title: string, video?: string, summary?: string, section?: string, pages?: string[] }[] | null} */
export let _helpIndex = null; // the article list, once loaded
export let _helpIndexState = 'idle'; // idle | loading | ready | error
/** @type {string | null} */
export let _helpSlug = null; // the article shown, or null for the list
export let _helpQuery = '';

// html-safe: the icon is fixed markup.
export function helpButtonHTML() {
  return `<button type="button" class="tb-help-btn${_helpOpen ? ' is-open' : ''}" data-action="toggleHelp" aria-expanded="${_helpOpen ? 'true' : 'false'}" aria-controls="help-panel" aria-label="Help">${HELP_ICON_SVG}<span class="tb-help-label">Help</span></button>`;
}

/* The open page: its name for the section heading, and the addresses an
   article's `pages` may list for it. */
export function _helpPage() {
  var path = (location && location.pathname) || '/dashboard';
  var params = new URLSearchParams((location && location.search) || '');
  if (path === '/dashboard' && params.get('manage') && params.get('manage') !== 'starters') {
    return { name: 'Class Settings', routes: ['/class-management', '/dashboard?manage'] };
  }
  var names = /** @type {Record<string, string>} */ ({
    '/dashboard': 'Dashboard',
    '/assignments': 'Assignments',
    '/student': 'Student',
    '/gradebook': 'Gradebook',
    '/observations': 'Observations',
    '/observations/starters': 'Observations',
    '/reports': 'Reporting',
  });
  var route = path === '/observations/starters' ? '/observations' : path;
  return { name: names[path] || 'Dashboard', routes: [names[path] ? route : '/dashboard'] };
}

export function _helpLoadIndex() {
  if (_helpIndexState === 'loading' || _helpIndexState === 'ready') return;
  _helpIndexState = 'loading';
  fetch('/help/index.json', { cache: 'no-cache' })
    .then(function (r) {
      if (!r.ok) throw new Error('help index ' + r.status);
      return r.json();
    })
    .then(function (list) {
      if (!Array.isArray(list)) throw new Error('help index is not a list');
      _helpIndex = list.filter(function (a) {
        return a && typeof a.slug === 'string' && typeof a.title === 'string';
      });
      _helpIndexState = 'ready';
      _helpRenderBody();
    })
    .catch(function (err) {
      console.warn('Help index could not be loaded:', err);
      _helpIndexState = 'error';
      _helpRenderBody();
    });
}

export function _helpArticle(/** @type {string} */ slug) {
  return (_helpIndex || []).find(function (a) {
    return a.slug === slug;
  });
}
// Titles compare with straight and curly apostrophes alike (What's New).
export function _helpSameTitle(/** @type {unknown} */ a, /** @type {unknown} */ b) {
  return String(a).replace(/’/g, "'") === String(b).replace(/’/g, "'");
}
export function _helpArticleTitled(/** @type {string} */ title) {
  return (_helpIndex || []).find(function (a) {
    return _helpSameTitle(a.title, title);
  });
}

// html-safe: titles and slugs are escaped.
export function _helpRowsHTML(/** @type {NonNullable<typeof _helpIndex>} */ list) {
  return list
    .map(function (a) {
      return (
        '<button type="button" class="help-row" data-action="helpOpenArticle" data-slug="' +
        esc(a.slug) +
        '"><span class="help-row-title">' +
        esc(a.title) +
        '</span>' +
        (a.video ? '<span class="help-chip">Video</span>' : '') +
        '<span class="help-chev" aria-hidden="true">›</span></button>'
      );
    })
    .join('');
}

// html-safe: the heading and rows are escaped.
export function _helpSectionHTML(/** @type {string} */ heading, /** @type {NonNullable<typeof _helpIndex>} */ list) {
  if (!list.length) return '';
  return (
    '<section class="help-section"><h3 class="help-section-title">' +
    esc(heading) +
    '</h3><div class="help-list">' +
    _helpRowsHTML(list) +
    '</div></section>'
  );
}

/* Glossary, Keyboard Shortcuts, What's New and Report a Problem. Report a
   Problem appears once its form exists (window.openReportProblem). */
// html-safe: fixed labels; slugs are escaped.
export function _helpBoxHTML() {
  function articleCell(/** @type {string} */ title, /** @type {string} */ slug) {
    var a = _helpArticle(slug) || _helpArticleTitled(title);
    return a
      ? '<button type="button" class="help-box-cell" data-action="helpOpenArticle" data-slug="' +
          esc(a.slug) +
          '">' +
          esc(title) +
          '</button>'
      : '<a class="help-box-cell" href="/help" target="_blank" rel="noopener">' + esc(title) + '</a>';
  }
  var cells = [
    articleCell('Glossary', 'glossary'),
    '<button type="button" class="help-box-cell" data-action="openKeyboardShortcuts" aria-keyshortcuts="?">Keyboard Shortcuts</button>',
    articleCell('What’s New', 'whats-new'),
  ];
  if (typeof window.openReportProblem === 'function') {
    cells.push(
      '<button type="button" class="help-box-cell help-box-report" data-action="openReportProblem">Report a Problem</button>',
    );
  }
  return '<div class="help-box">' + cells.join('') + '</div>';
}

// html-safe: every part is built by the escaping helpers above or is fixed text.
export function _helpHomeHTML() {
  var list = _helpIndex || [];
  if (_helpQuery) {
    var words = _helpQuery.toLowerCase().split(/\s+/).filter(Boolean);
    var hits = list.filter(function (a) {
      var hay = (a.title + ' ' + (a.summary || '')).toLowerCase();
      return words.every(function (w) {
        return hay.indexOf(w) >= 0;
      });
    });
    return hits.length
      ? _helpSectionHTML('Search Results', hits)
      : '<p class="help-note">No articles match the search.</p>';
  }
  var page = _helpPage();
  // The page's own articles; Getting Started has its own list below.
  var onPage = list.filter(function (a) {
    return (
      a.section !== 'Getting Started' &&
      Array.isArray(a.pages) &&
      a.pages.some(function (p) {
        return page.routes.indexOf(p) >= 0;
      })
    );
  });
  var started = list.filter(function (a) {
    return (
      a.section === 'Getting Started' && !_helpSameTitle(a.title, 'Glossary') && !_helpSameTitle(a.title, 'What’s New')
    );
  });
  return (
    _helpSectionHTML(page.name, onPage) +
    _helpSectionHTML('Getting Started', started) +
    '<div class="help-spacer"></div>' +
    _helpBoxHTML() +
    '<a class="help-all-link" href="/help" target="_blank" rel="noopener">All Help Articles</a>'
  );
}

export function _helpRenderBody() {
  var body = document.getElementById('help-body');
  if (!body) return;
  var search = document.getElementById('help-search-row');
  if (_helpIndexState === 'error') {
    if (search) search.hidden = true;
    // html-safe: HELP_LOAD_ERROR is a fixed sentence.
    body.innerHTML = '<p class="help-note">' + HELP_LOAD_ERROR + '</p>';
    return;
  }
  if (search) search.hidden = !!_helpSlug;
  if (_helpIndexState !== 'ready') {
    body.innerHTML = '';
    return;
  }
  if (_helpSlug) {
    _helpRenderArticle(body, _helpSlug);
    return;
  }
  // html-safe: _helpHomeHTML escapes every title, slug and heading.
  body.innerHTML = _helpHomeHTML();
  // Screen readers hear how a search came out.
  var status = document.getElementById('help-status');
  if (status) {
    var n = body.querySelectorAll('.help-row').length;
    status.textContent = !_helpQuery
      ? ''
      : n === 0
        ? 'No articles match the search.'
        : n === 1
          ? '1 article found.'
          : n + ' articles found.';
  }
}

/* An article inside the panel: Back, the help site's fragment, and Open in
   Help Site. The fragment is the help site's own built page section; it is
   parsed, and anything that could run (scripts, frames, on* handlers,
   javascript: links) is dropped before it is shown. Relative links and
   pictures resolve against /help/. */
export function _helpRenderArticle(/** @type {HTMLElement} */ body, /** @type {string} */ slug) {
  var a = _helpArticle(slug);
  body.innerHTML =
    '<button type="button" class="help-back" data-action="helpBack"><span aria-hidden="true">‹</span> Back</button>' +
    '<div class="help-article-wrap" id="help-article" aria-busy="true"></div>' +
    '<a class="help-all-link" href="/help/' +
    esc(slug) +
    '" target="_blank" rel="noopener">Open in Help Site</a>';
  var holder = /** @type {HTMLElement} */ (document.getElementById('help-article'));
  fetch('/help/fragments/' + encodeURIComponent(slug) + '.html', { cache: 'no-cache' })
    .then(function (r) {
      if (!r.ok) throw new Error('help fragment ' + r.status);
      return r.text();
    })
    .then(function (html) {
      if (_helpSlug !== slug || !holder.isConnected) return;
      holder.removeAttribute('aria-busy');
      // The help site's fragment is one <article class="help-article">;
      // anything else is put in one, so it shows on the same card.
      var nodes = _helpCleanFragment(html);
      var root =
        nodes.length === 1 && nodes[0].classList && nodes[0].classList.contains('help-article') ? nodes[0] : null;
      if (!root) {
        root = document.createElement('article');
        root.className = 'help-article';
        root.replaceChildren.apply(root, nodes);
      }
      if (a && !root.querySelector('h1, h2')) {
        var h = document.createElement('h1');
        h.textContent = a.title;
        root.prepend(h);
      }
      holder.replaceChildren(root);
    })
    .catch(function (err) {
      console.warn('Help article could not be loaded:', err);
      if (_helpSlug !== slug || !holder.isConnected) return;
      holder.removeAttribute('aria-busy');
      var p = document.createElement('p');
      p.className = 'help-note';
      p.textContent = 'The article could not be loaded.';
      holder.replaceChildren(p);
    });
}

/* Only the tags and attributes a help article uses are kept; anything
   else (scripts, frames, SVG, forms, on* handlers, styles) is dropped. */
/** @type {Record<string, number>} */
export const HELP_TAGS = {
  ARTICLE: 1,
  SECTION: 1,
  DIV: 1,
  SPAN: 1,
  P: 1,
  H1: 1,
  H2: 1,
  H3: 1,
  H4: 1,
  OL: 1,
  UL: 1,
  LI: 1,
  STRONG: 1,
  B: 1,
  EM: 1,
  I: 1,
  CODE: 1,
  KBD: 1,
  BR: 1,
  HR: 1,
  A: 1,
  IMG: 1,
  FIGURE: 1,
  FIGCAPTION: 1,
  BLOCKQUOTE: 1,
  TABLE: 1,
  THEAD: 1,
  TBODY: 1,
  TR: 1,
  TH: 1,
  TD: 1,
  VIDEO: 1,
  SOURCE: 1,
};
/** @type {Record<string, number>} */
export const HELP_ATTRS = {
  class: 1,
  id: 1,
  href: 1,
  src: 1,
  alt: 1,
  title: 1,
  width: 1,
  height: 1,
  colspan: 1,
  rowspan: 1,
  controls: 1,
  poster: 1,
  loading: 1,
  type: 1,
};
export function _helpCleanUrl(/** @type {string} */ value) {
  var url;
  try {
    url = new URL(value, location.origin + '/help/');
  } catch (e) {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'mailto:') return null;
  return url.origin === location.origin ? url.pathname + url.search + url.hash : url.href;
}
export function _helpCleanFragment(/** @type {string} */ html) {
  var doc = new DOMParser().parseFromString(String(html), 'text/html');
  (function clean(parent) {
    Array.prototype.slice.call(parent.children).forEach(function (el) {
      if (!HELP_TAGS[el.tagName]) {
        el.remove();
        return;
      }
      Array.prototype.slice.call(el.attributes).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        if (!HELP_ATTRS[name]) {
          el.removeAttribute(attr.name);
        } else if (name === 'href' || name === 'src' || name === 'poster') {
          var url = _helpCleanUrl(attr.value);
          if (url === null) el.removeAttribute(attr.name);
          else el.setAttribute(attr.name, url);
        }
      });
      if (el.tagName === 'A' && el.getAttribute('href')) {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener');
      }
      clean(el);
    });
  })(doc.body);
  return Array.prototype.slice
    .call(doc.body.childNodes)
    .filter(function (n) {
      return n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim());
    })
    .map(function (n) {
      return document.importNode(n, true);
    });
}

// html-safe: the icons and labels are fixed markup.
export function _helpPanelHTML() {
  return `<div class="help-head">
      <div class="help-head-row">
        <h2 class="help-title" id="help-title">Help</h2>
        <button type="button" class="help-close" data-action="closeHelp" aria-label="Close Help" aria-keyshortcuts="Escape">×</button>
      </div>
      <label class="help-search" id="help-search-row">${HELP_SEARCH_SVG}<input type="search" id="help-search" placeholder="Search Help" aria-label="Search Help" autocomplete="off"></label>
    </div>
    <p class="help-sr-only" id="help-status" role="status"></p>
    <div class="help-body" id="help-body"></div>`;
}

/* ── Panel slide motion ───────────────────────────────────────
   The student list and the Help panel slide when the teacher presses their
   button, and the page beside them follows their edge frame by frame, in
   the same motion (styles.css, "Panel motion"). Nothing slides on a page
   draw or in print. Under Reduce Motion the panel fades in or out in place
   instead, so what settles is its opacity, not its margin or width. */
export const PANEL_SLIDE_MS = 240;
export function _panelMotionOK() {
  if (!window.matchMedia) return false;
  return !window.matchMedia('print').matches;
}
/** The property a slide ends on: the one the CSS moves, or opacity when it fades.
 * @param {string} moving */
export function _panelProp(moving) {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'opacity' : moving;
}
// Runs done() once el's transition of prop settles, or after a fallback so
// it never sticks.
export function _panelOnSettled(
  /** @type {UiSettleElement} */ el,
  /** @type {string} */ prop,
  /** @type {() => void} */ done,
) {
  if (el._fvCancel) el._fvCancel(); // a turn-round replaces the earlier end
  let finished = false;
  const cancel = () => {
    finished = true;
    clearTimeout(timer);
    el.removeEventListener('transitionend', onEnd);
    el._fvSettle = el._fvCancel = null;
  };
  const finish = () => {
    if (finished) return;
    cancel();
    done();
  };
  const onEnd = (/** @type {TransitionEvent} */ e) => {
    if (e.target === el && e.propertyName === prop) finish();
  };
  const timer = setTimeout(finish, PANEL_SLIDE_MS + 120);
  el.addEventListener('transitionend', onEnd);
  el._fvSettle = finish;
  el._fvCancel = cancel;
}

/* Slides the panel in (open) or out from where it stands now; then() runs
   once it settles. While it slides the row clips the part past the window. */
export function _helpSlide(
  /** @type {HTMLElement} */ layout,
  /** @type {HTMLElement} */ panel,
  /** @type {boolean} */ open,
  /** @type {(() => void) | null} */ then,
) {
  panel.classList.add('help-sliding');
  layout.classList.add('help-sliding');
  void panel.offsetWidth;
  _panelOnSettled(panel, _panelProp('margin-right'), function () {
    panel.classList.remove('help-sliding');
    layout.classList.remove('help-sliding');
    if (then) then();
  });
  panel.classList.toggle('help-out', !open);
}

/* Draws or removes the panel to match _helpOpen, and refreshes the list
   for the open page. */
/**
 * @param {boolean} [animate]
 */
export function _helpSync(animate) {
  var layout = document.getElementById('page-layout');
  if (!layout || typeof layout.appendChild !== 'function') return;
  var panel = /** @type {UiSettleElement} */ (document.getElementById('help-panel'));
  animate = !!animate && _panelMotionOK();
  if (!_helpOpen) {
    if (!panel || typeof panel.remove !== 'function') return;
    if (!animate) {
      if (panel._fvSettle) panel._fvSettle();
      panel.remove();
      return;
    }
    // Slide shut, the page taking the room as it goes, then leave the page.
    _helpSlide(layout, panel, false, function () {
      if (!_helpOpen) panel.remove();
    });
    return;
  }
  var fresh = !panel;
  if (panel && panel.classList.contains('help-out')) {
    // Opened again mid-slide: turn round from where it is.
    if (animate) _helpSlide(layout, panel, true, null);
    else {
      if (panel._fvSettle) panel._fvSettle();
      panel.classList.remove('help-out');
    }
  }
  if (!panel) {
    panel = document.createElement('aside');
    panel.id = 'help-panel';
    panel.className = animate ? 'help-panel help-out' : 'help-panel'; // out: it slides in from the edge
    panel.setAttribute('aria-labelledby', 'help-title');
    // html-safe: _helpPanelHTML is fixed markup.
    panel.innerHTML = _helpPanelHTML();
    layout.appendChild(panel);
    if (animate) _helpSlide(layout, panel, true, null);
    var input = /** @type {HTMLInputElement} */ (panel.querySelector('#help-search'));
    input.value = _helpQuery;
    input.addEventListener('input', function () {
      _helpQuery = input.value.trim();
      _helpSlug = null;
      _helpRenderBody();
    });
  }
  _helpLoadIndex();
  // An open article stays as it is (scroll and focus too) when the teacher
  // moves to another page to follow its steps.
  if (!_helpSlug || !document.getElementById('help-article')) _helpRenderBody();
}

/**
 * @param {boolean} open
 * @param {boolean} [focusButton]
 * @param {boolean} [animate]
 */
export function setHelpOpen(open, focusButton, animate) {
  _helpOpen = !!open;
  // Help and Class Results share the side of the page: one at a time.
  if (_helpOpen && window.ClassResults && ClassResults.isOpen()) ClassResults.close();
  try {
    localStorage.setItem(HELP_OPEN_KEY, _helpOpen ? '1' : '0');
  } catch (e) {
    /* the choice lasts for this page only */
  }
  document.querySelectorAll('[data-action="toggleHelp"]').forEach(function (btn) {
    btn.classList.toggle('is-open', _helpOpen);
    btn.setAttribute('aria-expanded', _helpOpen ? 'true' : 'false');
  });
  _helpSync(animate);
  if (_helpOpen) {
    var input = document.getElementById('help-search');
    if (input && !_helpSlug) input.focus({ preventScroll: true }); // mid-slide it is past the edge: nothing scrolls to it
  } else if (focusButton) {
    var btn = /** @type {HTMLElement | null} */ (document.querySelector('[data-action="toggleHelp"]'));
    if (btn) btn.focus();
  }
}

export function _helpOpenArticle(/** @type {string} */ slug) {
  _helpSlug = slug;
  _helpRenderBody();
  var back = /** @type {HTMLElement | null} */ (document.querySelector('#help-body .help-back'));
  if (back) back.focus();
}

// A link inside an article to another help article opens it in the panel;
// the video poster, which links to its own article, opens the video (help-video.js).
document.addEventListener('click', function (e) {
  var link =
    /** @type {Element} */ (e.target).closest &&
    /** @type {Element} */ (e.target).closest('#help-article a[href^="/help/"]');
  if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  var href = link.getAttribute('href'); // starts with /help/
  var a = _helpArticle(/** @type {string} */ (href).slice(6).replace(/[?#].*$/, ''));
  if (!a) return;
  e.preventDefault();
  if (link.classList.contains('help-video') && a.video && window.HelpVideo)
    HelpVideo.open(/** @type {{ title: string, video: string }} */ (a), /** @type {HTMLElement} */ (link));
  else _helpOpenArticle(a.slug);
});

/* Escape closes the panel when the focus is in it (or on nothing), and no
   dialog is open over the page. */
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape' || !_helpOpen) return;
  if (document.querySelector('.confirm-overlay, [aria-modal="true"], .tb-demo-menu.open, .tb-user-menu.open')) return;
  var panel = document.getElementById('help-panel');
  var active = document.activeElement;
  var inPanel = panel && active && panel.contains(active);
  var onButton = active && active.matches && active.matches('[data-action="toggleHelp"]');
  if (!inPanel && !onButton && active && active !== document.body) return;
  e.preventDefault();
  setHelpOpen(false, true, true);
});

/* ── Report a Problem ────────────────────────────────────────
   A form from the Help panel, the account menu, and the help site
   (/dashboard?report=1). The teacher describes the problem; the form shows
   what goes with it, the page's name, the build and the browser, and never
   student data. Send goes through the outbox (submitSupportReport in
   shared/data.js). Demo Mode has no account to send from: Copy Text copies
   the report instead. */

/* The browser and system, in words: "Chrome 131 on macOS". */
export function reportBrowserText(/** @type {string | null | undefined} */ ua) {
  ua = String(ua || '');
  var name = 'Browser';
  var m;
  if ((m = ua.match(/Edg\/(\d+)/))) name = 'Edge ' + m[1];
  else if ((m = ua.match(/Firefox\/(\d+)/))) name = 'Firefox ' + m[1];
  else if ((m = ua.match(/(?:Chrome|CriOS)\/(\d+)/))) name = 'Chrome ' + m[1];
  else if ((m = ua.match(/Version\/(\d+)[.\d]* .*Safari/))) name = 'Safari ' + m[1];
  var os = '';
  if (/iPad/.test(ua)) os = 'iPadOS';
  else if (/iPhone/.test(ua)) os = 'iOS';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Linux/.test(ua)) os = 'Linux';
  return os ? name + ' on ' + os : name;
}

/* This deploy's build: the service worker's cache is named after the commit
   Netlify built (scripts/build.sh). */
export function _reportBuildId() {
  if (!window.caches || typeof caches.keys !== 'function') return Promise.resolve('');
  return caches
    .keys()
    .then(function (keys) {
      // While a new deploy installs there are two; the newest is last.
      var ours = keys.filter(function (x) {
        return /^fullvision-/.test(x);
      });
      var k = ours[ours.length - 1];
      return k ? k.replace(/^fullvision-/, '') : '';
    })
    .catch(function () {
      return '';
    });
}

export function _reportAttachedText(/** @type {string} */ page, /** @type {string | null | undefined} */ build) {
  return ['Page: ' + page, 'FullVision' + (build ? ' ' + build : ''), reportBrowserText(navigator.userAgent)].join(
    ' · ',
  );
}

/**
 * @param {{ page?: string }} [opts]
 */
export function openReportProblem(opts) {
  opts = opts || {};
  if (document.getElementById('report-problem')) return;
  // Close the menus it can be opened from.
  document.querySelectorAll('.tb-user-menu.open').forEach(function (m) {
    m.classList.remove('open');
    var b = m.querySelector('.tb-user-btn');
    if (b) b.setAttribute('aria-expanded', 'false');
  });
  var page = opts.page || _helpPage().name;
  var build = '';
  var demo = typeof isDemoMode === 'function' && isDemoMode();
  var trigger = /** @type {HTMLElement | null} */ (document.activeElement);
  // From the account menu, which closes: the focus goes back to its button.
  var menu = trigger && trigger.closest && trigger.closest('.tb-user-menu');
  if (menu) trigger = /** @type {HTMLElement | null} */ (menu.querySelector('.tb-user-btn'));
  var overlay = document.createElement('div');
  overlay.className = 'confirm-overlay cm-help-overlay';
  overlay.id = 'report-problem';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'report-problem-title');
  // html-safe: the page name is escaped; the rest is fixed markup.
  overlay.innerHTML =
    '<div class="cm-help-card report-card">' +
    '<div class="cm-help-head">' +
    '<h2 class="cm-help-title" id="report-problem-title">Report a Problem</h2>' +
    '<button type="button" class="cm-help-close" data-report="close" aria-label="Close">×</button>' +
    '</div>' +
    '<div class="report-body" id="report-body">' +
    '<label class="report-label" for="report-message">Describe the Problem</label>' +
    '<textarea class="report-message" id="report-message" rows="6" maxlength="5000" aria-describedby="report-hint"></textarea>' +
    '<p class="report-hint" id="report-hint">Do not include student names.</p>' +
    '<p class="report-attached" id="report-attached">' +
    esc(_reportAttachedText(page, build)) +
    '</p>' +
    '<div class="report-actions">' +
    (demo
      ? '<p class="report-demo-note">Reports are sent from a signed-in account.</p>' +
        '<button type="button" class="btn btn-ghost" data-report="cancel">Cancel</button>' +
        '<button type="button" class="btn btn-primary" data-report="copy">Copy Text</button>'
      : '<span class="report-spacer"></span>' +
        '<button type="button" class="btn btn-ghost" data-report="cancel">Cancel</button>' +
        '<button type="button" class="btn btn-primary" data-report="send" disabled>Send</button>') +
    '</div></div></div>';
  document.body.appendChild(overlay);
  var text = /** @type {HTMLInputElement} */ (overlay.querySelector('#report-message'));
  var attached = /** @type {HTMLElement} */ (overlay.querySelector('#report-attached'));
  var send = /** @type {HTMLButtonElement | null} */ (overlay.querySelector('[data-report="send"]'));
  _reportBuildId().then(function (id) {
    build = id;
    if (attached.isConnected) attached.textContent = _reportAttachedText(page, build);
  });
  function close() {
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    try {
      if (trigger && typeof trigger.focus === 'function') trigger.focus();
    } catch (e) {
      /* the trigger may be gone */
    }
  }
  function focusables() {
    return Array.prototype.filter.call(overlay.querySelectorAll('button, textarea'), function (el) {
      return !el.disabled;
    });
  }
  function onKey(/** @type {KeyboardEvent} */ e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') {
      var f = focusables();
      var i = f.indexOf(document.activeElement);
      if (i < 0) {
        e.preventDefault();
        f[0].focus();
      } else if (e.shiftKey && i === 0) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && i === f.length - 1) {
        e.preventDefault();
        f[0].focus();
      }
    }
  }
  function done(/** @type {string} */ message) {
    var body = /** @type {HTMLElement} */ (overlay.querySelector('#report-body'));
    // html-safe: message is one of two fixed sentences.
    body.innerHTML =
      '<p class="report-done" role="status">' +
      message +
      '</p><div class="report-actions"><span class="report-spacer"></span>' +
      '<button type="button" class="btn btn-primary" data-report="close">Done</button></div>';
    /** @type {HTMLElement} */ (body.querySelector('[data-report="close"]')).focus();
  }
  if (send) {
    text.addEventListener('input', function () {
      /** @type {HTMLButtonElement} */ (send).disabled = !text.value.trim();
    });
  }
  overlay.addEventListener('click', function (e) {
    // A click beside the form closes it only when nothing has been typed.
    if (e.target === overlay) {
      if (!text.isConnected || !text.value.trim()) close();
      return;
    }
    var b = /** @type {HTMLButtonElement} */ (/** @type {Element} */ (e.target).closest('[data-report]'));
    if (!b) return;
    var act = b.getAttribute('data-report');
    if (act === 'close' || act === 'cancel') close();
    else if (act === 'send') {
      var message = text.value.trim();
      if (!message || b.disabled) return;
      b.disabled = true;
      b.textContent = 'Sending';
      var sent = window.submitSupportReport({
        page: page,
        message: message,
        browser: reportBrowserText(navigator.userAgent),
        appVersion: build,
      });
      // Sent once the server has it. A write that has to wait (offline, or
      // the server is slow) stays in the outbox and is sent later; the sync
      // dot shows it until then.
      var waited = new Promise(function (resolve) {
        setTimeout(function () {
          resolve(null);
        }, 8000);
      });
      Promise.race([Promise.resolve(sent), waited]).then(function (res) {
        if (!overlay.isConnected) return;
        done(
          res && !res.error
            ? 'The report has been sent.'
            : 'The report is saved on this device and will be sent when the connection allows.',
        );
      });
    } else if (act === 'copy') {
      var copy = (text.value.trim() ? text.value.trim() + '\n\n' : '') + _reportAttachedText(page, build);
      copyTextToClipboard(copy).then(function (ok) {
        if (!ok) return;
        b.textContent = 'Copied';
        setTimeout(function () {
          if (b.isConnected) b.textContent = 'Copy Text';
        }, 1500);
      });
    }
  });
  document.addEventListener('keydown', onKey, true);
  text.focus();
}
window.openReportProblem = openReportProblem;

/* The help site's Report a Problem links to /dashboard?report=1: the form
   opens once, with Page "Help site", and the address drops the parameter. */
export let _reportFromUrlDone = false;
export function _reportFromUrl() {
  if (_reportFromUrlDone) return;
  var params = new URLSearchParams((location && location.search) || '');
  if (params.get('report') !== '1') return;
  _reportFromUrlDone = true;
  params.delete('report');
  var q = params.toString();
  var url = location.pathname + (q ? '?' + q : '');
  // Through the router, so it knows the address it is on.
  if (window.Router && typeof Router.setUrl === 'function') Router.setUrl(url);
  else history.replaceState(history.state, '', url + location.hash);
  openReportProblem({ page: 'Help site' });
}

/* ── Keyboard Shortcuts sheet ─────────────────────────────────
   Every shortcut in KEYBOARD_SHORTCUTS (shared/constants.js), grouped by
   where it works, in the Where These Appear modal's chrome. Opens from the
   Help panel and from ? when no field has the focus. */
/** @typedef {Navigator & { userAgentData: { platform: string } }} UiNavigatorUAData */
export function _isMacKeyboard() {
  // prettier-ignore
  var p = (/** @type {UiNavigatorUAData} */ (navigator).userAgentData && /** @type {UiNavigatorUAData} */ (navigator).userAgentData.platform) || navigator.platform || navigator.userAgent;
  return /mac|iphone|ipad/i.test(p || '');
}

/* The key names to show for one aria-keyshortcuts value: the ⌘ form on a
   Mac, the Ctrl form elsewhere. */
export function shortcutKeys(/** @type {string} */ value, /** @type {boolean} */ mac) {
  var alts = String(value).split(' ').filter(Boolean);
  var pick =
    alts.find(function (a) {
      return mac ? a.indexOf('Meta') >= 0 : a.indexOf('Meta') < 0;
    }) || alts[0];
  var names = /** @type {Record<string, string>} */ ({ Control: 'Ctrl', Meta: '⌘', Escape: 'Esc' });
  return pick.split('+').map(function (k) {
    return names[k] || k;
  });
}

// html-safe: every label comes from KEYBOARD_SHORTCUTS and is escaped.
export function _shortcutsBodyHTML(/** @type {boolean} */ mac) {
  /** @type {{ context: string, rows: (typeof KEYBOARD_SHORTCUTS)[number][] }[]} */
  var groups = [];
  KEYBOARD_SHORTCUTS.forEach(function (s) {
    var g = groups.find(function (x) {
      return x.context === s.context;
    });
    if (!g) groups.push((g = { context: s.context, rows: [] }));
    g.rows.push(s);
  });
  return groups
    .map(function (g) {
      return (
        '<section class="kbd-group"><h3 class="kbd-group-title">' +
        esc(g.context) +
        '</h3><dl class="kbd-list">' +
        g.rows
          .map(function (s) {
            return (
              '<div class="kbd-row"><dt>' +
              esc(s.action) +
              '</dt><dd>' +
              shortcutKeys(s.keys, mac)
                .map(function (k) {
                  return '<kbd>' + esc(k) + '</kbd>';
                })
                .join('<span class="kbd-plus" aria-hidden="true">+</span>') +
              '</dd></div>'
            );
          })
          .join('') +
        '</dl></section>'
      );
    })
    .join('');
}

export function openKeyboardShortcuts() {
  if (document.getElementById('kbd-sheet')) return;
  var trigger = /** @type {HTMLElement | null} */ (document.activeElement);
  var overlay = document.createElement('div');
  overlay.className = 'confirm-overlay cm-help-overlay';
  overlay.id = 'kbd-sheet';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'kbd-sheet-title');
  // html-safe: _shortcutsBodyHTML escapes every label; the rest is fixed markup.
  overlay.innerHTML =
    '<div class="cm-help-card kbd-card">' +
    '<div class="cm-help-head">' +
    '<h2 class="cm-help-title" id="kbd-sheet-title">Keyboard Shortcuts</h2>' +
    '<button type="button" class="cm-help-close" aria-label="Close">×</button>' +
    '</div>' +
    '<div class="kbd-body">' +
    _shortcutsBodyHTML(_isMacKeyboard()) +
    '</div></div>';
  document.body.appendChild(overlay);
  var closeBtn = /** @type {HTMLElement} */ (overlay.querySelector('.cm-help-close'));
  function close() {
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    try {
      if (trigger && typeof trigger.focus === 'function') trigger.focus();
    } catch (e) {
      /* the trigger may be gone */
    }
  }
  function onKey(/** @type {KeyboardEvent} */ e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') {
      // The close button is the only control: the focus stays on it.
      e.preventDefault();
      closeBtn.focus();
    }
  }
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) close();
  });
  document.addEventListener('keydown', onKey, true);
  closeBtn.focus();
}

// ? opens the sheet when no field has the focus and nothing is open over the page.
document.addEventListener('keydown', function (e) {
  if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  var t = document.activeElement;
  if (
    t &&
    t.closest &&
    t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]')
  )
    return;
  if (document.querySelector('.confirm-overlay, [aria-modal="true"]')) return;
  e.preventDefault();
  openKeyboardShortcuts();
});

/**
 * @param {string} activePage
 * @param {string} [rightHTML]
 */
// html-safe: TB_PAGES, OFFLINE_BANNER_COPY, the icons and AppBadgeTeacher.row are fixed; router.js passes no rightHTML.
export function renderDock(activePage, rightHTML) {
  _ensureSyncStatusUI();
  // The router draws the dock on every route change; the Help panel then
  // shows the new page's articles.
  setTimeout(function () {
    _helpSync();
    _reportFromUrl();
  }, 0);
  const ap = activePage === 'student' ? 'dashboard' : activePage;
  const seg = TB_PAGES.filter(p => !p.flag || (window.BuildFlags && window.BuildFlags.on(p.flag)))
    .map(
      p =>
        `<a role="link" tabindex="0" data-href="${p.href}" class="seg-btn tb-seg-link${p.id === ap ? ' tb-seg-active" aria-current="page' : ''}">${p.label}</a>`,
    )
    .join('');

  // Reset Demo deletes every class before reseeding, so it exists only in
  // Demo Mode, never for a signed-in teacher.
  const resetDemo =
    typeof isDemoMode === 'function' && isDemoMode()
      ? '<button class="tb-user-signout" data-action="resetDemoData">Reset Demo Data</button>'
      : '';
  const userMenu = `<div class="tb-user-menu">
    <button class="tb-user-btn" data-action="toggleUserMenu" title="Account" aria-label="Account menu" aria-expanded="false" aria-haspopup="true">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5" r="3"/><path d="M2 14c0-3 2.5-5 6-5s6 2 6 5"/></svg>
      <span class="tb-user-name" id="tb-user-name"></span>
    </button>
    <div class="tb-user-dropdown">
      <button class="tb-user-item tb-user-help" data-action="openHelpFromMenu">Help</button><button class="tb-user-item" data-action="openReportProblem">Report a Problem</button><button class="tb-user-item" data-action="exportAllData">Download All My Data</button>${window.AppBadgeTeacher ? AppBadgeTeacher.row('desktop') : ''}${resetDemo}<button class="tb-user-signout" data-action="signOut">Sign Out</button>
    </div>
  </div>`;

  return `<div class="offline-banner" id="offline-banner" role="status" aria-live="polite" hidden>${OFFLINE_BANNER_COPY}</div>
  <nav id="app-dock" role="navigation" aria-label="Main navigation">
    <div class="tb-group tb-left">
      <button class="tb-btn" data-action="toggleSidebar" title="Toggle Sidebar" aria-label="Toggle Sidebar">${TB_SIDEBAR_SVG}</button>${demoPillHTML()}
    </div>
    <div class="tb-group tb-center">
      <div class="seg tb-seg">${seg}</div>
    </div>
    <div class="tb-group tb-right">${rightHTML || ''}<div class="tb-sync" role="status" aria-label="Sync status" data-action="retry-sync-dot"><div class="tb-sync-dot idle" id="sync-indicator-dot" title="All changes saved" aria-label="All changes saved"></div></div>${helpButtonHTML()}${userMenu}</div>
  </nav>`;
}

export function _getQueueStats() {
  if (!window.v2Queue || typeof window.v2Queue.stats !== 'function') {
    return {
      queued: 0,
      deadLettered: 0,
      signedOut: false,
      lastFlushAt: null,
      online: navigator.onLine !== false,
      flushing: false,
    };
  }
  var stats = window.v2Queue.stats() || {};
  return {
    queued: Number(stats.queued || 0),
    deadLettered: Number(stats.deadLettered || 0),
    signedOut: !!stats.signedOut,
    lastFlushAt: stats.lastFlushAt || null,
    online: stats.online !== false,
    flushing: !!stats.flushing,
  };
}

// Sync shows only as the dot: no count, popover or list of failed writes
// (Oct 2026). Teachers found the number confusing; the dot's colour and
// tooltip say all they need, and the tooltip carries no count either.
export function refreshSyncStatusUI() {
  var stats = _getQueueStats();
  var banner = document.getElementById('offline-banner');
  var body = document.body;

  if (banner) {
    banner.hidden = !!stats.online;
  }
  if (body && body.classList && typeof body.classList.toggle === 'function') {
    body.classList.toggle('offline-active', !stats.online);
  }

  // The dot is drawn in one place (shared/data.js getSyncDotState), so the
  // phone and desktop agree and two painters can't contradict each other.
  if (typeof _updateSyncIndicator === 'function') _updateSyncIndicator();
}

export function _ensureSyncStatusUI() {
  if (_syncUIBound) return;
  _syncUIBound = true;
  if (window.v2Queue && typeof window.v2Queue.subscribe === 'function') {
    _syncUIUnsubscribe = window.v2Queue.subscribe(function () {
      refreshSyncStatusUI();
    });
  }
  window.addEventListener('online', refreshSyncStatusUI);
  window.addEventListener('offline', refreshSyncStatusUI);
}

export async function retrySyncQueue() {
  var q =
    /** @type {typeof window.v2Queue & { flush?: () => Promise<{ succeeded: number } | undefined>, resume?: () => Promise<{ succeeded: number } | undefined> }} */ (
      window.v2Queue
    );
  if (!q || typeof q.flush !== 'function') return;
  // resume() also lifts a pause left by an expired session.
  var result = typeof q.resume === 'function' ? await q.resume() : await q.flush();
  refreshSyncStatusUI();
  if (typeof showSyncToast === 'function') {
    if (result && result.succeeded > 0) showSyncToast('Queued changes synced.', 'success');
  }
}

export function _getLocalStorageKeys() {
  if (!localStorage) return [];
  if (typeof localStorage.length === 'number' && typeof localStorage.key === 'function') {
    var keys = [];
    for (var i = 0; i < localStorage.length; i++) {
      keys.push(localStorage.key(i));
    }
    return keys.filter(Boolean);
  }
  if (localStorage._store) return Object.keys(localStorage._store);
  return Object.keys(localStorage).filter(function (key) {
    return typeof localStorage[key] !== 'function';
  });
}

export function _getStoredAuthEmail() {
  var keys = _getLocalStorageKeys();
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    if (!/^sb-.*-auth-token$/.test(key || '')) continue;
    try {
      var parsed = JSON.parse(localStorage.getItem(/** @type {string} */ (key)) || 'null') || {};
      var email =
        (parsed.user && parsed.user.email) ||
        (parsed.currentSession && parsed.currentSession.user && parsed.currentSession.user.email) ||
        (parsed.session && parsed.session.user && parsed.session.user.email) ||
        '';
      if (email) return email;
    } catch (e) {
      /* ignore malformed auth cache */
    }
  }
  return '';
}

export function _clearSessionExpiredState() {
  _sessionExpiredRetries = {};
  _sessionExpiredCopyDraft = null;
  _sessionExpiredModalOpen = false;
}

export function _copySessionExpiredDraft() {
  if (!_sessionExpiredCopyDraft) return Promise.resolve(false);
  var text = (_sessionExpiredCopyDraft() || '').trim();
  if (!text) return Promise.resolve(false);
  return copyTextToClipboard(text);
}

export function _showSessionExpiredDraftToast() {
  dismissSyncToast();
  var toast = document.createElement('div');
  toast.className = 'sync-toast error';
  toast.id = 'sync-toast';
  toast.setAttribute('role', 'alert');
  toast.setAttribute('aria-live', 'assertive');
  toast.innerHTML =
    '<span>Session expired. Copy your draft before it is lost.</span><button class="sync-toast-btn" data-action="copy-session-draft">Copy Draft</button>';
  document.body.appendChild(toast);
}

/**
 * @param {UiSessionRetryOpts} [opts]
 */
export function queueSessionExpiredRetry(opts) {
  opts = opts || {};
  if (typeof opts.retry !== 'function') return;
  var key = opts.key || 'default';
  _sessionExpiredRetries[key] = opts.retry;
  if (typeof opts.getDraftText === 'function') {
    _sessionExpiredCopyDraft = opts.getDraftText;
  }
  if (_sessionExpiredModalOpen) return;
  _sessionExpiredModalOpen = true;

  var email = opts.email || _getStoredAuthEmail();
  var overlay = document.createElement('div');
  overlay.className = 'modal-overlay open';
  overlay.id = 'session-expired-modal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'session-expired-title');
  overlay.innerHTML = `<div class="modal-box session-expired-modal">
    <div class="confirm-title" id="session-expired-title">Session Expired</div>
    <div class="confirm-message">Enter your password to keep working without losing this draft.</div>
    <div class="confirm-form">
      <label class="confirm-field">
        <span class="confirm-label">Email</span>
        <input class="confirm-input" id="session-expired-email" type="email" value="${esc(email)}" autocomplete="email">
      </label>
      <label class="confirm-field">
        <span class="confirm-label">Password</span>
        <input class="confirm-input" id="session-expired-password" type="password" autocomplete="current-password" placeholder="Current password">
      </label>
    </div>
    <div class="session-expired-note">Your draft stays on screen while you reconnect.</div>
    <div class="confirm-error" id="session-expired-error" aria-live="polite"></div>
    <div class="session-expired-actions">
      <button class="confirm-cancel" id="session-expired-cancel">Not now</button>
      <button class="confirm-ok primary" id="session-expired-submit">Continue</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);

  var emailInput = /** @type {HTMLInputElement} */ (overlay.querySelector('#session-expired-email'));
  var passwordInput = /** @type {HTMLInputElement} */ (overlay.querySelector('#session-expired-password'));
  var errorEl = /** @type {HTMLElement} */ (overlay.querySelector('#session-expired-error'));
  var cancelBtn = /** @type {HTMLButtonElement} */ (overlay.querySelector('#session-expired-cancel'));
  var submitBtn = /** @type {HTMLButtonElement} */ (overlay.querySelector('#session-expired-submit'));

  function closeModal(/** @type {boolean} */ showDraftToast) {
    overlay.remove();
    _sessionExpiredModalOpen = false;
    if (showDraftToast) _showSessionExpiredDraftToast();
  }

  cancelBtn.onclick = function () {
    _sessionExpiredRetries = {};
    closeModal(true);
  };

  overlay.addEventListener('click', function (evt) {
    if (evt.target === overlay) {
      _sessionExpiredRetries = {};
      closeModal(true);
    }
  });

  submitBtn.onclick = async function () {
    errorEl.textContent = '';
    submitBtn.disabled = true;
    cancelBtn.disabled = true;
    try {
      await signIn(emailInput.value.trim(), passwordInput.value);
      var retryKeys = Object.keys(_sessionExpiredRetries);
      for (var i = 0; i < retryKeys.length; i++) {
        var res = /** @type {{ error?: { sourceError?: unknown } } | null | undefined} */ (
          await _sessionExpiredRetries[retryKeys[i]]()
        );
        if (res && res.error) throw res.error.sourceError || res.error;
      }
      _clearSessionExpiredState();
      overlay.remove();
      if (typeof showSyncToast === 'function') {
        showSyncToast('Session restored. Draft saved.', 'success');
      }
    } catch (err) {
      errorEl.textContent = /** @type {string} */ (
        (err && /** @type {Error} */ (err).message) || 'Could not restore your session.'
      );
      submitBtn.disabled = false;
      cancelBtn.disabled = false;
    }
  };

  passwordInput.focus();
}

/* ── Populate user display name in dock ────────────────────── */
export function _populateDockUser() {
  const el = document.getElementById('tb-user-name');
  if (!el || typeof getSupabase !== 'function') return;
  const sb = getSupabase();
  if (!sb) return;
  sb.auth
    .getSession()
    .then(({ data: { session } }) => {
      if (!session) return;
      const user = /** @type {{ user: { user_metadata?: { display_name?: string }, email?: string } }} */ (
        /** @type {unknown} */ (session)
      ).user;
      const name = user.user_metadata?.display_name || user.email?.split('@')[0] || 'User';
      el.textContent = name;
    })
    .catch(err => {
      console.warn('Could not load user session for dock:', err);
      el.textContent = 'User';
    });
}
// Run after DOM renders (next tick)
setTimeout(_populateDockUser, 0);

/* ── Prefetch (disabled in SPA — all modules already loaded) ── */

// Close user dropdown on click outside
document.addEventListener('click', function (e) {
  const menu = document.querySelector('.tb-user-menu');
  if (menu && !menu.contains(/** @type {Node} */ (e.target))) {
    menu.classList.remove('open');
    const button = menu.querySelector('.tb-user-btn');
    if (button) button.setAttribute('aria-expanded', 'false');
  }
});
// Escape closes it too, and puts the focus back on the account button.
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  const menu = document.querySelector('.tb-user-menu.open');
  if (!menu) return;
  menu.classList.remove('open');
  const button = /** @type {HTMLElement | null} */ (menu.querySelector('.tb-user-btn'));
  if (button) {
    button.setAttribute('aria-expanded', 'false');
    button.focus();
  }
  e.preventDefault();
});

/* ── Shared HTML: Student Header ────────────────────────────── */
/* ── Segmented control (.seg in styles.css) ─────────────────── */
/* The chosen segment carries the ARIA state its role calls for:
   aria-selected on a tab, aria-checked on a radio, aria-pressed on a plain
   button, aria-current on a page link. segAttr() writes it into markup;
   segSelect() moves it to btn within its .seg, along with the .active class
   older selectors still read. */
export function _segStateAttr(/** @type {string | null} */ role, /** @type {string} */ tag) {
  if (role === 'tab') return 'aria-selected';
  if (role === 'radio') return 'aria-checked';
  if (tag === 'A') return 'aria-current';
  return 'aria-pressed';
}
export function segAttr(/** @type {boolean} */ on, /** @type {string} */ role) {
  var name = _segStateAttr(role, '');
  return (role ? ' role="' + role + '"' : '') + ' ' + name + '="' + (on ? 'true' : 'false') + '"';
}
export function segSelect(/** @type {Element | null} */ btn) {
  var seg = /** @type {HTMLElement | null} */ (btn && btn.closest('.seg'));
  if (!seg) return;
  var before = seg.querySelector('.seg-btn.active');
  var fromBox = before && before !== btn ? before.getBoundingClientRect() : null;
  seg.querySelectorAll('.seg-btn').forEach(function (/** @type {Element} */ b) {
    var on = b === btn;
    var name = _segStateAttr(b.getAttribute('role'), b.tagName);
    b.classList.toggle('active', on);
    if (name === 'aria-current') {
      if (on) b.setAttribute(name, 'page');
      else b.removeAttribute(name);
    } else {
      b.setAttribute(name, on ? 'true' : 'false');
    }
  });
  // The pill glides over (shared/seg-glide.js).
  if (fromBox && window.SegGlide) SegGlide.run(seg, fromBox, /** @type {Element} */ (btn).getBoundingClientRect());
}

/* ── Breadcrumb ────────────────────────────────────────────────
   Screens that belong to the dashboard (a student page, Class Settings)
   keep "Dashboard" lit in the top nav and show where they are at the left
   of their toolbar: "Dashboard › Mei Wong". The first part links back.
   parentAction is a data-action for screens that close in place. */
/**
 * @param {string} parentLabel
 * @param {string} parentHref
 * @param {string} currentLabel
 * @param {string} [parentAction]
 */
// html-safe: every argument goes through esc.
export function renderBreadcrumb(parentLabel, parentHref, currentLabel, parentAction) {
  return (
    '<nav class="tb-breadcrumb" aria-label="Breadcrumb"><ol>' +
    '<li><a role="link" tabindex="0" data-href="' +
    esc(parentHref) +
    '"' +
    (parentAction ? ' data-action="' + esc(parentAction) + '"' : '') +
    '>' +
    esc(parentLabel) +
    '</a></li>' +
    '<li><span aria-current="page">' +
    esc(currentLabel) +
    '</span></li>' +
    '</ol></nav>'
  );
}

export const _STU_EMAIL_COPY_ICON =
  '<svg class="stu-email-icon" aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><path d="M8 4V2.7A1.2 1.2 0 0 0 6.8 1.5H2.7A1.2 1.2 0 0 0 1.5 2.7v4.1A1.2 1.2 0 0 0 2.7 8H4"/></svg>';

/**
 * @param {string} cid
 * @param {string} sid
 * @param {{ buttonLabel?: string, buttonHref?: string, buttonSecondary?: boolean }} [opts]
 */
export function renderStudentHeader(cid, sid, opts) {
  opts = opts || {};
  const course = COURSES[cid];
  const students = /** @type {FvStudent[]} */ (getStudents(cid));
  const student = students.find(s => s.id === sid);
  if (!student) return '';

  // The header's work counts cover the work its grade counts (the year so far, or a report's year to date).
  const inTerm = typeof assessmentInYearToDate === 'function';
  const assessments = /** @type {FvAssessment[]} */ (getAssignedAssessments(cid)).filter(
    a => !inTerm || assessmentInYearToDate(cid, a),
  );
  const overall = getOverallProficiency(cid, sid);
  const overallRounded = /** @type {0 | 1 | 2 | 3 | 4} */ (roundLevel(overall));
  const profColor = PROF_COLORS[overallRounded] || PROF_COLORS[0];

  // Missing / Excused / Late work
  const statuses = getAssignmentStatuses(cid);
  const nsAssignments = /** @type {string[]} */ ([]),
    excAssignments = /** @type {string[]} */ ([]),
    lateAssignments = /** @type {string[]} */ ([]);
  assessments.forEach(a => {
    const st = statuses[sid + ':' + a.id];
    if (st === 'NS') nsAssignments.push(/** @type {string} */ (a.title));
    else if (st === 'EXC') excAssignments.push(/** @type {string} */ (a.title));
    else if (st === 'LATE') lateAssignments.push(/** @type {string} */ (a.title));
  });

  // Designations sit beside the name, where they are seen first.
  let tags = '';
  let hasIep = false,
    hasMod = false;
  (student.designations || []).forEach((/** @type {string} */ code) => {
    const d = designationInfo(code);
    if (!d) return;
    tags += `<span class="sh-tag sh-tag-desig${d.level > 0 ? ' low-inc' : ''}" title="${code} \u2014 ${d.name}${d.iep ? ' \u00b7 IEP Required' : ''}${d.modified ? ' \u00b7 Modified Program' : ''}"><strong>${code}</strong> ${d.name}</span>`;
    if (d.iep) hasIep = true;
    if (d.modified) hasMod = true;
  });
  if (hasIep) tags += `<span class="sh-tag sh-tag-iep">IEP</span>`;
  if (hasMod) tags += `<span class="sh-tag sh-tag-mod">Modified</span>`;

  // One line under the name: pronouns, student number (copies on a click),
  // birthday, email (copies on a click; no mailto, Colin 2026-11-05).
  const meta = [];
  if (student.pronouns) meta.push(`<span>${esc(student.pronouns)}</span>`);
  if (student.studentNumber)
    meta.push(
      `<button type="button" class="sh-copy" data-action="copy-student-field" data-copy="${esc(student.studentNumber)}" title="Copy student number" aria-label="Student number ${esc(student.studentNumber)}, copy">${esc(student.studentNumber)}</button>`,
    );
  if (student.dateOfBirth) meta.push(`<span title="Birthday">${formatDate(student.dateOfBirth)}</span>`);
  if (student.email)
    meta.push(
      `<button type="button" class="stu-email-copy" data-action="copy-student-email" data-copy="${esc(student.email)}" title="Copy email address" aria-label="Copy ${esc(student.email)}"><span class="stu-email-text" title="${esc(student.email)}">${esc(student.email)}</span>${_STU_EMAIL_COPY_ICON}<span class="stu-email-copied">Copied</span></button>`,
    );

  let html = `<div class="student-header-top">`;
  html += `<div class="student-avatar-xl" aria-hidden="true">${initials(student)}</div>`;
  html += `<div class="student-identity-text">
    <div class="sh-name-row"><span class="student-name-xl">${esc(displayNameWithLast(student))}</span>${tags}</div>
    ${meta.length ? `<div class="sh-meta">${meta.join('<span class="sh-dot" aria-hidden="true">\u00b7</span>')}</div>` : ''}
  </div>`;
  html += `<div class="sh-spacer"></div>`;

  const work = [
    // Missing is attention, so orange (design rule 3), not a level's red.
    [nsAssignments, 'Missing', '', 'sh-stat-att'],
    [excAssignments, 'Excused', ''],
    [lateAssignments, 'Late', 'var(--score-2)'],
  ].filter(w => w[0].length);
  if (work.length) {
    html += `<div class="sh-stats">`;
    work.forEach(([list, label, color, cls]) => {
      html += `<div class="sh-stat" title="${/** @type {string[]} */ (list).map(t => esc(t)).join('\n')}">
      <div class="sh-stat-val${cls ? ' ' + cls : ''}"${color ? ` style="color:${color}"` : ''}>${list.length}</div>
      <div class="sh-stat-label">${label}</div>
    </div>`;
    });
    html += `</div>`;
  }

  // A Letter class shows only the letter grade; Proficiency only the level;
  // Both shows both (courseGradeMode).
  const letterOnly = courseGradeMode(cid) === 'letter';
  if (!letterOnly) {
    html += `<div class="overall-card" style="--grade-c:${profColor}">
    <span class="overall-val">${levelFigure(overall)}</span>
    <span class="overall-word">${PROF_LABELS[overallRounded] || 'No Evidence'}</span>
  </div>`;
  }
  // A points class with no linked competencies has a % but no proficiency.
  const lg =
    typeof getCourseLetterData === 'function' && courseShowsLetterGrades(course)
      ? getCourseLetterData(cid, student.id)
      : null;
  if (lg && (lg.R != null || overall > 0 || letterOnly)) {
    html += `<div class="letter-card">
      <span class="letter-val">${lg && lg.S ? lg.S : '—'}</span>
      <span class="letter-pct">${lg && lg.R != null ? lg.R + '%' : '—'}</span>
    </div>`;
  }
  if (opts.buttonLabel && opts.buttonHref) {
    // A link to another screen is navigation, so it is secondary unless it is
    // the screen's main action (docs/DECISIONS.md, "Buttons").
    const btnCls = 'page-toggle-btn' + (opts.buttonSecondary ? ' page-toggle-btn--secondary' : '');
    html += `<a class="${btnCls}" role="link" tabindex="0" data-href="${opts.buttonHref}">${esc(opts.buttonLabel)}</a>`;
  }
  html += `</div>`; // end student-header-top
  return html;
}

/* ── Shared HTML: Sidebar ───────────────────────────────────── */
export function _avatarColor(/** @type {string} */ sid) {
  let h = 0;
  for (let i = 0; i < sid.length; i++) h = ((h << 5) - h + sid.charCodeAt(i)) | 0;
  return _AVATAR_COLORS[Math.abs(h) % _AVATAR_COLORS.length];
}

// The roster's order, remembered per class for the teacher (getViewPref).
export const ROSTER_SORTS = [
  ['firstName', 'First Name'],
  ['lastName', 'Last Name'],
  ['gradeLow', 'Grade, Lowest First'],
  ['missing', 'Most Missing Work'],
  ['flagged', 'Flagged First'],
];
export function _rosterSortMode(/** @type {string} */ cid) {
  const mode = getViewPref('gb-roster-sort-' + cid);
  return ROSTER_SORTS.some(o => o[0] === mode) ? mode : 'lastName';
}
export function _rosterSortLabel(/** @type {string} */ mode) {
  return /** @type {string[]} */ (ROSTER_SORTS.find(o => o[0] === mode))[1];
}
// Ties in the other sorts keep last-name order (the sort is stable).
export function _sortedRoster(/** @type {string} */ cid, /** @type {string} */ mode) {
  const byLast = sortStudents(getStudents(cid), 'lastName');
  return mode === 'lastName' ? byLast : sortStudents(byLast, mode, cid);
}

// Which grades show beside each name, remembered per class for the teacher.
// A Proficiency class has no percentage, so it offers Proficiency or None.
export const ROSTER_SHOWS = [
  ['grade', 'Grade'],
  ['percent', 'Percentage'],
  ['both', 'Both'],
  ['none', 'None'],
];
export const ROSTER_SHOWS_PROFICIENCY = [
  ['grade', 'Proficiency'],
  ['none', 'None'],
];
export function _rosterShowOptions(/** @type {string} */ cid) {
  return courseGradeMode(cid) === 'proficiency' ? ROSTER_SHOWS_PROFICIENCY : ROSTER_SHOWS;
}
export function _rosterShowMode(/** @type {string} */ cid) {
  const mode = getViewPref('gb-roster-show-' + cid);
  const opts = _rosterShowOptions(cid);
  return opts.some(o => o[0] === mode) ? mode : opts === ROSTER_SHOWS ? 'both' : 'grade';
}
export function _rosterShowLabel(/** @type {string} */ cid, /** @type {string} */ mode) {
  return /** @type {string[]} */ (_rosterShowOptions(cid).find(o => o[0] === mode))[1];
}
// The Show button beside Sort has room for a short word: % for Percentage.
// "Proficiency" doesn't fit beside "Sort: Last Name", so a Proficiency class
// shows the icon alone, its choice in the button's title.
export function _rosterShowShort(/** @type {string} */ cid, /** @type {string} */ mode) {
  if (_rosterShowOptions(cid) === ROSTER_SHOWS_PROFICIENCY) return '';
  return mode === 'percent' ? '%' : _rosterShowLabel(cid, mode);
}

/* The grades beside the names are the year so far, except on the Reports
   page, where they are the year to date as of the report's end (calc.js,
   Colin 2026-11-03). The roster says so while a report is in view. */
// html-safe: the term label and date go through esc.
export function _sidebarTermNote(/** @type {string} */ cid) {
  var term = typeof getActiveTerm === 'function' ? getActiveTerm(cid) : null;
  if (!term || !term.endsOn) return '';
  var end = typeof formatShortDate === 'function' ? formatShortDate(term.endsOn) : formatDate(term.endsOn);
  var tip =
    'The grades are the year to date as of ' +
    (term.label || 'the report') +
    '’s end: all work dated on or before ' +
    end +
    ', and undated work.';
  return `<div class="sb-term-note" id="sb-term-note" title="${esc(tip)}">Grades to ${esc(end)}</div>`;
}

/**
 * @param {string} cid
 * @param {FvStudent[]} students
 * @param {string | null | undefined} selectedStudentId
 * @param {string | null} [onStudentClick]
 */
// html-safe: names and initials go through esc; ids, the avatar colour and the flag mark are ours.
export function _sidebarRowsHtml(cid, students, selectedStudentId, onStudentClick) {
  const flags = getFlags(cid);
  let html = '';
  students.forEach(s => {
    const href = `/student?id=${s.id}&course=${cid}`;
    const flagged = flags[s.id];
    const avatarBg = _avatarColor(s.id);
    // A row that runs a page function is a button, so the browser shows no
    // link target in its status bar; a row that opens the student is a link.
    const tag = onStudentClick ? 'button' : 'a';
    const clickAttr = onStudentClick
      ? `type="button" data-action="sidebarStudentClick"`
      : `role="link" tabindex="0" data-href="${href}"`;
    html += `<${tag} class="student-row${s.id === selectedStudentId ? ' selected' : ''}" ${clickAttr} data-sid="${s.id}" data-search="${esc((displayName(s) + ' ' + fullName(s)).toLowerCase())}">
      <span class="student-avatar" style="background:${avatarBg}">${esc(initials(s))}</span>
      <span class="student-info">
        <span class="student-row-name">${flagged ? '<span style="color:var(--priority);margin-right:3px">\u2691</span>' : ''}${esc(displayName(s))}</span>
      </span>
      <span class="student-row-grades" data-prof-sid="${s.id}"></span>
    </${tag}>`;
  });
  return html;
}

// html-safe: every option and label comes from the fixed ROSTER_SORTS / ROSTER_SHOWS lists.
export function _rosterMenuHtml(
  /** @type {string[][]} */ options,
  /** @type {string} */ mode,
  /** @type {string} */ key,
) {
  return options
    .map(
      ([m, label]) =>
        `<button type="button" role="menuitemradio" aria-checked="${m === mode}" class="sb-sort-item${m === mode ? ' is-on' : ''}" data-${key}="${m}">${label}</button>`,
    )
    .join('');
}
export function _rosterSortMenuHtml(/** @type {string} */ mode) {
  return _rosterMenuHtml(ROSTER_SORTS, mode, 'sort');
}
export function _rosterShowMenuHtml(/** @type {string} */ cid, /** @type {string} */ mode) {
  return _rosterMenuHtml(_rosterShowOptions(cid), mode, 'show');
}

/** @type {string | null} */
export let _sidebarCid = null;
/**
 * @param {string} activeCourse
 * @param {string | null} [selectedStudentId]
 * @param {string | null} [onStudentClick]
 */
// html-safe: course names are escaped; labels come from the fixed roster lists; rows come from _sidebarRowsHtml.
export function renderSidebar(activeCourse, selectedStudentId, onStudentClick) {
  _sidebarClickFnName = onStudentClick || null;
  const cid = activeCourse;
  _sidebarCid = cid;
  const mode = _rosterSortMode(cid);
  const students = _sortedRoster(cid, mode);
  const show = _rosterShowMode(cid);

  let html = `<aside id="gb-sidebar" aria-label="Student roster">
    <div id="gb-sidebar-top">
      <select id="gb-course-select" class="class-picker" data-action="sidebarSwitchCourse" aria-label="Select course">
        ${
          /** @type {FvCourse[]} */ (getPickerCourses(cid))
            .map(c => `<option value="${c.id}"${c.id === cid ? ' selected' : ''}>${esc(c.name)}</option>`)
            .join('')
        }
      </select>
      <div class="sb-search-row">
        <input id="gb-roster-search" type="text" placeholder="Search..." aria-label="Search students">
      </div>
      <div class="sb-sort">
        <button type="button" class="sb-sort-btn" id="sb-sort-btn" aria-haspopup="menu" aria-expanded="false">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 1.5v9M1.5 8.5l2 2 2-2M8.5 10.5v-9M6.5 3.5l2-2 2 2"/></svg>
          <span>Sort: <span id="sb-sort-label">${_rosterSortLabel(mode)}</span></span>
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4l2.5 2.5L7.5 4"/></svg>
        </button>
        <div class="sb-sort-menu" id="sb-sort-menu" role="menu" aria-label="Sort students" hidden>${_rosterSortMenuHtml(mode)}</div>
        <button type="button" class="sb-sort-btn" id="sb-show-btn" aria-haspopup="menu" aria-expanded="false" title="Show: ${_rosterShowLabel(cid, show)}" aria-label="Show: ${_rosterShowLabel(cid, show)}">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 6s1.8-3.5 5-3.5S11 6 11 6 9.2 9.5 6 9.5 1 6 1 6z"/><circle cx="6" cy="6" r="1.5"/></svg>
          <span id="sb-show-label">${_rosterShowShort(cid, show)}</span>
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4l2.5 2.5L7.5 4"/></svg>
        </button>
        <div class="sb-sort-menu" id="sb-show-menu" role="menu" aria-label="Grades beside each name" hidden>${_rosterShowMenuHtml(cid, show)}</div>
      </div>${_sidebarTermNote(cid)}
    </div>
    <div id="gb-roster-list" role="list">${_sidebarRowsHtml(cid, students, selectedStudentId, onStudentClick)}</div>
  </aside>`;
  // Auto-fill badges after caller mounts this HTML
  setTimeout(function () {
    fillSidebarBadges(cid);
  }, 0);
  return html;
}

// The roster's two menus: Sort and Show.
export const _ROSTER_MENUS = [
  { btn: 'sb-sort-btn', menu: 'sb-sort-menu', key: 'sort', apply: (/** @type {string} */ m) => _applyRosterSort(m) },
  { btn: 'sb-show-btn', menu: 'sb-show-menu', key: 'show', apply: (/** @type {string} */ m) => _applyRosterShow(m) },
];
export function _closeRosterSortMenu() {
  _ROSTER_MENUS.forEach(function (m) {
    const menu = document.getElementById(m.menu);
    const btn = document.getElementById(m.btn);
    if (menu) menu.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  });
}

// Show other grades beside the names, keeping the list as it is.
export function _applyRosterShow(/** @type {string} */ mode) {
  const cid = _sidebarCid;
  if (!cid || !document.getElementById('gb-roster-list')) return;
  saveViewPref('gb-roster-show-' + cid, mode);
  const btn = /** @type {HTMLElement} */ (document.getElementById('sb-show-btn'));
  btn.title = 'Show: ' + _rosterShowLabel(cid, mode);
  btn.setAttribute('aria-label', btn.title);
  /** @type {HTMLElement} */ (document.getElementById('sb-show-label')).textContent = _rosterShowShort(cid, mode);
  /** @type {HTMLElement} */ (document.getElementById('sb-show-menu')).innerHTML = _rosterShowMenuHtml(cid, mode);
  fillSidebarBadges(cid);
}

// Redraw only the list, keeping the selected student, the search and any
// page annotations.
export function _applyRosterSort(/** @type {string} */ mode) {
  const cid = _sidebarCid;
  const list = document.getElementById('gb-roster-list');
  if (!cid || !list) return;
  saveViewPref('gb-roster-sort-' + cid, mode);
  const sel = /** @type {HTMLElement | null} */ (list.querySelector('.student-row.selected'));
  list.innerHTML = _sidebarRowsHtml(cid, _sortedRoster(cid, mode), sel ? sel.dataset.sid : null, _sidebarClickFnName);
  /** @type {HTMLElement} */ (document.getElementById('sb-sort-label')).textContent = _rosterSortLabel(mode);
  /** @type {HTMLElement} */ (document.getElementById('sb-sort-menu')).innerHTML = _rosterSortMenuHtml(mode);
  fillSidebarBadges(cid);
  filterRoster();
}

document.addEventListener('click', function (e) {
  if (!(/** @type {Element} */ (e.target).closest)) return;
  for (const m of _ROSTER_MENUS) {
    const btn = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('#' + m.btn));
    if (btn) {
      const menu = /** @type {HTMLElement} */ (document.getElementById(m.menu));
      const open = menu.hidden;
      _closeRosterSortMenu();
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (open) /** @type {HTMLElement} */ (menu.querySelector('.is-on') || menu.firstElementChild).focus();
      return;
    }
    const item = /** @type {HTMLElement | null} */ (
      /** @type {Element} */ (e.target).closest('#' + m.menu + ' [data-' + m.key + ']')
    );
    if (item) {
      _closeRosterSortMenu();
      m.apply(/** @type {string} */ (item.dataset[m.key]));
      /** @type {HTMLElement} */ (document.getElementById(m.btn)).focus();
      return;
    }
  }
  if (!(/** @type {Element} */ (e.target).closest('.sb-sort-menu'))) _closeRosterSortMenu();
});
document.addEventListener(
  'keydown',
  function (e) {
    const m = _ROSTER_MENUS.find(x => {
      const el = document.getElementById(x.menu);
      return el && !el.hidden;
    });
    if (!m) return;
    const menu = /** @type {HTMLElement} */ (document.getElementById(m.menu));
    if (e.key === 'Escape') {
      _closeRosterSortMenu();
      /** @type {HTMLElement} */ (document.getElementById(m.btn)).focus();
      e.stopPropagation();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = /** @type {HTMLElement[]} */ ([...menu.querySelectorAll('[data-' + m.key + ']')]);
      const i = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
      items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
      e.preventDefault();
      e.stopPropagation();
    }
  },
  true,
);

/* The grade beside each name, as the class is set to grade
   (studentRosterBadges): proficiency code (EXT, PRF, DEV, EMG, IE), letter
   and %, or both. */
// html-safe: colours come from PROF_COLORS / PROF_TINT; title and text go through esc.
export function _sidebarGradeBadge(/** @type {GradeBadge} */ part) {
  // IE has no level colour; the level-0 grey (#bbb) is too faint to read as text.
  var color = part.level
    ? PROF_COLORS[/** @type {0 | 1 | 2 | 3 | 4} */ (part.level)] || PROF_COLORS[0]
    : 'var(--text-2)';
  var tint = PROF_TINT[/** @type {0 | 1 | 2 | 3 | 4} */ (part.level)] || 'transparent';
  var title = part.title ? ` title="${esc(part.title)}"` : '';
  return `<span class="student-row-prof" style="color:${color};background:${tint}"${title}>${esc(part.text)}</span>`;
}

/* What each proficiency code beside a name means, for its tooltip. IE is
   BC's Insufficient Evidence: nothing scored yet. (No key under the roster:
   Colin, Nov 6: teachers know the codes.) */
export const ROSTER_CODE_NAMES = (function () {
  const names = /** @type {Record<string, string>} */ ({});
  /** @type {(0 | 1 | 2 | 3 | 4)[]} */ ([4, 3, 2, 1]).forEach(function (lv) {
    names[PROF_CODES[lv]] = PROF_LABELS[lv];
  });
  names[PROF_CODES[0]] = 'Insufficient Evidence';
  return names;
})();

/* After a score changes: redraw only the grade beside one student (`sid`),
   or beside every student, and leave the names and the roster's scroll as
   they are. Without a roster for this class it rebuilds (refreshSidebar). */
/**
 * @param {string} [sid]
 */
export function refreshSidebarGrades(sid) {
  const cid = getActiveCourse();
  const picker = /** @type {HTMLInputElement | null} */ (document.getElementById('gb-course-select'));
  if (!document.getElementById('gb-roster-list') || !picker || picker.value !== cid) {
    refreshSidebar();
    return;
  }
  if (!sid) {
    fillSidebarBadges(cid);
    return;
  }
  if (_sidebarAnnotator) {
    applySidebarAnnotations();
    return;
  }
  const el = document.querySelector('[data-prof-sid="' + sid + '"]');
  if (el) el.innerHTML = _sidebarBadgesHtml(cid, sid);
}

/* The grades the roster's Show menu asks for. Grade (Proficiency in a
   Proficiency class) is the proficiency code and the letter; Percentage is
   the course %; Both is the grade and the %; None is nothing. */
export function _sidebarBadgesHtml(/** @type {string} */ cid, /** @type {string} */ sid) {
  var show = _rosterShowMode(cid);
  if (show === 'none') return '';
  var badges = studentRosterBadges(cid, sid);
  if (badges.prof && ROSTER_CODE_NAMES[badges.prof.text])
    badges.prof = Object.assign({}, badges.prof, { title: ROSTER_CODE_NAMES[badges.prof.text] });
  var letter = badges.letter;
  if (letter && show !== 'both') {
    letter = Object.assign({}, letter, { text: show === 'percent' ? letter.pct : letter.grade || letter.pct });
  }
  return (
    (badges.prof && show !== 'percent' ? _sidebarGradeBadge(badges.prof) : '') +
    (letter ? _sidebarGradeBadge(letter) : '')
  );
}

/** Fill sidebar grade badges asynchronously after sidebar is mounted. */
export function fillSidebarBadges(/** @type {string} */ cid) {
  requestAnimationFrame(function () {
    if (_sidebarAnnotator) {
      applySidebarAnnotations();
      return;
    }
    document.querySelectorAll('[data-prof-sid]').forEach(function (el) {
      var h = _sidebarBadgesHtml(cid, /** @type {string} */ (el.getAttribute('data-prof-sid'))); // same grade: left, no flash
      if (el.innerHTML !== h) el.innerHTML = h;
    });
  });
}

/* ── Roster annotations ──────────────────────────────────────
   A page may mark the roster for its own job: a line under each name, a
   mark in place of the grade, rows left out, and controls above the list
   (Term Questionnaire: Needs Approval, All · Not Ready; Observations: days). The
   annotator is a function (sid) -> { sub, mark (HTML), hidden }, with an
   optional .top() giving the HTML above the list. Every drawing of the
   sidebar applies it, so a redraw (a score changed, the class switched)
   keeps the marks; null gives the grades back. */
/** @typedef {((sid: string) => { sub?: string, mark?: string, hidden?: boolean } | null | undefined) & { top?: () => string }} UiSidebarAnnotator */
/** @type {UiSidebarAnnotator | null} */
export let _sidebarAnnotator = null;
export function setSidebarAnnotator(/** @type {UiSidebarAnnotator | null | undefined} */ fn) {
  const had = !!_sidebarAnnotator;
  _sidebarAnnotator = fn || null;
  applySidebarAnnotations();
  if (had && !_sidebarAnnotator) fillSidebarBadges(getActiveCourse());
}
export function applySidebarAnnotations() {
  const a = _sidebarAnnotator;
  const top = document.getElementById('gb-sidebar-top');
  let extra = document.getElementById('gb-sidebar-extra');
  if (a && a.top && top) {
    if (!extra) {
      extra = document.createElement('div');
      extra.id = 'gb-sidebar-extra';
      top.appendChild(extra);
    }
    // html-safe: the annotators (report-questionnaire.js and obs-roster.js sync) return fixed buttons with counts.
    extra.innerHTML = a.top();
  } else if (extra) {
    extra.remove();
  }
  /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#gb-roster-list .student-row[data-sid]')).forEach(
    function (row) {
      const n = (a && a(/** @type {string} */ (row.dataset.sid))) || {};
      let sub = row.querySelector('.student-row-note');
      if (n.sub) {
        if (!sub) {
          sub = document.createElement('span');
          sub.className = 'student-row-note';
          /** @type {Element} */ (row.querySelector('.student-info')).appendChild(sub);
        }
        sub.textContent = n.sub;
      } else if (sub) {
        sub.remove();
      }
      const cell = row.querySelector('.student-row-grades');
      // html-safe: the annotators (report-questionnaire.js and obs-roster.js sync) return fixed spans; the days' title is escaped.
      if (cell && a) cell.innerHTML = n.mark || '';
      row.classList.toggle('roster-hidden', !!n.hidden);
    },
  );
}

export function filterRoster() {
  // prettier-ignore
  const q = (/** @type {HTMLInputElement} */ (document.getElementById('gb-roster-search')).value || '').toLowerCase().trim();
  /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.student-row')).forEach(row => {
    // The row shows the preferred name; its search key holds the legal name too.
    const name = row.dataset.search || row.querySelector('.student-row-name')?.textContent?.toLowerCase() || '';
    row.style.display = !q || name.includes(q) ? '' : 'none';
  });
}

/* The CSP blocks inline on* attributes, so the sidebar's class picker and
   roster search are wired here, once, by delegation. */
document.addEventListener('change', function (e) {
  if (!(/** @type {Element} */ (e.target).matches('[data-action="sidebarSwitchCourse"]'))) return;
  if (window._pageSwitchCourse) window._pageSwitchCourse(/** @type {HTMLSelectElement} */ (e.target).value);
});
document.addEventListener('input', function (e) {
  if (/** @type {Element} */ (e.target).id === 'gb-roster-search') filterRoster();
});

/* Up and down arrows step through the student list once the teacher has
   picked a name in it (clicked it, or put the focus on it): the next shown
   name is opened as a click would open it, and takes the focus so the keys
   keep working. With no name selected they only move the focus. A click
   anywhere else gives the arrows back to scrolling. */
export let _rosterActive = false;
document.addEventListener(
  'pointerdown',
  function (e) {
    _rosterActive = !!(
      /** @type {Element} */ (e.target).closest &&
      /** @type {Element} */ (e.target).closest('#gb-roster-list .student-row')
    );
  },
  true,
);
document.addEventListener('keydown', function (e) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const list = document.getElementById('gb-roster-list');
  if (!list || !list.offsetParent) return;
  const inList = list.contains(/** @type {Node} */ (e.target));
  const onPage = e.target === document.body || e.target === document.documentElement;
  if (!inList && !(onPage && _rosterActive)) return;
  const rows = Array.prototype.filter.call(list.querySelectorAll('.student-row'), function (r) {
    return r.style.display !== 'none' && !r.classList.contains('roster-hidden');
  });
  const selected = list.querySelector('.student-row.selected');
  const from = (inList && /** @type {Element} */ (e.target).closest('.student-row')) || selected;
  const i = rows.indexOf(from);
  if (i < 0) return;
  e.preventDefault();
  const next = rows[i + (e.key === 'ArrowDown' ? 1 : -1)];
  if (!next) return;
  _rosterActive = true;
  if (!selected) {
    next.focus();
    return;
  }
  const sid = next.dataset.sid;
  next.click();
  _focusRosterRow(sid, 0);
});

/* The page may redraw the list after the click: focus the student's row
   once it is there. */
/**
 * @param {string} sid
 * @param {number} tries
 */
export function _focusRosterRow(sid, tries) {
  const row = /** @type {HTMLElement | null} */ (
    document.querySelector('#gb-roster-list .student-row[data-sid="' + sid + '"]')
  );
  if (row && row.classList.contains('selected')) {
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (tries < 20) setTimeout(_focusRosterRow, 25, sid, tries + 1);
  else if (row) row.focus();
}

/* The roster keeps its scroll position when the sidebar is drawn again.
   Pages replace the whole sidebar on almost every change (picking a student
   on Assignments, a score landing, moving between students), and a new
   list starts at the top, so clicking a student low in the list threw the
   teacher back to the first name. The position is remembered as the
   teacher scrolls and put back, before the browser paints, whenever the
   sidebar is replaced with the same class's roster. Switching class starts
   at the top. */
/** @type {{ course: string | null, top: number }} */
export var _rosterScroll = { course: null, top: 0 };

export function _rosterCourse() {
  var sel = /** @type {HTMLInputElement | null} */ (document.getElementById('gb-course-select'));
  return sel ? sel.value : null;
}

export function _rememberRosterScroll(/** @type {Event | null | undefined} */ e) {
  var target = e && /** @type {Element | null} */ (e.target);
  var list = target && target.closest ? target.closest('#gb-roster-list') : null;
  if (!list) return;
  _rosterScroll = { course: _rosterCourse(), top: list.scrollTop };
}

export function _restoreRosterScroll() {
  var list = document.getElementById('gb-roster-list');
  if (!list || !_rosterScroll.top || _rosterCourse() !== _rosterScroll.course) return;
  if (list.scrollTop !== _rosterScroll.top) list.scrollTop = _rosterScroll.top;
}

export function _keepRosterScroll() {
  // Scroll events don't bubble, so listen in the capture phase. A click on
  // a student is captured too: it runs before the page redraws the sidebar,
  // so the position is right even if no scroll event has arrived yet.
  document.addEventListener('scroll', _rememberRosterScroll, true);
  document.addEventListener('click', _rememberRosterScroll, true);
  var mount = document.getElementById('sidebar-mount');
  if (mount && typeof MutationObserver === 'function') {
    new MutationObserver(_restoreRosterScroll).observe(mount, { childList: true });
  }
}
if (typeof document !== 'undefined' && document.addEventListener) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _keepRosterScroll);
  else _keepRosterScroll();
}

// Redraw the roster rows (a flag set or cleared), keeping the sort, the
// selected student and the search.
export function refreshRosterRows() {
  if (_sidebarCid && document.getElementById('gb-roster-list')) _applyRosterSort(_rosterSortMode(_sidebarCid));
}

// Refresh sidebar in place (call after score changes)
export function refreshSidebar() {
  const cid = getActiveCourse();
  const clickFn = _sidebarClickFnName || null;
  // Parse the selected student from the selected row's data-sid or href
  /** @type {string | null} */
  let selId = null;
  if (!selId) {
    const sel = /** @type {HTMLElement | null} */ (document.querySelector('.student-row.selected'));
    if (sel) {
      // Support both route links (/student?id=x) and data-sid attributes
      const sid = sel.dataset.sid;
      if (sid) {
        selId = sid;
      } else if (sel.dataset.href) {
        try {
          const hrefStr = sel.dataset.href;
          const qIdx = hrefStr.indexOf('?');
          if (qIdx >= 0) {
            selId = new URLSearchParams(hrefStr.substring(qIdx + 1)).get('id');
          }
        } catch (e) {
          console.warn('Sidebar href parse error:', e);
        }
      }
    }
  }
  SidebarKeep.draw(renderSidebar(cid, selId, clickFn));
}

/* ── Collapsible sidebar (shared across all pages) ─────────── */
// Read when used, not at load: after signing in, the teacher's preferences
// arrive after this file runs.
export function _sidebarIsVisible() {
  return getViewPref('gb-sidebar-vis') !== 'false';
}

/* At 1024px and below there is no room for the student list beside the
   page, so Toggle Sidebar opens it over the page instead (styles.css,
   .sidebar-overlay). Picking a student, Escape or a click outside closes
   it. The saved wide-screen choice is left alone. */
export const SIDEBAR_OVERLAY_QUERY = '(max-width: 1024px)';
export function _sidebarIsOverlay() {
  return !!(window.matchMedia && window.matchMedia(SIDEBAR_OVERLAY_QUERY).matches);
}

export function toggleSidebar() {
  if (_sidebarIsOverlay()) {
    const layout = document.getElementById('page-layout');
    setSidebarOverlay(!(layout && layout.classList.contains('sidebar-overlay')));
    return;
  }
  saveViewPref('gb-sidebar-vis', !_sidebarIsVisible());
  _slideSidebar();
}

/* The student list slides in or out and the page beside it follows in the
   same motion. The list stays drawn until the slide ends, then is hidden as
   before. A second press mid-slide turns round from where it is. */
export function _slideSidebar() {
  const layout = document.getElementById('page-layout');
  const mount = /** @type {UiSettleElement | null} */ (document.getElementById('sidebar-mount'));
  const sb = document.getElementById('gb-sidebar');
  if (!layout || !mount || !sb || !_panelMotionOK()) {
    if (mount && mount._fvSettle) mount._fvSettle();
    applySidebarState();
    return;
  }
  layout.classList.add('sidebar-sliding'); // draws the list even while hidden
  void mount.offsetWidth;
  _panelOnSettled(mount, _panelProp('width'), () => {
    layout.classList.remove('sidebar-sliding');
    // The toolbar's own class picker takes the list's place: it fades in
    // now, not while the list is still sliding out.
    if (!_sidebarIsVisible()) {
      layout.classList.add('sidebar-settled');
      setTimeout(() => layout.classList.remove('sidebar-settled'), 300);
    }
  });
  applySidebarState(); // the column, and the page beside it, now slide
}

export function _onSidebarOverlayKey(/** @type {Event} */ e) {
  if (/** @type {KeyboardEvent} */ (e).key !== 'Escape') return;
  e.preventDefault();
  e.stopPropagation();
  setSidebarOverlay(false);
}
export function _onSidebarOverlayPointer(/** @type {Event} */ e) {
  if (/** @type {HTMLElement} */ (e.target).closest('#sidebar-mount, [data-action="toggleSidebar"]')) return;
  setSidebarOverlay(false);
}
// A student picked: close once the page has handled the click.
export function _onSidebarOverlayClick(/** @type {Event} */ e) {
  if (/** @type {HTMLElement} */ (e.target).closest('#sidebar-mount .student-row'))
    setTimeout(() => setSidebarOverlay(false), 0);
}
export function setSidebarOverlay(/** @type {boolean} */ open) {
  const layout = document.getElementById('page-layout');
  if (!layout) return;
  open = !!open;
  layout.classList.toggle('sidebar-overlay', open);
  document.querySelectorAll('[data-action="toggleSidebar"]').forEach(btn => {
    if (_sidebarIsOverlay()) btn.setAttribute('aria-expanded', String(open));
    else btn.removeAttribute('aria-expanded');
  });
  const method = open ? 'addEventListener' : 'removeEventListener';
  document[method]('keydown', _onSidebarOverlayKey, true);
  document[method]('pointerdown', _onSidebarOverlayPointer, true);
  document[method]('click', _onSidebarOverlayClick, true);
}
if (window.matchMedia) {
  const mq = window.matchMedia(SIDEBAR_OVERLAY_QUERY);
  const closeWhenWide = () => {
    if (!mq.matches) setSidebarOverlay(false);
  };
  if (mq.addEventListener) mq.addEventListener('change', closeWhenWide);
}

export function applySidebarState() {
  const layout = document.getElementById('page-layout');
  if (!layout) return;
  layout.classList.toggle('sidebar-hidden', !_sidebarIsVisible());
}

export function initSidebarToggle() {
  setSidebarOverlay(false);
  applySidebarState();
}

/* ── Undo Toast ───────────────────────────────────────────── */
/** @type {{ fn: (() => void) | undefined, commit: (() => void) | null | undefined } | null} */
export let _undoState = null;
/** @type {number | null} */
export let _undoTimer = null;

/* commitFn runs when the toast closes without Undo: it times out, another
   toast replaces it, or it is dismissed. durationMs defaults to 5 seconds. */
/**
 * @param {string} message
 * @param {() => void} undoFn
 * @param {(() => void) | null} [commitFn]
 * @param {number} [durationMs]
 */
export function showUndoToast(message, undoFn, commitFn, durationMs) {
  // Clear any existing toast
  dismissUndoToast();

  _undoState = { fn: undoFn, commit: commitFn };

  const toast = document.createElement('div');
  toast.className = 'undo-toast';
  toast.id = 'undo-toast';
  toast.setAttribute('role', 'alert');
  toast.setAttribute('aria-live', 'assertive');
  toast.innerHTML = `<span>${esc(message)}</span><button class="undo-toast-btn" data-action="executeUndo">Undo</button>`;
  document.body.appendChild(toast);

  _undoTimer = setTimeout(dismissUndoToast, durationMs || 5000);
}

export function executeUndo() {
  const state = _undoState;
  // Undo taken: the toast closes without committing.
  _undoState = null;
  if (state && state.fn) state.fn();
  dismissUndoToast();
}

export function dismissUndoToast() {
  clearTimeout(/** @type {number | undefined} */ (_undoTimer));
  const state = _undoState;
  _undoState = null;
  const el = document.getElementById('undo-toast');
  if (el) el.remove();
  if (state && state.commit) state.commit();
}

/* ── Sync Toast ──────────────────────────────────────────── */
/** @type {number | null} */
export let _syncToastTimer = null;

/**
 * @param {string} message
 * @param {string} [type]
 */
export function showSyncToast(message, type) {
  dismissSyncToast();
  const toast = document.createElement('div');
  // A failed class load and paused cloud sync show only on the sync dot
  // (CLAUDE.md rule 5), so there is no persistent load toast here.
  toast.className = 'sync-toast ' + (type || 'error');
  toast.id = 'sync-toast';
  toast.setAttribute('role', 'alert');
  toast.setAttribute('aria-live', 'assertive');
  if (type === 'error') {
    toast.innerHTML = `<span>${esc(message)}</span><button class="sync-toast-btn" data-action="retry-sync">Retry Now</button>`;
  } else {
    toast.innerHTML = `<span>${esc(message)}</span>`;
    _syncToastTimer = setTimeout(dismissSyncToast, 3000);
  }
  document.body.appendChild(toast);
}

export function dismissSyncToast() {
  clearTimeout(/** @type {number | undefined} */ (_syncToastTimer));
  const el = document.getElementById('sync-toast');
  if (el) el.remove();
}

/* Re-render a page but keep one element as it is, so a form the teacher is
   filling in keeps what they typed. renderFn rebuilds the page, including a
   fresh copy of the element; the kept one goes back in its place. */
export function rerenderKeeping(/** @type {string} */ id, /** @type {() => void} */ renderFn) {
  var kept = document.getElementById(id);
  renderFn();
  if (!kept) return;
  var fresh = document.getElementById(id);
  if (fresh && fresh !== kept) fresh.replaceWith(kept);
}

/* The mark a gradebook cell shows for a status that replaces its score:
   M (missing, stored as NS) or EXC (excused, not counted). Its tooltip says how M
   counts, by the class's grading style (Colin, 2026-11-03; DECISIONS
   "Class Averages and statuses" 7): 0 in a Letter class, though on
   proficiency and rubric work not in competency proficiency; 0 in the
   course % and no evidence in proficiency in a Both class; no evidence in
   a Proficiency class, where a points column's Class Average still counts
   it as 0 (calc.js's COLUMN_STATUS_RULES). Empty for no status or Late,
   which keeps its score. */
/**
 * @param {string | null | undefined} status
 * @param {string} cid
 * @param {FvAssessment | null} [assessment]
 */
export function scoreStatusMarker(status, cid, assessment) {
  if (status === 'NS') {
    var nsTitle = 'Missing: counts as 0';
    if (assessment) {
      var mode = courseGradeMode(cid);
      if (mode === 'letter' && !isPointsScored(assessment))
        nsTitle = 'Missing: counts as 0 in the % and averages, not in competency proficiency';
      else if (mode === 'both') nsTitle = 'Missing: 0 in the course %, not counted in proficiency';
      else if (mode === 'proficiency')
        nsTitle = isPointsScored(assessment)
          ? 'Missing: no evidence yet, 0 in the Class Average'
          : 'Missing: not counted, no evidence yet';
    }
    return '<span class="gb-status gb-status-ns" title="' + nsTitle + '">M</span>';
  }
  if (status === 'EXC') return '<span class="gb-status gb-status-exc" title="Excused: not counted">EXC</span>';
  return '';
}

/* ── Confirm Modal ────────────────────────────────────────── */
/**
 * @param {string} title
 * @param {string} message
 * @param {string} okLabel
 * @param {string} okStyle
 * @param {() => void} onConfirm
 * @param {string} [cancelLabel]
 */
export function showConfirm(title, message, okLabel, okStyle, onConfirm, cancelLabel) {
  var focusBack = FocusBack.from(document.activeElement);
  const overlay = document.createElement('div');
  overlay.className = 'confirm-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'confirm-title');
  overlay.innerHTML = `<div class="confirm-card">
    <div class="confirm-title" id="confirm-title">${esc(title)}</div>
    <div class="confirm-message">${esc(message)}</div>
    <div class="confirm-actions">
      <button class="confirm-cancel" id="confirm-cancel-btn">${esc(cancelLabel || 'Cancel')}</button>
      <button class="confirm-ok ${esc(okStyle || 'primary')}" id="confirm-ok-btn">${esc(okLabel || 'OK')}</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  // Focus the cancel button for keyboard users
  /** @type {HTMLElement} */ (overlay.querySelector('#confirm-cancel-btn')).focus();
  // Shared cleanup: remove overlay + escHandler + trapHandler in all close paths
  function closeOverlay() {
    overlay.remove();
    document.removeEventListener('keydown', escHandler);
    document.removeEventListener('keydown', trapHandler);
    focusBack();
  }
  /** @type {HTMLElement} */ (overlay.querySelector('#confirm-ok-btn')).onclick = () => {
    closeOverlay();
    onConfirm();
  };
  /** @type {HTMLElement} */ (overlay.querySelector('#confirm-cancel-btn')).onclick = () => {
    closeOverlay();
  };
  // Close on backdrop click
  overlay.addEventListener('click', e => {
    if (e.target === overlay) closeOverlay();
  });
  // Close on Escape
  const escHandler = (/** @type {KeyboardEvent} */ e) => {
    if (e.key === 'Escape') closeOverlay();
  };
  document.addEventListener('keydown', escHandler);
  // Focus trap
  const trapHandler = (/** @type {KeyboardEvent} */ e) => {
    if (e.key !== 'Tab') return;
    const focusable = overlay.querySelectorAll('button');
    const first = focusable[0],
      last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  document.addEventListener('keydown', trapHandler);
}

/* ── Shared delegated click handler for gb-ui.js components ── */
/** @typedef {((sid?: string) => void) & { [name: string]: UiDotPath }} UiDotPath */
/** @type {string | null} */
export var _sidebarClickFnName = null;

document.addEventListener('click', function (e) {
  var el = /** @type {HTMLElement} */ (/** @type {Element} */ (e.target).closest('[data-action]'));
  if (!el) return;
  var action = /** @type {string} */ (el.dataset.action);
  var handlers = /** @type {Record<string, () => void>} */ ({
    toggleUserMenu: function () {
      var isOpen = /** @type {HTMLElement} */ (el.parentElement).classList.toggle('open');
      el.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    },
    // Create an Account and Sign In leave Demo Mode first (shared/data.js).
    leaveDemoMode: async function () {
      var href = /** @type {string} */ (el.getAttribute('href'));
      var res = await window.leaveDemoMode(href);
      if (!res || !res.unsent) return;
      showConfirm('Unsent Changes', window.leaveDemoUnsentText(res.unsent), 'Leave Demo Mode', 'danger', function () {
        window.leaveDemoMode(href, { force: true });
      });
    },
    toggleHelp: function () {
      setHelpOpen(!_helpOpen, false, true);
    },
    closeHelp: function () {
      setHelpOpen(false, true, true);
    },
    helpOpenArticle: function () {
      _helpOpenArticle(/** @type {string} */ (el.dataset.slug));
    },
    // A link elsewhere in the app (Import Roster) opens the Help panel at
    // one article. Its href is the help site page, for a new tab.
    openHelpArticle: function () {
      _helpSlug = /** @type {string} */ (el.dataset.slug);
      if (_helpOpen) _helpRenderBody();
      else setHelpOpen(true, false, true);
      var back = /** @type {HTMLElement | null} */ (document.querySelector('#help-body .help-back'));
      if (back) back.focus();
    },
    helpBack: function () {
      _helpSlug = null;
      _helpRenderBody();
      var input = document.getElementById('help-search');
      if (input) input.focus();
    },
    openKeyboardShortcuts: function () {
      openKeyboardShortcuts();
    },
    openReportProblem: function () {
      openReportProblem();
    },
    // Download All My Data: one Excel file with every class (teacher/export-all.js).
    exportAllData: function () {
      var menu = el.closest('.tb-user-menu');
      if (menu) {
        menu.classList.remove('open');
        var b = menu.querySelector('.tb-user-btn');
        if (b) b.setAttribute('aria-expanded', 'false');
      }
      if (window.ExportAll) ExportAll.run();
    },
    // Under 600 px Help is in the account menu (styles.css).
    openHelpFromMenu: function () {
      var menu = el.closest('.tb-user-menu');
      if (menu) {
        menu.classList.remove('open');
        var b = menu.querySelector('.tb-user-btn');
        if (b) b.setAttribute('aria-expanded', 'false');
      }
      setHelpOpen(true);
    },
    toggleDemoMenu: function () {
      _setDemoMenu(!(/** @type {HTMLElement} */ (el.parentElement).classList.contains('open')));
    },
    signOut: async function () {
      var res = await signOut();
      if (!res || !res.unsent) return;
      showConfirm(
        'Unsaved changes',
        res.unsent === 1
          ? '1 change hasn’t reached the server yet. If you sign out now, it will be lost.'
          : res.unsent + ' changes haven’t reached the server yet. If you sign out now, they will be lost.',
        'Sign out anyway',
        'danger',
        function () {
          signOut({ force: true });
        },
      );
    },
    resetDemoData: function () {
      if (typeof isDemoMode !== 'function' || !isDemoMode()) return;
      showConfirm(
        'Reset Demo Data',
        'All classes are deleted and the sample Science 8 class is restored. This cannot be undone.',
        'Reset',
        'danger',
        async function () {
          await window.resetDemoData();
          Router.navigate('/dashboard');
        },
      );
    },
    toggleSidebar: function () {
      if (!(window.StudentListKeep && StudentListKeep.held())) toggleSidebar();
    },
    sidebarStudentClick: function () {
      if (!_sidebarClickFnName) return;
      // Support dot-path names like 'PageStudent.switchStudent'
      var parts = _sidebarClickFnName.split('.');
      var fn = /** @type {UiDotPath | null} */ (/** @type {unknown} */ (window));
      for (var i = 0; i < parts.length; i++) {
        fn = fn ? fn[parts[i]] : null;
      }
      if (typeof fn === 'function') fn(el.dataset.sid);
    },
    executeUndo: function () {
      executeUndo();
    },
    retrySyncQueue: async function () {
      await retrySyncQueue();
    },
  });
  if (handlers[action]) {
    e.preventDefault();
    handlers[action]();
  }
});

// Delegated click handler for sync toast buttons
document.addEventListener('click', function (e) {
  var btn = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-action]'));
  if (!btn) return;
  switch (btn.dataset.action) {
    case 'retry-sync':
      retrySyncQueue();
      dismissSyncToast();
      break;
    case 'retry-sync-dot':
      retryFromSyncDot();
      break;
    case 'copy-session-draft':
      _copySessionExpiredDraft().then(function (copied) {
        if (copied && typeof showSyncToast === 'function') {
          showSyncToast('Draft copied to clipboard.', 'success');
        }
      });
      dismissSyncToast();
      break;
    case 'copy-student-field':
      _handleCopyStudentField(btn);
      break;
    case 'copy-student-email':
      copyStudentEmail(btn);
      break;
  }
});

/* The header's student number: a click copies it, and the button says
   Copied for a moment. */
export function _handleCopyStudentField(/** @type {HTMLElement} */ btn) {
  var text = btn.dataset.copy;
  if (!text) return;
  copyTextToClipboard(text).then(function (ok) {
    if (!ok) return;
    var original = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(function () {
      if (btn.textContent === 'Copied!') btn.textContent = original;
    }, 1500);
  });
}

/* The header's email: a click copies it and the icon becomes Copied for
   1.5 s. Where the browser won't copy, the address is selected instead so
   the teacher can copy it by hand. Resolves to whether it copied. */
export function copyStudentEmail(/** @type {HTMLElement & { _copiedTimer?: ReturnType<typeof setTimeout> }} */ btn) {
  var text = btn && btn.dataset.copy;
  if (!text) return Promise.resolve(false);
  return copyTextToClipboard(text).then(function (ok) {
    if (ok) {
      btn.classList.add('is-copied');
      clearTimeout(btn._copiedTimer);
      btn._copiedTimer = setTimeout(function () {
        btn.classList.remove('is-copied');
      }, 1500);
    } else {
      _selectNodeText(btn.querySelector('.stu-email-text'));
    }
    return ok;
  });
}

export function _selectNodeText(/** @type {Node | null} */ node) {
  if (!node) return;
  try {
    var sel = window.getSelection && window.getSelection();
    if (!sel || !document.createRange) return;
    var range = document.createRange();
    range.selectNodeContents(node);
    sel.removeAllRanges();
    sel.addRange(range);
  } catch (e) {
    /* nothing to select with */
  }
}

/* Copies text to the clipboard. Resolves to true when it copied, false when
   the browser has no clipboard or refused. */
export function copyTextToClipboard(/** @type {string} */ text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(text).then(
      function () {
        return true;
      },
      function () {
        return _execCommandCopy(text);
      },
    );
  }
  return Promise.resolve(_execCommandCopy(text));
}

export function _execCommandCopy(/** @type {string} */ text) {
  /** @type {HTMLTextAreaElement | null} */
  var ta = null;
  try {
    ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    return !!document.execCommand('copy');
  } catch (e) {
    return false;
  } finally {
    if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
  }
}

// Global error monitoring — cache teacher_id synchronously from the data layer
export function _getTeacherId() {
  try {
    return typeof _teacherId !== 'undefined' ? _teacherId : null;
  } catch (e) {
    return null;
  }
}

export function _recordClientError(/** @type {string} */ source, /** @type {unknown} */ details) {
  try {
    var key = 'gb-client-errors';
    var current = JSON.parse(localStorage.getItem(key) || '[]');
    current.push({
      source: source,
      page: window.location.pathname,
      teacher_id: _getTeacherId(),
      created_at: new Date().toISOString(),
      details: details,
    });
    if (current.length > 25) current = current.slice(current.length - 25);
    localStorage.setItem(key, JSON.stringify(current));
  } catch (e) {
    // Storage is best-effort only.
  }
}

window.addEventListener('error', function (event) {
  _recordClientError('error', {
    message: event.message || 'Unknown error',
    stack: event.error ? event.error.stack : '',
    user_agent: navigator.userAgent,
  });
});

window.addEventListener('unhandledrejection', function (event) {
  _recordClientError('unhandledrejection', {
    message: event.reason ? event.reason.message || String(event.reason) : 'Unhandled rejection',
    stack: event.reason ? event.reason.stack || '' : '',
    user_agent: navigator.userAgent,
  });
});

/* ── Namespace ──────────────────────────────────────────────── */
export const UI = {
  refreshSyncStatusUI,
  queueSessionExpiredRetry,
  copyTextToClipboard,
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _COLOR_POP_HEX_RE,
  normHexColor,
  closeColorPop,
  _placeColorPop,
  _colorPopAway,
  _colorPopOutside,
  _colorPopKey,
  openColorPop,
  sanitizeHtml,
  printPageCss,
  setPrintMode,
  clearPrintMode,
  PRINT_NAME_BAD,
  PRINT_NAME_MAX,
  printFileName,
  printClassName,
  setPrintTitle,
  printThen,
  OFFLINE_BANNER_COPY,
  DEMO_CHEVRON_SVG,
  DEMO_MENU_TITLE,
  DEMO_MENU_TEXT,
  demoPillHTML,
  _setDemoMenu,
  HELP_ICON_SVG,
  HELP_SEARCH_SVG,
  HELP_OPEN_KEY,
  HELP_LOAD_ERROR,
  helpIsOpen,
  helpButtonHTML,
  _helpPage,
  _helpLoadIndex,
  _helpArticle,
  _helpSameTitle,
  _helpArticleTitled,
  _helpRowsHTML,
  _helpSectionHTML,
  _helpBoxHTML,
  _helpHomeHTML,
  _helpRenderBody,
  _helpRenderArticle,
  HELP_TAGS,
  HELP_ATTRS,
  _helpCleanUrl,
  _helpCleanFragment,
  _helpPanelHTML,
  PANEL_SLIDE_MS,
  _panelMotionOK,
  _panelProp,
  _panelOnSettled,
  _helpSlide,
  _helpSync,
  setHelpOpen,
  _helpOpenArticle,
  reportBrowserText,
  _reportBuildId,
  _reportAttachedText,
  _reportFromUrl,
  _isMacKeyboard,
  shortcutKeys,
  _shortcutsBodyHTML,
  openKeyboardShortcuts,
  renderDock,
  _getQueueStats,
  refreshSyncStatusUI,
  _ensureSyncStatusUI,
  retrySyncQueue,
  _getLocalStorageKeys,
  _getStoredAuthEmail,
  _clearSessionExpiredState,
  _copySessionExpiredDraft,
  _showSessionExpiredDraftToast,
  queueSessionExpiredRetry,
  _populateDockUser,
  _segStateAttr,
  segAttr,
  renderBreadcrumb,
  _STU_EMAIL_COPY_ICON,
  renderStudentHeader,
  _avatarColor,
  ROSTER_SORTS,
  _rosterSortMode,
  _rosterSortLabel,
  _sortedRoster,
  ROSTER_SHOWS,
  ROSTER_SHOWS_PROFICIENCY,
  _rosterShowOptions,
  _rosterShowMode,
  _rosterShowLabel,
  _rosterShowShort,
  _sidebarTermNote,
  _sidebarRowsHtml,
  _rosterMenuHtml,
  _rosterSortMenuHtml,
  _rosterShowMenuHtml,
  _ROSTER_MENUS,
  _closeRosterSortMenu,
  _applyRosterShow,
  _applyRosterSort,
  _sidebarGradeBadge,
  ROSTER_CODE_NAMES,
  _sidebarBadgesHtml,
  fillSidebarBadges,
  applySidebarAnnotations,
  filterRoster,
  _focusRosterRow,
  _rosterCourse,
  _rememberRosterScroll,
  _restoreRosterScroll,
  _keepRosterScroll,
  refreshSidebar,
  _sidebarIsVisible,
  SIDEBAR_OVERLAY_QUERY,
  _sidebarIsOverlay,
  toggleSidebar,
  _slideSidebar,
  _onSidebarOverlayKey,
  _onSidebarOverlayPointer,
  _onSidebarOverlayClick,
  applySidebarState,
  initSidebarToggle,
  executeUndo,
  rerenderKeeping,
  scoreStatusMarker,
  _handleCopyStudentField,
  copyStudentEmail,
  _selectNodeText,
  _execCommandCopy,
  _getTeacherId,
  _recordClientError,
  UI,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  segSelect: { get: () => segSelect, set: value => (segSelect = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  renderSidebar: { get: () => renderSidebar, set: value => (renderSidebar = value), configurable: true },
  refreshSidebarGrades: {
    get: () => refreshSidebarGrades,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (refreshSidebarGrades = value),
    configurable: true,
  },
  setSidebarAnnotator: {
    get: () => setSidebarAnnotator,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (setSidebarAnnotator = value),
    configurable: true,
  },
  _rosterScroll: { get: () => _rosterScroll, set: value => (_rosterScroll = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  refreshRosterRows: { get: () => refreshRosterRows, set: value => (refreshRosterRows = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  setSidebarOverlay: { get: () => setSidebarOverlay, set: value => (setSidebarOverlay = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  showUndoToast: { get: () => showUndoToast, set: value => (showUndoToast = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  dismissUndoToast: { get: () => dismissUndoToast, set: value => (dismissUndoToast = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  showSyncToast: { get: () => showSyncToast, set: value => (showSyncToast = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  dismissSyncToast: { get: () => dismissSyncToast, set: value => (dismissSyncToast = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  showConfirm: { get: () => showConfirm, set: value => (showConfirm = value), configurable: true },
});
window.copyTextToClipboard = copyTextToClipboard;
