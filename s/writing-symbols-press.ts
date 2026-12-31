// @ts-check
/* writing-symbols-press.js — what the presses on Highlight, Superscript, Subscript and Symbols do in Write It
   Here (W1; s/writing-symbols.js draws them, s/writing-marks-edit.js changes the writing). A screen file of the
   student page: it takes only its own presses (writing-hl-open, writing-hl, writing-mark, writing-sym-open,
   writing-sym-tab, writing-sym), so writing.js's own are untouched.

   The row and the panel open and close in place, without a paint, so the focus stays where it was. */
(function () {
  'use strict';
  const X = window.WritingSymbols;
  const ME = window.WritingMarkEdit;
  const E = window.WritingEdit;
  const StudentPage = window.StudentPage;

  function sheetOf() {
    const st = X.state();
    return st.root && st.S && st.S.screen === 'writing'
      ? (st.root.querySelector('.sp-wr-sheet') as HTMLElement | null)
      : null;
  }

  /** The page focused with its last selection, ready for a change.*/
  function ready(sheet: HTMLElement) {
    if (document.activeElement === sheet) return;
    sheet.focus({ preventScroll: true });
    const saved = X.state().saved;
    if (saved) E.place(sheet, saved.a, saved.collapsed ? null : saved.b);
  }

  /** The row or the panel open (or closed with ''), in place.*/
  function show(which: string) {
    X.set({ open: which });
    const root = X.state().root;
    if (!root) return;
    const row = root.querySelector('#sp-wr-hl') as HTMLElement | null;
    const panel = root.querySelector('#sp-wr-sym') as HTMLElement | null;
    if (row) row.hidden = which !== 'hl';
    if (panel) panel.hidden = which !== 'sym';
    root.querySelectorAll('[data-act="writing-hl-open"]').forEach(function (b) {
      b.setAttribute('aria-expanded', String(which === 'hl'));
    });
    root.querySelectorAll('[data-act="writing-sym-open"]').forEach(function (b) {
      b.setAttribute('aria-expanded', String(which === 'sym'));
    });
    colours();
  }

  /** The colour buttons pressed as the caret's highlight is. */
  function colours() {
    const root = X.state().root;
    const sheet = sheetOf();
    if (!root || !sheet) return;
    const at = ME.highlightAt(sheet);
    root.querySelectorAll('.sp-wr-hl-key[aria-pressed]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(!!at && b.getAttribute('data-hl') === at));
    });
  }

  /**
   * A tab chosen: its symbols drawn in place.
   **/
  function pickTab(t: string, focus: boolean) {
    X.set({ tab: t });
    const root = X.state().root;
    const keys = root && root.querySelector('#sp-wr-sym-keys');
    if (!keys) return;
    // html-safe: keysHtml escapes every symbol and name, and draws only buttons.
    keys.innerHTML = X.keysHtml(t);
    keys.setAttribute('aria-labelledby', 'sp-wr-tab-' + t);
    root!.querySelectorAll('.sp-wr-tab').forEach(function (b) {
      const sel = b.getAttribute('data-tab') === t;
      b.setAttribute('aria-selected', String(sel));
      b.setAttribute('tabindex', sel ? '0' : '-1');
      if (sel && focus) (b as HTMLElement).focus();
    });
  }

  /**
   * A change to the writing, from a press: the focus back on the button if it was there.
   **/
  function act(el: HTMLElement, fn: (sheet: HTMLElement) => string) {
    const sheet = sheetOf();
    if (!sheet) return;
    const fromKeys = document.activeElement === el;
    ready(sheet);
    X.say(fn(sheet));
    colours();
    if (fromKeys) el.focus({ preventScroll: true });
  }

  function onClick(a: string, el: HTMLElement) {
    const st = X.state();
    if (!X.on() || !st.S || st.S.screen !== 'writing') return;
    if (a === 'writing-hl-open') return show(st.open === 'hl' ? '' : 'hl');
    if (a === 'writing-sym-open') return show(st.open === 'sym' ? '' : 'sym');
    if (a === 'writing-sym-tab') return pickTab(el.getAttribute('data-tab') || 'math', false);
    if (a === 'writing-mark')
      return act(el, function (sheet) {
        return ME.raise(sheet, el.getAttribute('data-tool')!);
      });
    if (a === 'writing-hl')
      return act(el, function (sheet) {
        return ME.highlight(sheet, el.getAttribute('data-hl') || '');
      });
    if (a === 'writing-sym') {
      const c = el.getAttribute('data-sym') || '';
      return act(el, function () {
        document.execCommand('insertText', false, c);
        X.remember(c);
        return c + ' Typed';
      });
    }
  }

  /** The tabs' arrow keys, and Escape out of the row or the panel.*/
  function onKey(e: KeyboardEvent) {
    const st = X.state();
    if (!st.open || !st.root) return;
    const t = e.target as HTMLElement | null;
    const inside = t && t.closest && t.closest('.sp-wr-hl, .sp-wr-sym');
    if (e.key === 'Escape' && inside) {
      const opener = st.root.querySelector(
        st.open === 'hl' ? '[data-act="writing-hl-open"]' : '[data-act="writing-sym-open"]',
      );
      show('');
      if (opener) (opener as HTMLElement).focus();
      return;
    }
    if (t && t.classList && t.classList.contains('sp-wr-tab') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const ids = X.TABS.map(function (x: string[]) {
        return x[0];
      });
      const n = (ids.indexOf(st.tab) + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length;
      e.preventDefault();
      pickTab(ids[n], true);
    }
  }

  if (typeof document !== 'undefined') {
    /** The page's selection kept, for a press from the keyboard to put back. */
    const keep = function (e: Event) {
      const sheet = sheetOf();
      if (!sheet) return;
      // A selectionchange is delivered after the keystrokes that made it, so the last one can still be on its
      // way when the focus leaves. By focusout the page's selection is final but activeElement is already the
      // body, so a focusout from the page is read whatever the active element says.
      const leaving = !!e && e.type === 'focusout' && e.target === sheet;
      if (!leaving && document.activeElement !== sheet) return;
      const sel = document.getSelection();
      if (!sel || !sel.rangeCount) return;
      const r = sel.getRangeAt(0);
      if (!sheet.contains(r.startContainer)) return;
      X.set({
        saved: {
          a: E.pointOf(sheet, r.startContainer, r.startOffset),
          b: E.pointOf(sheet, r.endContainer, r.endOffset),
          collapsed: r.collapsed,
        },
      });
      colours();
    };
    document.addEventListener('selectionchange', keep);
    // Leaving the page (Tab to the toolbar): its selection as it is now, before the focus moves.
    document.addEventListener('focusout', keep, true);
    // A press on a colour, a tab or a symbol keeps the caret in the page, as the toolbar's do (writing.js).
    document.addEventListener('mousedown', function (e) {
      const t = e.target as HTMLElement | null;
      if (t && t.closest && t.closest('.sp-wr-key, .sp-wr-tab')) e.preventDefault();
    });
    document.addEventListener('keydown', onKey);
  }

  StudentPage.addScreens({
    file: 'writing-symbols',
    render: {},
    click: onClick,
    drawn: function () {
      colours();
    },
    share: function (state, el) {
      // A new state is a sign-out: the row and the panel close, and the last selection is forgotten.
      if (state !== X.state().S) X.set({ open: '', tab: 'math', saved: null });
      X.set({ S: state, root: el });
    },
  });
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
