// @ts-check
/* The Quiz Creator's clicks and keys (teacher/quiz-creator.js, slice C1;
   board Creator2): data-qc buttons, the menus (one open at a time; Escape
   closes it and the focus goes back to its button; Up and Down move through
   it; a press elsewhere closes it), and Escape in the open question, which
   is Done. Keys are heard on the quiz's own mount, before the page's
   document listeners, so the assessment form behind it stays open. The builder's own data-quiz-act buttons and
   typing are left to teacher/quiz-builder.js. */
export var QuizCreatorKeys = (function () {
  'use strict';

  /** @type {any} */
  let C = null; // the creator's actions and state

  function _mount() {
    return document.getElementById('quiz-mount');
  }
  function _live() {
    let S = C && C.state();
    return !!S && C.on() && S.picked && !!_mount();
  }
  /* The button a menu opened from. */
  /** @param {string} id */
  function _opener(id) {
    let at = id.indexOf(':');
    if (at < 0) return id === 'head' ? '.qz-more.is-head' : id === 'type' ? '.qz-type' : '.qz-tag';
    let k = id.slice(at + 1);
    return id.slice(0, at) === 'row'
      ? '.qz-item[data-k="' + k + '"] .qz-row .qz-more'
      : '.qz-edit[data-k="' + k + '"] .qz-edit-end .qz-more';
  }

  /** @param {boolean} back */
  function closeMenu(back) {
    let U = C.ui();
    let id = U.menu;
    let m = _mount();
    if (!id || !m) return;
    U.menu = '';
    m.querySelectorAll('.qz-menu').forEach(el => el.remove());
    m.querySelectorAll('[data-qc="menu"][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    let o = /** @type {HTMLElement | null} */ (m.querySelector(_opener(id)));
    if (back && o) o.focus();
  }
  /** @param {string} id */
  function _openMenu(id) {
    let U = C.ui();
    if (U.menu === id) return closeMenu(true);
    U.menu = id;
    C.draw();
    let m = _mount();
    let to = /** @type {HTMLElement | null} */ (
      m &&
        (m.querySelector('.qz-menu [aria-checked="true"]') ||
          m.querySelector('.qz-menu [role^="menuitem"]:not([disabled])'))
    );
    if (to) to.focus();
  }

  function _done() {
    if (C.state().psOpen) return QuizCreatorPassage.act('psDone', C.state().psOpen, C);
    let k = C.commit();
    C.draw(k ? C.rowSel(k) : undefined);
  }

  /* A change inside the open question. */
  /** @param {string} qc @param {any} q @param {string} v @param {HTMLElement} el */
  function _edit(qc, q, v, el) {
    let at = '.quiz-edit[data-k="' + q.k + '"] ';
    if (q.kind === 'short' && QuizCreatorShort.edit(qc, q, v, C.draw)) return;
    if (q.kind === 'blanks' && QuizCreatorBlanks.edit(qc, q, v, C.draw)) return;
    if (q.kind === 'match' && QuizCreatorMatch.edit(qc, q, v, C.draw)) return;
    if (q.kind === 'order' && QuizCreatorOrder.edit(qc, q, v, C.draw)) return;
    if (q.kind === 'number' && QuizCreatorNumber.edit(qc, q, v, C.draw)) return;
    if (q.kind === 'text' && QuizCreatorLevel.edit(qc, q, v, C.draw)) return;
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
      let c = q.choices[Number(el.dataset.j)];
      if (!c) return;
      let others = q.answer.filter((/** @type {string} */ x) => x !== c.id);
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
      let api = C.api();
      let p = api.pts(q);
      let max = api.limits().points;
      p = Math.max(0, Math.min(max, (isFinite(p) ? p : 0) + Number(v)));
      q.points = String(p);
      let stop = (v === '1' && p >= max) || (v === '-1' && p <= 0);
      return C.draw(at + (stop ? '.quiz-points' : '[data-qc="step"][data-v="' + v + '"]'));
    }
  }

  /** @param {string} qc @param {HTMLElement} el */
  function _act(qc, el) {
    let S = C.state();
    let k = el.dataset.k || '';
    let v = el.dataset.v || '';
    if (qc === 'menu') return _openMenu(v);
    if (/^ps[A-Z]/.test(qc)) return QuizCreatorPassage.act(qc, k, C);
    if (qc === 'open') return C.open(k);
    if (qc === 'add') return C.add(v);
    if (qc === 'copy') return C.copy(k);
    if (qc === 'up' || qc === 'down') return C.move(k, qc === 'up' ? -1 : 1);
    if (qc === 'remove') return C.remove(k);
    if (qc === 'undo') return C.undo();
    if (qc === 'done') return _done();
    if (qc === 'ev' || qc === 'evAll') {
      let U = C.ui();
      let was = U.ev;
      U.ev = qc === 'ev' && U.ev !== v ? v : '';
      // Show All: back to the table's row that picked them.
      return C.draw('.qz-ev[data-v="' + (qc === 'ev' ? v : was) + '"]');
    }
    if (qc === 'set') {
      C.ui().set = C.ui().set === v ? '' : v;
      return C.draw('.qz-set-row[data-v="' + v + '"]');
    }
    if (qc === 'sees') {
      S.settings.shows = QuizCreatorSide.sees(S.settings.shows, v);
      QuizCreatorSide.correct(S.settings, qc, v);
      return C.draw('[data-qc="sees"][data-v="' + v + '"]');
    }
    if (qc === 'fixes' || qc === 'back') {
      QuizCreatorSide.correct(S.settings, qc, v);
      return C.draw(qc === 'back' ? '[data-qc="back"][data-v="' + v + '"]' : '[data-qc="fixes"]');
    }
    if (qc === 'preview') {
      C.commit();
      S.preview = !S.preview;
      C.ui().undo = null;
      return C.draw('[data-qc="preview"]');
    }
    let q = k ? C.q(k) : null;
    if (q) _edit(qc, q, v, el);
  }

  /** @param {MouseEvent} e */
  function _onClick(e) {
    let t = /** @type {HTMLElement} */ (e.target);
    if (!_live() || !t || !t.closest || !t.closest('#quiz-mount')) return;
    // A menu's item closes its menu, whoever acts on it (Remove Quiz is the builder's).
    if (C.ui().menu && t.closest('[role^="menuitem"]')) C.ui().menu = '';
    let el = /** @type {HTMLButtonElement | null} */ (t.closest('[data-qc]'));
    if (el && !el.disabled) _act(el.dataset.qc || '', el);
  }

  /** @param {KeyboardEvent} e */
  function _onKey(e) {
    let t = /** @type {HTMLElement} */ (e.target);
    if (!_live() || e.defaultPrevented || !t || !t.closest || !t.closest('#quiz-mount')) return;
    if (document.querySelector('.confirm-overlay')) return;
    // A descriptor wraps in its box but stays one paragraph, as it was in a one-line field.
    if (e.key === 'Enter' && t.dataset.quizF === 'desc') return void e.preventDefault();
    let U = C.ui();
    if (e.key === 'Escape') {
      if (U.menu) {
        e.preventDefault();
        return closeMenu(true);
      }
      if ((C.state().open || C.state().psOpen) && t.closest('.quiz-edit')) {
        e.preventDefault();
        _done();
      }
      return;
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && U.menu && t.closest('.qz-menu')) {
      e.preventDefault();
      let items = Array.from(
        /** @type {HTMLElement} */ (_mount()).querySelectorAll('.qz-menu [role^="menuitem"]:not([disabled])'),
      );
      let i = items.indexOf(t);
      let next = /** @type {HTMLElement} */ (
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]
      );
      if (next) next.focus();
    }
  }

  /* The mount is new with each form: it is given its key listener when the
     focus first comes into it, as it must before any key reaches it. */
  /** @type {WeakSet<HTMLElement>} */
  let keyed = new WeakSet();
  function _onFocus() {
    let m = _mount();
    if (!m || keyed.has(m)) return;
    keyed.add(m);
    m.addEventListener('keydown', _onKey);
  }

  /** @param {MouseEvent} e */
  function _onDown(e) {
    let t = /** @type {HTMLElement} */ (e.target);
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

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { QuizCreatorKeys });
