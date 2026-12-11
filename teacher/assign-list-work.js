// @ts-check
/* assign-list-work.js — Bulk Edit's student-work columns: Students Send and Late Work.

   Shown only in a class with Send Work on (offered). Students Send moved here
   from teacher/assign-list.js; Late Work is new (docs/plans/assignments-calendar-plan.md,
   slice A1; board "Bulk Edit: Late Work Column"):

   - The Late Work cell is a menu button showing the piece's setting ("Yes,
     Marked Late", "Until Feb 7", "No"); its menu holds shared/late-work.js's
     choices, each with its icon. "Until a Day…" opens a date field (the
     piece's own day, else empty) whose earliest day is the due date; the day
     is saved when the teacher commits it, and Esc puts the cell back. Each
     change has the bar's Undo line. The cell is empty for a piece that takes
     nothing or has no due date, unless it is closed. Under it, "Closed" only
     while students cannot send to it today.
   - The Closed chip in the List's filters (while a piece is closed, or it is
     on) lists only those pieces, with one action above the rows: Reopen
     These N, Marked Late, which the bar's Undo puts back.

   The menu is a card menu (teacher/card-menu.js: arrows, Esc, a click
   elsewhere), placed against the window here because the table scrolls
   sideways. AssignList draws these cells and calls listen(); a change draws
   the page again through AssignList.redraw, focus kept by data-alv-f. */
export const AssignListWork = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var SEND = [
    { value: 'nothing', label: 'Nothing' },
    { value: 'photos', label: 'Photos' },
    { value: 'photos_files', label: 'Photos and Files' },
  ];
  var CHEVRON =
    '<svg aria-hidden="true" focusable="false" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3.5l3 3 3-3"/></svg>';

  /** @type {string | null} */
  var _cid = null;
  // The piece whose Late Work shows its date field, and the closed pieces shown at the last draw.
  /** @type {string | null} */
  var _editing = null;
  /** @type {string[]} */
  var _closed = [];

  /** @param {string} cid */
  function offered(cid) {
    return (
      !!G.CmStudentPage &&
      typeof G.CmStudentPage.workSettings === 'function' &&
      G.CmStudentPage.workSettings(cid).send_work === true &&
      typeof G.getAssessmentStudentWork === 'function'
    );
  }

  /* What students send for each of `ids`, as the form's Student Work card
     saves it (Who Sends is Each Student for individual work). */
  /** @param {string} cid @param {string[]} ids @param {string} value */
  function setSend(cid, ids, value) {
    /** @type {Record<string, any>} */
    var before = {};
    var list = G.getAssessments(cid);
    ids.forEach(function (id) {
      var a = list.find(function (/** @type {any} */ x) {
        return x && x.id === id;
      });
      if (!a) return;
      var w = G.getAssessmentStudentWork(cid, id);
      before[id] = w.students_send;
      var next = Object.assign({}, w, { students_send: value });
      if (!a.collaboration || a.collaboration === 'individual') next.group_work = 'each';
      G.saveAssessmentStudentWork(cid, id, next);
    });
    return before;
  }

  /* ── Drawing ─────────────────────────────────────────────── */
  /** @param {string} cid */
  function th(cid) {
    if (cid !== _cid) _editing = null;
    _cid = cid;
    return '<th scope="col" class="alv-plain">Students Send</th><th scope="col" class="alv-plain alv-late-col">Late Work</th>';
  }

  /** @param {string} id @param {string} k */
  function _f(id, k) {
    return ' data-alv-f="' + G.esc(id) + ':' + k + '"';
  }

  /** @param {string} cid @param {any} a */
  function _sendHtml(cid, a) {
    var send = G.getAssessmentStudentWork(cid, a.id).students_send || 'nothing';
    return (
      '<td><select class="alv-cell' +
      (send === 'nothing' ? ' is-empty' : '') +
      '" data-alv-k="send"' +
      _f(a.id, 'send') +
      ' aria-label="Students send">' +
      SEND.map(function (s) {
        return (
          '<option value="' + s.value + '"' + (s.value === send ? ' selected' : '') + '>' + G.esc(s.label) + '</option>'
        );
      }).join('') +
      '</select></td>'
    );
  }

  /* The cell's menu: the choices offered for the piece, its own checked. */
  // html-safe: values and labels through esc; ids are ours
  /** @param {string} cid @param {any} a */
  function _lateItemsHtml(cid, a) {
    var LW = G.LateWork;
    var now = LW.chosen(cid, a);
    return LW.CHOICES.filter(function (/** @type {any} */ c) {
      return LW.offered(cid, a, c);
    })
      .map(function (/** @type {any} */ c) {
        return (
          '<button type="button" role="menuitemradio" aria-checked="' +
          (c.value === now) +
          '" class="assess-menu-item alv-late-item" data-alv-late-pick="' +
          G.esc(c.value) +
          '"' +
          _f(a.id, 'late-' + c.value) +
          '>' +
          LW.icon(c) +
          '<span>' +
          G.esc(LW.choiceLabel(cid, a.id, c)) +
          '</span></button>'
        );
      })
      .join('');
  }

  /* The Late Work cell's inside: the menu button, or the date field. */
  // html-safe: words and labels through esc; ids are ours; dates are YYYY-MM-DD
  /** @param {string} cid @param {any} a */
  function lateCellHtml(cid, a) {
    var LW = G.LateWork;
    var out = '';
    // A closed piece shows its setting even with no due date, so the teacher sees why.
    var shown = LW.applies(cid, a) || LW.closedNow(cid, a);
    if (shown && _editing === a.id) {
      out +=
        '<input type="date" class="alv-cell alv-date alv-late-date" data-alv-late-day' +
        _f(a.id, 'until') +
        ' min="' +
        G.esc(String(a.dueDate || a.due_date || '').slice(0, 10)) +
        '" value="' +
        G.esc(LW.untilDay(cid, a.id)) +
        '" aria-label="Last day for late work">';
    } else if (shown) {
      var words = LW.words(cid, a.id);
      out +=
        '<span class="assess-menu-wrap alv-late-wrap"><button type="button" class="alv-cell alv-late-btn" data-action="toggleCardMenu" data-alv-late-open aria-haspopup="menu" aria-expanded="false"' +
        _f(a.id, 'late') +
        ' aria-label="Late work: ' +
        G.esc(LW.fullWords(cid, a.id)) +
        '" title="' +
        G.esc(LW.fullWords(cid, a.id)) +
        '"><span class="alv-late-words">' +
        G.esc(words) +
        '</span>' +
        CHEVRON +
        '</button><div class="assess-menu alv-late-menu" role="menu" aria-label="Late Work" hidden>' +
        _lateItemsHtml(cid, a) +
        '</div></span>';
    }
    if (LW.closedNow(cid, a)) out += '<span class="alv-sub alv-warn">Closed</span>';
    return out;
  }

  /* The row's two cells, Students Send then Late Work. */
  // html-safe: see _sendHtml and lateCellHtml
  /** @param {string} cid @param {any} a */
  function cellsHtml(cid, a) {
    return _sendHtml(cid, a) + '<td class="alv-late-col" data-alv-late-cell>' + lateCellHtml(cid, a) + '</td>';
  }

  /* The Closed chip: while a piece is closed, or it is on. */
  /** @param {string} cid @param {boolean} on @param {any[]} all */
  function closedChip(cid, on, all) {
    if (
      !offered(cid) ||
      !(
        on ||
        all.some(function (a) {
          return G.LateWork.closedNow(cid, a);
        })
      )
    )
      return '';
    return (
      '<label class="alv-fchip alv-fchip-check' +
      (on ? ' is-on' : '') +
      '"><input type="checkbox" data-alv-filter="closed" data-alv-f="f:closed"' +
      (on ? ' checked' : '') +
      '><span>Closed</span></label>'
    );
  }

  /* Above the rows while Closed is on: Reopen These N, Marked Late. */
  /** @param {string} cid @param {any[]} rows the rows shown while the filter is on, else none */
  function reopenHtml(cid, rows) {
    _closed = rows
      .filter(function (a) {
        return G.LateWork.closedNow(cid, a);
      })
      .map(function (a) {
        return a.id;
      });
    var n = _closed.length;
    if (!n) return '';
    return (
      '<div class="alv-bar alv-late-bar" role="group" aria-label="The closed assessments">' +
      '<button type="button" class="btn btn-primary alv-reopen" data-alv-late-reopen data-alv-f="late:reopen">' +
      G.LateWork.icon('unlock') +
      (n === 1 ? 'Reopen It, Marked Late' : 'Reopen These ' + n + ', Marked Late') +
      '</button></div>'
    );
  }

  /* ── Events ──────────────────────────────────────────────── */
  /** @param {Element} el */
  function _rowId(el) {
    var tr = /** @type {HTMLElement | null} */ (el.closest('tr[data-alv-row]'));
    return tr ? tr.dataset.alvRow || '' : '';
  }

  /** @param {string} cid @param {string} id */
  function _piece(cid, id) {
    return (G.getAssessments(cid) || []).find(function (/** @type {any} */ x) {
      return x && x.id === id;
    });
  }

  /* The open menu below its button, or above it when there is no room
     below, inside the window. */
  /** @param {HTMLElement} btn @param {HTMLElement} menu */
  function place(btn, menu) {
    var b = btn.getBoundingClientRect();
    var w = menu.offsetWidth;
    var h = menu.offsetHeight;
    var top = b.bottom + 6;
    if (top + h > window.innerHeight - 8 && b.top - 6 - h >= 8) top = b.top - 6 - h;
    menu.style.top = top + 'px';
    menu.style.left = Math.max(8, Math.min(b.left, window.innerWidth - 8 - w)) + 'px';
    menu.style.right = 'auto';
    menu.style.bottom = 'auto';
    menu.style.maxHeight = '';
  }

  function _follow() {
    document.querySelectorAll('.alv-late-menu:not([hidden])').forEach(function (m) {
      var menu = /** @type {HTMLElement} */ (m);
      var btn = /** @type {HTMLElement | null} */ (menu.previousElementSibling);
      if (btn) place(btn, menu);
    });
  }

  /** @param {MouseEvent} e */
  function _onClick(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (!t.closest || !t.closest('.alv-page') || !_cid) return;
    var cid = _cid;
    var open = /** @type {HTMLElement | null} */ (t.closest('[data-alv-late-open]'));
    if (open) {
      // teacher/page-assignments.js has opened or shut it (toggleCardMenu).
      var menu = /** @type {HTMLElement | null} */ (open.nextElementSibling);
      if (menu && !menu.hidden) place(open, menu);
      return;
    }
    var pick = /** @type {HTMLElement | null} */ (t.closest('[data-alv-late-pick]'));
    if (pick) {
      var id = _rowId(pick);
      var value = pick.dataset.alvLatePick || '';
      if (!id || !_piece(cid, id)) return;
      // Until a Day… saves nothing until a day is given (_commit).
      if (value === 'until') {
        _editing = id;
        G.AssignList.redraw(false, id + ':until');
      } else _save(cid, id, value, null, id + ':late');
      return;
    }
    if (t.closest('[data-alv-late-reopen]')) {
      var ids = _closed.slice();
      if (!ids.length) return;
      var before = G.LateWork.set(cid, ids, 'keep');
      G.AssignList.setUndo({
        text:
          (ids.length === 1 ? 'Reopened 1 assessment' : 'Reopened ' + ids.length + ' assessments') + ', Marked Late.',
        undo: function () {
          G.LateWork.restore(cid, before);
        },
      });
      G.AssignList.redraw(false, 'bulk:undo');
    }
  }

  /* One piece's Late Work saved, with the bar's Undo line, and the page
     drawn again with focus on `focus`. */
  /** @param {string} cid @param {string} id @param {string} value @param {string | null} day @param {string | null} focus */
  function _save(cid, id, value, day, focus) {
    _editing = null;
    var before = G.LateWork.set(cid, [id], value, day || undefined);
    if (before[id])
      G.AssignList.setUndo({
        text: 'Set Late Work of “' + (_piece(cid, id).title || 'Untitled') + '” to ' + G.LateWork.words(cid, id) + '.',
        undo: function () {
          G.LateWork.restore(cid, before);
        },
      });
    G.AssignList.redraw(false, focus);
  }

  /* The date field is saved only when the teacher commits it (Enter, or
     leaving it), never while typing: a draw would put the next digits in
     another part of the date. A whole day, not before the due date, is
     saved; anything else puts the cell back as it was. */
  /** @param {HTMLInputElement} el @param {string | null} focus */
  function _commit(el, focus) {
    var id = _rowId(el);
    var a = _cid ? _piece(_cid, id) : null;
    var due = a ? String(a.dueDate || a.due_date || '').slice(0, 10) : '';
    var s = a ? G.LateWork.setting(_cid, id) : null;
    if (a && s && G.LateWork.validUntil(el.value, due) && !(s.after_due === 'until' && s.accept_until === el.value))
      return _save(/** @type {string} */ (_cid), id, 'until', el.value, focus);
    _doneEditing(el, focus === id + ':late');
  }

  /* The date field goes back to the menu button, in place, so a click on
     another control still lands; `focus` puts focus on the button. */
  /** @param {HTMLElement} el @param {boolean} focus */
  function _doneEditing(el, focus) {
    var td = /** @type {HTMLElement | null} */ (el.closest('[data-alv-late-cell]'));
    var id = _rowId(el);
    _editing = null;
    if (!td || !_cid) return;
    var a = _piece(_cid, id);
    td.innerHTML = a ? lateCellHtml(_cid, a) : '';
    var btn = /** @type {HTMLElement | null} */ (td.querySelector('[data-alv-late-open]'));
    if (focus && btn) btn.focus({ preventScroll: true });
  }

  /** @param {KeyboardEvent} e */
  function _onKeydown(e) {
    var el = /** @type {HTMLElement} */ (e.target);
    if (!el || !el.dataset || !('alvLateDay' in el.dataset)) return;
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault();
    if (e.key === 'Enter') _commit(/** @type {HTMLInputElement} */ (el), _rowId(el) + ':late');
    else _doneEditing(el, true);
  }

  /* Chrome also says focus left when the field is taken away by a draw, so
     this waits a moment and acts only while the field is still there. */
  /** @param {FocusEvent} e */
  function _onFocusOut(e) {
    var el = /** @type {HTMLElement} */ (e.target);
    if (!el || !el.dataset || !('alvLateDay' in el.dataset)) return;
    var id = _rowId(el);
    setTimeout(function () {
      if (!el.isConnected || _editing !== id || document.activeElement === el) return;
      var to = /** @type {HTMLElement | null} */ (document.activeElement);
      _commit(/** @type {HTMLInputElement} */ (el), (to && to.dataset && to.dataset.alvF) || null);
    }, 0);
  }

  /** @param {(type: string, handler: (e: any) => void, options?: boolean) => void} add */
  function listen(add) {
    add('click', _onClick);
    add('keydown', _onKeydown);
    add('focusout', _onFocusOut);
    add('scroll', _follow, true);
  }

  return {
    SEND: SEND,
    offered: offered,
    setSend: setSend,
    th: th,
    cellsHtml: cellsHtml,
    lateCellHtml: lateCellHtml,
    place: place,
    closedChip: closedChip,
    reopenHtml: reopenHtml,
    listen: listen,
  };
})();

window.AssignListWork = AssignListWork; // bridge until the classic files that read it import it
