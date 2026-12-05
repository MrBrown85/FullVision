// @ts-check
/* The Quiz Creator's clicks and keys (teacher/quiz-creator.js, slice C1;
   board Creator2): data-qc buttons, the menus (one open at a time; Escape
   closes it and the focus goes back to its button; Up and Down move through
   it; a press elsewhere closes it), and Escape in the open question, which
   is Done. Keys are heard on the quiz's own mount, before the page's
   document listeners, so the assessment form behind it stays open. The builder's own data-quiz-act buttons and
   typing are left to teacher/quiz-builder.js. */
var QuizCreatorKeys = (function () {
  'use strict';

  /** @type {any} */
  var C = null; // the creator's actions and state

  function _mount() {
    return document.getElementById('quiz-mount');
  }
  function _live() {
    var S = C && C.state();
    return !!S && C.on() && S.picked && !!_mount();
  }
  /* The button a menu opened from. */
  /** @param {string} id */
  function _opener(id) {
    var at = id.indexOf(':');
    if (at < 0) return id === 'head' ? '.qz-more.is-head' : id === 'type' ? '.qz-type' : '.qz-tag';
    var k = id.slice(at + 1);
    return id.slice(0, at) === 'row'
      ? '.qz-item[data-k="' + k + '"] .qz-row .qz-more'
      : '.qz-edit[data-k="' + k + '"] .qz-edit-end .qz-more';
  }

  /** @param {boolean} back */
  function closeMenu(back) {
    var U = C.ui();
    var id = U.menu;
    var m = _mount();
    if (!id || !m) return;
    U.menu = '';
    m.querySelectorAll('.qz-menu').forEach(el => el.remove());
    m.querySelectorAll('[data-qc="menu"][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    var o = /** @type {HTMLElement | null} */ (m.querySelector(_opener(id)));
    if (back && o) o.focus();
  }
  /** @param {string} id */
  function _openMenu(id) {
    var U = C.ui();
    if (U.menu === id) return closeMenu(true);
    U.menu = id;
    C.draw();
    var m = _mount();
    var to = /** @type {HTMLElement | null} */ (
      m &&
        (m.querySelector('.qz-menu [aria-checked="true"]') ||
          m.querySelector('.qz-menu [role^="menuitem"]:not([disabled])'))
    );
    if (to) to.focus();
  }

  function _done() {
    var k = C.commit();
    C.draw(k ? C.rowSel(k) : undefined);
  }

  /* A change inside the open question. */
  /** @param {string} qc @param {any} q @param {string} v @param {HTMLElement} el */
  function _edit(qc, q, v, el) {
    var at = '.quiz-edit[data-k="' + q.k + '"] ';
    if (qc === 'kind' && !q.answered) {
      q.kind = v;
      C.api().shapeFor(q);
      return C.draw(at + '.qz-type');
    }
    if (qc === 'tag') {
      q.tag = v || null;
      return C.draw(at + '.qz-tag');
    }
    if (qc === 'key' && q.kind === 'choice') {
      var c = q.choices[Number(el.dataset.j)];
      if (!c) return;
      var others = q.answer.filter((/** @type {string} */ x) => x !== c.id);
      q.answer = !q.multiple ? [c.id] : others.length < q.answer.length ? others : others.concat([c.id]);
      return C.draw(at + '.quiz-key[data-j="' + el.dataset.j + '"]');
    }
    if (qc === 'tf') {
      q.answer = v === 'True';
      return C.draw(at + '[data-quiz-tf="' + v + '"]');
    }
    if (qc === 'several' && !q.answered) {
      q.multiple = v === '1';
      if (!q.multiple) q.answer = q.answer.slice(0, 1);
      return C.draw(at + '[data-qc="several"][data-v="' + v + '"]');
    }
    if (qc === 'step') {
      var api = C.api();
      var p = api.pts(q);
      var max = api.limits().points;
      p = Math.max(0, Math.min(max, (isFinite(p) ? p : 0) + Number(v)));
      q.points = String(p);
      var stop = (v === '1' && p >= max) || (v === '-1' && p <= 0);
      return C.draw(at + (stop ? '.quiz-points' : '[data-qc="step"][data-v="' + v + '"]'));
    }
  }

  /** @param {string} qc @param {HTMLElement} el */
  function _act(qc, el) {
    var S = C.state();
    var k = el.dataset.k || '';
    var v = el.dataset.v || '';
    if (qc === 'menu') return _openMenu(v);
    if (qc === 'open') return C.open(k);
    if (qc === 'add') return C.add(v);
    if (qc === 'copy') return C.copy(k);
    if (qc === 'up' || qc === 'down') return C.move(k, qc === 'up' ? -1 : 1);
    if (qc === 'remove') return C.remove(k);
    if (qc === 'undo') return C.undo();
    if (qc === 'done') return _done();
    if (qc === 'preview') {
      C.commit();
      S.preview = !S.preview;
      C.ui().undo = null;
      return C.draw('[data-qc="preview"]');
    }
    var q = k ? C.q(k) : null;
    if (q) _edit(qc, q, v, el);
  }

  /** @param {MouseEvent} e */
  function _onClick(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (!_live() || !t || !t.closest || !t.closest('#quiz-mount')) return;
    // A menu's item closes its menu, whoever acts on it (Remove Quiz is the builder's).
    if (C.ui().menu && t.closest('[role^="menuitem"]')) C.ui().menu = '';
    var el = /** @type {HTMLButtonElement | null} */ (t.closest('[data-qc]'));
    if (el && !el.disabled) _act(el.dataset.qc || '', el);
  }

  /** @param {KeyboardEvent} e */
  function _onKey(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (!_live() || e.defaultPrevented || !t || !t.closest || !t.closest('#quiz-mount')) return;
    if (document.querySelector('.confirm-overlay')) return;
    var U = C.ui();
    if (e.key === 'Escape') {
      if (U.menu) {
        e.preventDefault();
        return closeMenu(true);
      }
      if (C.state().open && t.closest('.quiz-edit')) {
        e.preventDefault();
        _done();
      }
      return;
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && U.menu && t.closest('.qz-menu')) {
      e.preventDefault();
      var items = Array.from(
        /** @type {HTMLElement} */ (_mount()).querySelectorAll('.qz-menu [role^="menuitem"]:not([disabled])'),
      );
      var i = items.indexOf(t);
      var next = /** @type {HTMLElement} */ (
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]
      );
      if (next) next.focus();
    }
  }

  /* The mount is new with each form: it is given its key listener when the
     focus first comes into it, as it must before any key reaches it. */
  /** @type {WeakSet<HTMLElement>} */
  var keyed = new WeakSet();
  function _onFocus() {
    var m = _mount();
    if (!m || keyed.has(m)) return;
    keyed.add(m);
    m.addEventListener('keydown', _onKey);
  }

  /** @param {MouseEvent} e */
  function _onDown(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (!_live() || !C.ui().menu) return;
    if (t && t.closest && (t.closest('.qz-menu') || t.closest('[aria-haspopup="menu"]'))) return;
    closeMenu(false);
  }

  /** @param {Document} doc @param {any} creator */
  function wire(doc, creator) {
    C = creator;
    doc.addEventListener('click', _onClick);
    doc.addEventListener('focusin', _onFocus);
    doc.addEventListener('mousedown', _onDown);
  }

  return { wire: wire, closeMenu: closeMenu };
})();
if (typeof window !== 'undefined') /** @type {any} */ (window).QuizCreatorKeys = QuizCreatorKeys;
