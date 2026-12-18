// @ts-check
/* grader-group-rows-act.js — What the teacher does on a piece whose rows split (G3; teacher/grader-group-rows.js
   says what is drawn and why): a level or − | + in a member's line, choosing a member (their pages), a member's
   own comment, ⋯ on a row (Grade <Name> Separately: apart on that row) and on a line apart (Back to Group Grade,
   GraderRowBack's), and the keys: 1 to 4 (1 to 6 on a Six-Point rubric) and + or − on a line, on a row Graded
   Individually for the member chosen, on a group's row the lead is apart on for the group's line (never the lead);
   ↓ and ↑ across every row and line; Escape closes a menu (← and → stay the grader's: the next student).
   Listeners are bound once to the grader's dialog; each answers only for its own controls ([data-gr]) and leaves
   every other click and key to the grader as before. */
export type RowCtx = import('../types/strict/L0-07').L007RowCtx;

export const GraderRowActs = (function () {
  'use strict';
  var W = window;
  /** The Assignments page's state, handed over by each draw.*/
  var _ps: GraderPageState | null = null;
  /** The dialogs listened to: kept off the markup, which stays as it was. */
  var _bound = new WeakSet();

  /* The grader on a group whose rows split, or null. */
  function _ctx() {
    var g = _ps && _ps._grader;
    if (!g) return null;
    var cid = _ps!.activeCourse;
    var a = _assessmentById(cid, g.aid);
    var view = a && _ps!.focusStudentId ? W.AssignGraderParts._graderGroupView(cid, a, _ps!.focusStudentId) : null;
    return view && W.GraderGroupRows.on(cid, a) ? { g: g, cid: cid, a: a, view: view } : null;
  }
  function _name(cid: string, sid: string, full: boolean) {
    var st = getStudents(cid).find(function (s: FvStudent) {
      return s.id === sid;
    });
    return st ? (full ? displayNameWithLast(st) : displayNameFirst(st)) : '';
  }

  /* Draw again, then put the focus on `sel` (in the dialog) when given. */
  function _redraw(sel: string | null) {
    W.PageAssignments.render();
    var g = _ps && _ps._grader;
    var to = sel && g && g.overlay.querySelector<HTMLButtonElement>(sel);
    if (to && !to.disabled) to.focus({ preventScroll: true });
  }
  function _lineSel(sid: string, rowId: string, inner: string) {
    return '.gf-line[data-sid="' + sid + '"][data-row="' + CSS.escape(rowId) + '"] ' + inner;
  }

  /* Undo for a change just made: the scores put back, after `first` (what else to put back first). */
  function _offerUndo(
    cid: string,
    message: string,
    before: Record<string, FvScoreEntry[]>,
    first: (() => void) | null,
  ) {
    var after = structuredClone(getScores(cid));
    showUndoToast(
      message,
      function () {
        _ps!._fillUndoOpen = false;
        if (first) first();
        Grader.undo(cid, before, after);
        refreshSidebarGrades();
        _redraw(null);
      },
      function () {
        _ps!._fillUndoOpen = false;
      },
    );
    _ps!._fillUndoOpen = true;
  }

  /* A level in a member's line: picking the one they hold clears it (with Undo), as the grader's levels do. */
  function setLevel(c: RowCtx, sid: string, rowId: string, level: number, sel: string | null) {
    if (isScoreLocked(c.cid, sid, c.a.id)) return;
    var next = W.GraderRowKinds.now(c.cid, c.a, sid, rowId).k === level ? 0 : level;
    var before = next ? null : structuredClone(getScores(c.cid));
    c.g.rowsNotice = '';
    W.GraderRowKinds.write(c.cid, c.a, sid, rowId, next);
    refreshSidebarGrades(sid);
    _redraw(sel);
    if (before) _offerUndo(c.cid, 'Score cleared', before, null);
  }
  /* − or + on the level a member holds; again takes it off. */
  function setMod(c: RowCtx, sid: string, rowId: string, mod: number, sel: string | null) {
    var now = W.GraderGroupRows.held(c.cid, sid, c.a.id, rowId);
    if (!now.level || isScoreLocked(c.cid, sid, c.a.id) || W.GraderRowKinds.scaled(c.cid, c.a)) return;
    var next = now.mod === mod ? 0 : mod;
    if (normalizeScoreMod(now.level, next) !== next) return;
    Grader.setPlusMinus(c.cid, sid, c.a.id, rowId, now.level, next);
    refreshSidebarGrades(sid);
    _redraw(sel);
  }

  /* Grade <Name> Separately on one row: they keep what they hold and are marked on their own for it. */
  function apart(c: RowCtx, sid: string, rowId: string) {
    c.g.rowsMenu = null;
    var ok = Grader.apartOnRow(c.cid, c.a.id, sid, rowId, true);
    c.g.rowsNotice = ok
      ? ''
      : _name(c.cid, sid, true) +
        ' could not be graded separately on ' +
        W.GraderGroupRows.rowName(c.cid, c.a, rowId) +
        '. Close the grader and try again once the class has loaded.';
    _redraw(ok ? _lineSel(sid, rowId, '.gf-who') : '.gf-refused');
  }

  /* ── Events ─────────────────────────────────────────────── */

  /* An open menu stays in view: it opens upward when it would run under the bottom of the rubric's column (the
     Overall Comment below it) and there is room above, else the column scrolls to show it. */
  function _fitMenu(c: RowCtx) {
    var menu = c.g.overlay.querySelector('.gf-menu');
    if (!menu) return;
    var box = menu.getBoundingClientRect();
    var scroller = menu.parentElement;
    while (scroller && scroller !== c.g.overlay && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY))
      scroller = scroller.parentElement;
    var area = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    if (box.bottom <= Math.min(area.bottom, window.innerHeight)) return;
    var wrap = (menu.parentElement as HTMLElement).getBoundingClientRect();
    if (wrap.top - box.height - 4 >= Math.max(area.top, 0)) menu.classList.add('is-up');
    else menu.scrollIntoView({ block: 'nearest' });
  }

  /* A click elsewhere closes a menu where it is, without a draw: the click itself is the grader's. */
  function _closeMenus(c: RowCtx) {
    c.g.rowsMenu = null;
    c.g.overlay.querySelectorAll('.gf-menu').forEach(function (el: Element) {
      el.remove();
    });
    c.g.overlay.querySelectorAll('.gf-more-wrap [aria-expanded="true"]').forEach(function (el: Element) {
      el.setAttribute('aria-expanded', 'false');
    });
  }

  function _onClick(e: MouseEvent) {
    var c = _ctx();
    if (!c) return;
    var btn: HTMLElement | null = (e.target as HTMLElement).closest('[data-gr]');
    var menu = c.g.rowsMenu;
    if (!btn) {
      if (menu && !(e.target as HTMLElement).closest('.gf-menu')) _closeMenus(c);
      return;
    }
    var line: HTMLElement | null = btn.closest('.gf-line');
    var sid = (line ? line.dataset.sid : btn.dataset.sid) as string;
    var host: HTMLElement | null = btn.closest('[data-row]');
    var rowId = (host && host.dataset.row) as string;
    var what = btn.dataset.gr as string;
    var again = _lineSel(sid, rowId, '[data-gr="' + what + '"][data-' + what + '="' + btn.dataset[what] + '"]');
    if (what === 'level') return setLevel(c, sid, rowId, Number(btn.dataset.level), again);
    if (what === 'mod') return setMod(c, sid, rowId, Number(btn.dataset.mod), again);
    if (what === 'who') {
      c.g.rowsMember = sid;
      return _redraw(_lineSel(sid, rowId, '.gf-who'));
    }
    if (what === 'row-menu' || what === 'apart-menu') {
      var open = !!menu && menu.row === rowId && (menu.sid || null) === (what === 'apart-menu' ? sid : null);
      c.g.rowsMenu = open ? null : { row: rowId, sid: what === 'apart-menu' ? sid : null };
      _redraw(open ? null : '.gf-menu [role="menuitem"]');
      return _fitMenu(c);
    }
    if (what === 'apart') return apart(c, sid, rowId);
    if (what === 'back') return W.GraderRowBack.back(c, sid, rowId);
  }

  /* A member's own comment, saved as the box is left, when it changed. */
  function _onFocusOut(e: FocusEvent) {
    var box = e.target as HTMLTextAreaElement | null;
    if (!box || !box.matches || !box.matches('textarea[data-gr-note]')) return;
    var c = _ctx();
    if (!c) return;
    var sid = box.dataset.sid as string;
    var rowId = box.dataset.row as string;
    var kind = box.dataset.grNote || 'own';
    if (kind === 'own' && !_rubricCriterionById(c.cid, c.a, rowId)) kind = 'tag';
    if (!W.GraderRowNotes.saveNote(c.cid, c.a, sid, rowId, kind, box.value.trim())) return;
    var sec: HTMLElement | null = box.closest('.gf-each, .gf-lead-apart');
    var chip = sec && sec.querySelector('.rsg-crit-comment');
    var boxes = sec ? Array.prototype.slice.call(sec.querySelectorAll('textarea[data-gr-note]')) : [];
    if (chip)
      chip.classList.toggle(
        'has-comment',
        boxes.some(function (el: HTMLInputElement) {
          return !!el.value.trim();
        }),
      );
  }

  /* ↓ and ↑: every row's card and every member's line (its name), in order; from a group's line or a row Graded
     Individually, the next one after or before it. */
  function _step(c: RowCtx, t: HTMLElement, down: boolean) {
    var body = c.g.overlay.querySelector('.grader-body');
    var stops: HTMLElement[] = Array.prototype.slice.call(
      body ? body.querySelectorAll('.grdt-crit[tabindex="0"], .grdl-card[tabindex="0"], button.gf-who') : [],
    );
    var line = t.closest('.gf-line');
    var from = (line && line.querySelector('button.gf-who')) || t;
    var i = stops.indexOf(from as HTMLElement);
    var to = i >= 0 ? stops[i + (down ? 1 : -1)] : null;
    if (i < 0) {
      var after = stops.filter(function (el) {
        return !!(from.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
      var before = stops.filter(function (el) {
        return !!(from.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING) && !el.contains(from);
      });
      to = down ? after[0] : before[before.length - 1];
    }
    if (!to) return;
    to.focus({ preventScroll: true });
    to.scrollIntoView({ block: 'nearest' });
  }

  /* A box on a member's own checklist: their tick, their level. */
  function _onTick(e: Event) {
    var box = e.target as HTMLInputElement | null;
    if (!box || !box.matches || !box.matches('input[data-gr-tick]')) return;
    var c = _ctx();
    if (!c) return;
    var sid = box.dataset.sid as string;
    var id = box.dataset.grTick as string;
    c.g.rowsNotice = '';
    if (!W.GraderRowKinds.tick(c.cid, c.a, sid, box.dataset.row as string, id, box.checked)) box.checked = !box.checked;
    _redraw('input[data-gr-tick="' + CSS.escape(id) + '"][data-sid="' + CSS.escape(sid) + '"]');
  }
  /* Escape closes a menu; ↓ and ↑ go through its items. True when the key was the menu's. */
  function _menuKey(c: RowCtx, t: HTMLElement, e: KeyboardEvent) {
    if (e.key === 'Escape' && c.g.rowsMenu) {
      e.preventDefault();
      var m = c.g.rowsMenu;
      c.g.rowsMenu = null;
      _redraw(
        m.sid
          ? _lineSel(m.sid, m.row, '[data-gr="apart-menu"]')
          : '[data-gr="row-menu"][data-row="' + CSS.escape(m.row) + '"]',
      );
      return true;
    }
    var inMenu = t.closest('.gf-menu');
    if (!inMenu || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return false;
    e.preventDefault();
    var items = Array.prototype.slice.call(inMenu.querySelectorAll('[role="menuitem"]'));
    var next = items[(items.indexOf(t) + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length];
    if (next) next.focus();
    return true;
  }
  function _onKey(e: KeyboardEvent) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target as HTMLElement | null;
    if (!t || !t.closest || /^(TEXTAREA|INPUT|SELECT)$/.test(t.tagName)) return;
    var level = /^[1-6]$/.test(e.key) ? Number(e.key) : 0;
    var mod = e.key === '+' || e.key === '=' ? 1 : e.key === '-' || e.key === '_' ? -1 : 0;
    // Rows that cannot be read take no keys (the copy would not reach the group).
    if (t.closest('.gf-blocked') && (level || mod)) return e.preventDefault();
    var c = _ctx();
    if (!c) return;
    if (_menuKey(c, t, e)) return;
    var line: HTMLElement | null = t.closest('.gf-line[data-sid]');
    // A row Graded Individually takes keys for the member chosen; a group's row the lead is apart on, for the group's
    // line (`data-gf-for`), or none when everyone is apart on it: never for the lead.
    var each = !line && t.matches('.gf-each') ? t : null;
    var group = !line && !each && t.matches('.gf-lead-apart') ? t : null;
    if (group && (level || mod)) {
      e.preventDefault();
      if (!group.getAttribute('data-gf-for')) return;
    }
    if (
      (e.key === 'ArrowDown' || e.key === 'ArrowUp') &&
      !e.shiftKey &&
      (line || t.matches('.grdt-crit, .grdl-card'))
    ) {
      e.preventDefault();
      return _step(c, t, e.key === 'ArrowDown');
    }
    if (level) level = W.GraderRowKinds.keyOf(c.cid, c.a, e.key);
    var card = each || group;
    if (!(level || mod) || !(line || card)) return;
    e.preventDefault();
    var sid = (
      line ? line.dataset.sid : group ? group.getAttribute('data-gf-for') : W.GraderGroupRows.workSid(_ps)
    ) as string;
    var rowId = (
      line ? line.dataset.row : (card as HTMLElement).dataset.critid || (card as HTMLElement).dataset.tag
    ) as string;
    var sel = line && t.matches('.gf-who') ? _lineSel(sid, rowId, '.gf-who') : null;
    if (level)
      setLevel(c, sid, rowId, level, sel || _lineSel(sid, rowId, '[data-gr="level"][data-level="' + level + '"]'));
    else setMod(c, sid, rowId, mod, sel || _lineSel(sid, rowId, '[data-gr="mod"][data-mod="' + mod + '"]'));
  }

  /* Once for each grader dialog; `ps` is kept fresh by every draw. */
  function bind(dialog: HTMLElement, ps: GraderPageState) {
    _ps = ps;
    if (_bound.has(dialog)) return;
    _bound.add(dialog);
    dialog.addEventListener('click', _onClick);
    dialog.addEventListener('focusout', _onFocusOut);
    dialog.addEventListener('change', _onTick);
    dialog.addEventListener('keydown', _onKey);
  }

  return {
    apart: apart,
    bind: bind,
    nameOf: _name,
    offerUndo: _offerUndo,
    redraw: _redraw,
    setLevel: setLevel,
    setMod: setMod,
  };
})();

window.GraderRowActs = GraderRowActs; // bridge until the classic files that read it import it
