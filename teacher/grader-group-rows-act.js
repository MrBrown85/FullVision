// @ts-check
/* grader-group-rows-act.js — What the teacher does on a piece whose rows split (G3; teacher/grader-group-rows.js
   says what is drawn and why): a level or − | + in a member's line, choosing a member (their pages), a member's
   own comment, ⋯ on a row (Grade <Name> Separately: apart on that row) and on a line apart (Back to Group Grade,
   asked first when it would move a mark, then offered back with Undo), and the keys: 1 to 4 and + or − on a line,
   or on a row Graded Individually for the member chosen; ↓ and ↑ across every row and line; Escape closes a menu.
   Listeners are bound once to the grader's dialog; each answers only for its own controls ([data-gr]) and leaves
   every other click and key to the grader as before. */
/** @type {any} */ (window).GraderRowActs = (function () {
  'use strict';
  var W = /** @type {any} */ (window);
  /** The Assignments page's state, handed over by each draw. @type {any} */
  var _ps = null;
  /** The dialogs listened to: kept off the markup, which stays as it was. */
  var _bound = new WeakSet();

  /* The grader on a group whose rows split, or null. */
  function _ctx() {
    var g = _ps && _ps._grader;
    if (!g) return null;
    var cid = _ps.activeCourse;
    var a = _assessmentById(cid, g.aid);
    var view = a && _ps.focusStudentId ? W.AssignGraderParts._graderGroupView(cid, a, _ps.focusStudentId) : null;
    return view && W.GraderGroupRows.on(cid, a) ? { g: g, cid: cid, a: a, view: view } : null;
  }
  function _name(cid, sid, full) {
    var st = getStudents(cid).find(function (s) {
      return s.id === sid;
    });
    return st ? (full ? displayNameWithLast(st) : displayNameFirst(st)) : '';
  }

  /* Draw again, then put the focus on `sel` (in the dialog) when given. */
  function _redraw(sel) {
    W.PageAssignments.render();
    var g = _ps && _ps._grader;
    var to = sel && g && g.overlay.querySelector(sel);
    if (to && !to.disabled) to.focus({ preventScroll: true });
  }
  function _lineSel(sid, rowId, inner) {
    return '.gf-line[data-sid="' + sid + '"][data-row="' + CSS.escape(rowId) + '"] ' + inner;
  }

  /* Undo for a change just made: the scores put back, after `first` (what else to put back first). */
  function _offerUndo(cid, message, before, first) {
    var after = structuredClone(getScores(cid));
    showUndoToast(
      message,
      function () {
        _ps._fillUndoOpen = false;
        if (first) first();
        Grader.undo(cid, before, after);
        refreshSidebarGrades();
        _redraw(null);
      },
      function () {
        _ps._fillUndoOpen = false;
      },
    );
    _ps._fillUndoOpen = true;
  }

  /* A level in a member's line: picking the one they hold clears it (with Undo), as the grader's levels do. */
  function setLevel(c, sid, rowId, level, sel) {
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
  function setMod(c, sid, rowId, mod, sel) {
    var now = W.GraderGroupRows.held(c.cid, sid, c.a.id, rowId);
    if (!now.level || isScoreLocked(c.cid, sid, c.a.id) || W.GraderRowKinds.scaled(c.cid, c.a)) return;
    var next = now.mod === mod ? 0 : mod;
    if (normalizeScoreMod(now.level, next) !== next) return;
    Grader.setPlusMinus(c.cid, sid, c.a.id, rowId, now.level, next);
    refreshSidebarGrades(sid);
    _redraw(sel);
  }

  /* Grade <Name> Separately on one row: they keep what they hold and are marked on their own for it. */
  function apart(c, sid, rowId) {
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

  /* What `sid` holds on `rowId`, in words: "Developing +", or a rubric's own column ("5 Proficient"). */
  function _markWords(c, sid, rowId) {
    var rubric = W.GraderRowKinds.scaled(c.cid, c.a);
    if (rubric) {
      var k = W.GraderRowKinds.now(c.cid, c.a, sid, rowId).k;
      return k ? W.RubricScale.label(rubric, k) : '';
    }
    var held = W.GraderGroupRows.held(c.cid, sid, c.a.id, rowId);
    return scoreLevelText(held.level, held.mod);
  }
  /* `sid`'s comments on `rowId`: a criterion's comment and Went Beyond, or a competency's comment. */
  function _rowNotes(c, sid, rowId) {
    var crit = _rubricCriterionById(c.cid, c.a, rowId);
    if (!crit) return { tag: getTagComment(c.cid, sid, c.a.id, rowId) || '' };
    return {
      work: getRubricCriterionComment(c.cid, sid, c.a.id, crit) || '',
      beyond: getRubricCriterionBeyond(c.cid, sid, c.a.id, crit) || '',
    };
  }
  /* Undo of Back to Group Grade on a row: `sid`'s own comments there as they were. Each is written, '' to clear,
     because the level's own write sends a comment they do not hold as null, which keeps the server's (the group's
     copied there). */
  function _putNotesBack(c, sid, rowId, was) {
    Object.keys(was).forEach(function (kind) {
      W.GraderRowKinds.saveNote(c.cid, c.a, sid, rowId, kind, was[kind]);
    });
  }
  /* What Back to Group Grade on one row would move, as a sentence: "Jordan’s Developing on Simulation becomes
     Group 2’s Proficient." '' when nothing would (then it is not asked). */
  function backWordsOnRow(c, sid, rowId) {
    var from = backToGroupOnRowSource(c.cid, c.a.id, sid, rowId);
    if (!from || _groupRowValue(c.cid, c.a, from, rowId) === _groupRowValue(c.cid, c.a, sid, rowId)) return '';
    var R = W.GraderGroupRows;
    var row = R.rowName(c.cid, c.a, rowId);
    var first = _name(c.cid, sid, false);
    var was = _markWords(c, sid, rowId);
    var will = _markWords(c, from, rowId);
    if (!was) return first + ' takes ' + c.view.label + '’s ' + (will || 'mark') + ' on ' + row + '.';
    if (was === will) return first + '’s comments on ' + row + ' become ' + c.view.label + '’s.';
    return first + '’s ' + was + ' on ' + row + ' becomes ' + c.view.label + '’s ' + (will || 'blank row') + '.';
  }
  /* Back to Group Grade on one row: asked first when it moves a mark; Undo puts them apart again as they were. */
  function back(c, sid, rowId) {
    c.g.rowsMenu = null;
    var aid = c.a.id;
    var row = W.GraderGroupRows.rowName(c.cid, c.a, rowId);
    var go = function () {
      var before = structuredClone(getScores(c.cid));
      var ticks = getRubricCheckIds(c.cid, sid, aid).slice();
      var notes = _rowNotes(c, sid, rowId);
      if (!Grader.apartOnRow(c.cid, aid, sid, rowId, false)) {
        c.g.rowsNotice =
          _name(c.cid, sid, true) + ' could not go back to the group’s grade. Close the grader and try again.';
        return _redraw('.gf-refused');
      }
      c.g.rowsNotice = '';
      refreshSidebarGrades(sid);
      _redraw(null);
      _offerUndo(c.cid, _name(c.cid, sid, true) + ' Back to Group Grade on ' + row, before, function () {
        Grader.apartOnRow(c.cid, aid, sid, rowId, true);
        _putNotesBack(c, sid, rowId, notes);
        var now = getRubricCheckIds(c.cid, sid, aid);
        var a = _assessmentById(c.cid, aid);
        now.concat(ticks).forEach(function (/** @type {string} */ id) {
          if (_groupCheckRow(c.cid, a, id) !== rowId) return;
          var want = ticks.indexOf(id) >= 0;
          if (want !== now.indexOf(id) >= 0) Grader.setTick(c.cid, sid, aid, id, want);
        });
      });
    };
    var words = backWordsOnRow(c, sid, rowId);
    if (!words) return go();
    // The question names the piece (docs/design.md, Ask first).
    var ask = 'Back to Group Grade on ' + row + ' in ' + (c.a.title || 'This Assignment') + '?';
    showConfirm(ask, words, 'Back to Group Grade', 'primary', go);
  }

  /* The whole-student Back to Group Grade's sentence (AssignGraderParts): on a piece whose rows split, the rows
     Graded Individually stay the student's own. */
  function backWords(cid, a, first, label) {
    var today = first + '’s own levels, comments and Overall Comment will be replaced by ' + label + '’s.';
    if (!W.GraderGroupRows.on(cid, a)) return today;
    return (
      first +
      '’s levels and comments on the group’s rows, and Overall Comment, will be replaced by ' +
      label +
      '’s. Rows graded for each student stay ' +
      first +
      '’s own.'
    );
  }

  /* ── Events ─────────────────────────────────────────────── */

  /* A click elsewhere closes a menu where it is, without a draw: the click itself is the grader's. */
  function _closeMenus(c) {
    c.g.rowsMenu = null;
    c.g.overlay.querySelectorAll('.gf-menu').forEach(function (/** @type {Element} */ el) {
      el.remove();
    });
    c.g.overlay.querySelectorAll('.gf-more-wrap [aria-expanded="true"]').forEach(function (/** @type {Element} */ el) {
      el.setAttribute('aria-expanded', 'false');
    });
  }

  function _onClick(e) {
    var c = _ctx();
    if (!c) return;
    var btn = e.target.closest('[data-gr]');
    var menu = c.g.rowsMenu;
    if (!btn) {
      if (menu && !e.target.closest('.gf-menu')) _closeMenus(c);
      return;
    }
    var line = btn.closest('.gf-line');
    var sid = line ? line.dataset.sid : btn.dataset.sid;
    var host = btn.closest('[data-row]');
    var rowId = host && host.dataset.row;
    var what = btn.dataset.gr;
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
      return _redraw(open ? null : '.gf-menu [role="menuitem"]');
    }
    if (what === 'apart') return apart(c, sid, rowId);
    if (what === 'back') return back(c, sid, rowId);
  }

  /* A member's own comment, saved as the box is left, when it changed. */
  function _onFocusOut(e) {
    var box = e.target;
    if (!box || !box.matches || !box.matches('textarea[data-gr-note]')) return;
    var c = _ctx();
    if (!c) return;
    var sid = box.dataset.sid;
    var rowId = box.dataset.row;
    var kind = box.dataset.grNote || 'own';
    if (kind === 'own' && !_rubricCriterionById(c.cid, c.a, rowId)) kind = 'tag';
    if (!W.GraderRowKinds.saveNote(c.cid, c.a, sid, rowId, kind, box.value.trim())) return;
    if (kind === 'work' || kind === 'beyond') return;
    var sec = box.closest('.gf-each');
    var chip = sec && sec.querySelector('.rsg-crit-comment');
    if (chip)
      chip.classList.toggle('has-comment', !!sec.querySelector('textarea[data-gr-note]:not(:placeholder-shown)'));
  }

  /* ↓ and ↑: every row's card and every member's line (its name), in order; from a group's line or a row Graded
     Individually, the next one after or before it. */
  function _step(c, t, down) {
    var body = c.g.overlay.querySelector('.grader-body');
    /** @type {any[]} */
    var stops = Array.prototype.slice.call(
      body ? body.querySelectorAll('.grdt-crit[tabindex="0"], .grdl-card[tabindex="0"], button.gf-who') : [],
    );
    var line = t.closest('.gf-line');
    var from = (line && line.querySelector('button.gf-who')) || t;
    var i = stops.indexOf(from);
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
  function _onTick(e) {
    var box = e.target;
    if (!box || !box.matches || !box.matches('input[data-gr-tick]')) return;
    var c = _ctx();
    if (!c) return;
    var sid = box.dataset.sid;
    var id = box.dataset.grTick;
    c.g.rowsNotice = '';
    if (!W.GraderRowKinds.tick(c.cid, c.a, sid, box.dataset.row, id, box.checked)) box.checked = !box.checked;
    _redraw('input[data-gr-tick="' + CSS.escape(id) + '"][data-sid="' + CSS.escape(sid) + '"]');
  }
  function _onKey(e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target;
    if (!t || !t.closest || /^(TEXTAREA|INPUT|SELECT)$/.test(t.tagName)) return;
    var level = /^[1-6]$/.test(e.key) ? Number(e.key) : 0;
    var mod = e.key === '+' || e.key === '=' ? 1 : e.key === '-' || e.key === '_' ? -1 : 0;
    // Rows that cannot be read take no keys (the copy would not reach the group).
    if (t.closest('.gf-blocked') && (level || mod)) return e.preventDefault();
    var c = _ctx();
    if (!c) return;
    if (e.key === 'Escape' && c.g.rowsMenu) {
      e.preventDefault();
      var m = c.g.rowsMenu;
      c.g.rowsMenu = null;
      return _redraw(
        m.sid
          ? _lineSel(m.sid, m.row, '[data-gr="apart-menu"]')
          : '[data-gr="row-menu"][data-row="' + CSS.escape(m.row) + '"]',
      );
    }
    var inMenu = t.closest('.gf-menu');
    if (inMenu && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      var items = Array.prototype.slice.call(inMenu.querySelectorAll('[role="menuitem"]'));
      var next = items[(items.indexOf(t) + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length];
      if (next) next.focus();
      return;
    }
    var line = t.closest('.gf-line[data-sid]');
    var each = !line && t.matches('.gf-each') ? t : null;
    if (
      (e.key === 'ArrowDown' || e.key === 'ArrowUp') &&
      !e.shiftKey &&
      (line || t.matches('.grdt-crit, .grdl-card'))
    ) {
      e.preventDefault();
      return _step(c, t, e.key === 'ArrowDown');
    }
    if (level) level = W.GraderRowKinds.keyOf(c.cid, c.a, e.key);
    if (!(level || mod) || !(line || each)) return;
    e.preventDefault();
    var sid = line ? line.dataset.sid : W.GraderGroupRows.workSid(_ps);
    var rowId = line ? line.dataset.row : each.dataset.critid || each.dataset.tag;
    var sel = line && t.matches('.gf-who') ? _lineSel(sid, rowId, '.gf-who') : null;
    if (level)
      setLevel(c, sid, rowId, level, sel || _lineSel(sid, rowId, '[data-gr="level"][data-level="' + level + '"]'));
    else setMod(c, sid, rowId, mod, sel || _lineSel(sid, rowId, '[data-gr="mod"][data-mod="' + mod + '"]'));
  }

  /* Once for each grader dialog; `ps` is kept fresh by every draw. */
  function bind(dialog, ps) {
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
    back: back,
    backWords: backWords,
    backWordsOnRow: backWordsOnRow,
    bind: bind,
    setLevel: setLevel,
    setMod: setMod,
  };
})();
