// @ts-check
/* cm-pct-edit.js — Course Percentage opens with Points and Proficiency's Edit
   (docs/DECISIONS.md, "Course Percentage locks with Points and Proficiency").

   Colin, 2026-11-29: "users shouldn't be able to just grab the percentage
   points. it should have an edit function just like the other one- maybe
   even linked. one edit button opens them both up." CmPtsEdit keeps the one
   edit: Edit, Cancel and Save on either card are its buttons. This file keeps
   what Course Percentage adds to that edit:

   - the categories as Edit found them, so Cancel puts back every name,
     weight, order and Calculation (the rows themselves stay in
     CmEditActions' _cmCatState, which saves them as it always has);
   - Show the % As and Missing Counts as 0, held until Save (Missing asks first when a grade would move, and
     offers Undo);
   - the assessments moved out of a deleted category, or given one, which
     are sent with Save and not before;
   - the question before leaving the tab, the class or Class Settings with
     changes not saved.

   Save, in order: the moved assessments, then the categories (online, in
   one moment, saveCategoriesNow), then Show the % As and the markers. If
   the categories are not saved (offline, changed on another device) nothing
   else is written and the edit stays open. Drawn by cm-pct-view.js. */
window.CmPctEdit = (function () {
  'use strict';

  /** @returns {any} */
  function A() {
    return /** @type {any} */ (window).CmEditActions;
  }
  function cat(cid) {
    return A()._cmCatState(cid);
  }
  /** What the categories were when Edit was pressed. @type {any} */
  var _snap = null;
  /** @type {{ cid: string, whole: boolean } | null} */
  var _round = null;
  /** @type {{ cid: string, zero: boolean } | null} */
  var _missing = null;
  var _busy = false;
  // Which card's buttons were pressed last: the focus goes back there.
  var _from = 'pts';

  function editing(cid) {
    return !!cid && CmPtsEdit.editing(cid);
  }
  function byOrder(a, b) {
    return a.display_order - b.display_order;
  }
  function copy(x) {
    return x == null ? null : structuredClone(x);
  }

  /* ── The categories as Edit found them ───────────────────── */
  function take(cid) {
    var st = cat(cid);
    if (!st.loaded) {
      // Edit pressed before the list arrived: taken when it is drawn (settle).
      _snap = { cid: cid, taken: false };
      return;
    }
    _snap = {
      cid: cid,
      taken: true,
      dirty: !!st.dirty,
      // Unsaved rows kept from before Edit come back as they were; with none,
      // Cancel goes back to the saved list, as the server last gave it.
      rows: st.dirty ? copy(st.rows) : null,
      keeping: !!st.keeping,
      notice: copy(st.notice),
      typed: copy(st.typed),
    };
  }
  function settle(cid) {
    if (_snap && _snap.cid === cid && !_snap.taken && cat(cid).loaded && editing(cid)) take(cid);
  }
  function open(cid) {
    _round = null;
    _missing = null;
    _busy = false;
    take(cid);
  }
  // The list changed under the edit (another device, Discard My Changes): Cancel goes back to it.
  function resnap(cid) {
    if (_snap && _snap.cid === cid) take(cid);
  }
  /* Cancel, leaving, or another class: the categories go back as Edit found
     them. After a Save there is nothing to put back (done). */
  function close() {
    var s = _snap;
    _snap = null;
    _round = null;
    _missing = null;
    _busy = false;
    if (!s || !s.taken) return;
    var st = cat(s.cid);
    st.rows = s.dirty
      ? copy(s.rows)
      : A()
          ._cmCatRowsFrom(st.opened || [])
          .sort(byOrder);
    st.dirty = s.dirty;
    st.keeping = s.keeping;
    st.notice = s.notice;
    st.typed = s.typed;
    st.moving = null;
    st.moves = null;
    A()._cmCatKeep(s.cid);
  }

  /* ── What is unsaved ─────────────────────────────────────── */
  function roundOf(cid) {
    return _round && _round.cid === cid ? _round.whole : getRoundWholePercent(cid);
  }
  function missingOf(cid) {
    return _missing && _missing.cid === cid ? _missing.zero : getMissingCountsZero(cid);
  }
  function moves(cid) {
    var m = cat(cid).moves;
    return m && Object.keys(m).length ? m : null;
  }
  function changed(cid) {
    if (!editing(cid)) return false;
    return (
      !!cat(cid).dirty ||
      !!moves(cid) ||
      roundOf(cid) !== getRoundWholePercent(cid) ||
      missingOf(cid) !== getMissingCountsZero(cid)
    );
  }
  // Save can be pressed: something changed, on either card, and the categories can be saved.
  function saveable(cid) {
    if (!editing(cid) || _busy || !(CmPtsEdit.dirty(cid) || changed(cid))) return false;
    return !cat(cid).dirty || A()._cmCatCanSave(cid);
  }
  // Typing does not redraw: both Save buttons follow it.
  function refreshSave(cid) {
    var on = saveable(cid);
    ['cm-pts-save', 'cm-pct-save'].forEach(function (id) {
      var b = /** @type {HTMLButtonElement | null} */ (document.getElementById(id));
      if (b) b.disabled = !on;
    });
  }
  function pickRound(value) {
    var cid = CmPtsEdit.selected();
    if (!editing(cid)) return;
    _round = { cid: cid, whole: value !== 'decimal' };
    CmPtsEdit.host().render();
  }
  function pickMissing(zero) {
    var cid = CmPtsEdit.selected();
    if (!editing(cid)) return;
    _missing = { cid: cid, zero: zero };
    CmPtsEdit.host().render();
  }

  /* ── Save ────────────────────────────────────────────────── */
  // A changed Calculation moves the course % of every term: with a term already ended, asked first.
  function modeChanged(cid) {
    var saved = {};
    (getCategories(cid) || []).forEach(function (c) {
      saved[c.id] = categoryCalcMode(c);
    });
    return cat(cid).rows.some(function (r) {
      return r.id && saved[r.id] && saved[r.id] !== categoryCalcMode(r);
    });
  }
  function ask(cid, go) {
    if (missingOf(cid) !== getMissingCountsZero(cid)) return CmPctMissing.ask(cid, missingOf(cid), go);
    var ended = cat(cid).dirty && modeChanged(cid) ? CmPtsEdit.host().endedTerm(cid) : null;
    if (!ended) return go();
    showConfirm(
      'Change the Course %?',
      'This changes the course % for every term, including ' +
        (ended.label || 'Term ' + ended.ordinal) +
        ', which has already ended. Report cards printed before today won’t match.',
      'Change',
      'primary',
      go,
    );
  }
  // The assessments moved while editing, in one save; the categories wait until the server has them.
  function moveNow(cid, m) {
    var arr = getAssessments(cid).map(function (a) {
      return m[a.id] ? Object.assign({}, a, { categoryId: m[a.id], category_id: m[a.id] }) : a;
    });
    cat(cid).moves = null;
    saveAssessments(cid, arr);
    if (typeof clearProfCache === 'function') clearProfCache();
    var pending = typeof _assessmentSaveQueue !== 'undefined' && _assessmentSaveQueue[cid];
    return Promise.resolve(pending).then(null, function () {});
  }
  // Moves, then the whole list. True when what was unsaved is saved.
  function send(cid) {
    var st = cat(cid);
    var m = moves(cid);
    var sent = !!st.dirty;
    // Offline, a category list that cannot be saved keeps its work where it is too.
    var offline = sent && typeof _isOffline === 'function' && _isOffline();
    var first = m && !offline ? moveNow(cid, m) : Promise.resolve();
    return first
      .then(function () {
        if (!sent) return;
        var rows = st.rows.slice();
        rows.forEach(function (r, i) {
          r.name = (r.name || '').trim();
          r.display_order = i;
        });
        return A()._cmCatSaveRows(cid, rows);
      })
      .then(function () {
        return !moves(cid) && (!sent || (!st.dirty && !st.notice));
      });
  }
  /* The categories alone (the cmCatSave action; no button sends it since
     Save Categories became Save). */
  function saveCategoryList(cid) {
    var st = cat(cid);
    if (!cid || (!st.dirty && !moves(cid))) return Promise.resolve();
    if (st.dirty && !A()._cmCatCanSave(cid)) {
      if (typeof showSyncToast === 'function' && !A()._cmCatSumOk(cid))
        showSyncToast('Category weights must total 100% to save.', 'info');
      return Promise.resolve();
    }
    /** @type {Promise<any>} */ var out = Promise.resolve();
    ask(cid, function () {
      out = send(cid);
    });
    return out;
  }
  /* Save's Course Percentage half, then `rest` (the markers). Resolves true
     when everything was saved and the edit can close. */
  function commit(cid, rest) {
    _busy = true;
    refreshSave(cid);
    return send(cid).then(function (ok) {
      _busy = false;
      if (!editing(cid)) return false;
      if (!ok) {
        var n = cat(cid).notice;
        if (n && n.kind === 'changed') resnap(cid);
        return false;
      }
      if (roundOf(cid) !== getRoundWholePercent(cid)) writeRound(cid, roundOf(cid));
      var missing = missingOf(cid) !== getMissingCountsZero(cid);
      // Undo for Missing only when the markers are not saved too: their Save has an Undo of its own.
      var alone = missing && !CmPtsEdit.dirty(cid);
      if (missing) CmPctMissing.write(cid, missingOf(cid));
      rest();
      if (alone) CmPctMissing.offerUndo(cid, !missingOf(cid));
      _snap = null;
      _round = null;
      _missing = null;
      return true;
    });
  }
  function writeRound(cid, whole) {
    var cc = getCourseConfig(cid);
    cc.roundPercent = whole;
    saveCourseConfig(cid, cc);
    if (typeof clearProfCache === 'function') clearProfCache();
  }

  /* ── Leaving with changes ────────────────────────────────── */
  /* Another tab, another class, New Class or closing Class Settings, with
     either card changed: asked first. Discard drops the edit (as Cancel). */
  function leave(go, stays) {
    var cid = CmPtsEdit.selected();
    if (stays || !editing(cid) || !(CmPtsEdit.dirty(cid) || changed(cid))) return go();
    showConfirm(
      'Discard Your Changes?',
      'Your changes to Points and Proficiency and Course Percentage are not saved. Discard them and leave?',
      'Discard',
      'danger',
      function () {
        CmPtsEdit.drop();
        go();
      },
      'Keep Editing',
    );
  }

  // Which card the button was on, for where the focus goes after it.
  function from(el) {
    _from = el && /^cm-pct-/.test(el.id || '') ? 'pct' : 'pts';
  }
  function focusSel(when) {
    if (_from !== 'pct') return when === 'start' ? '#cm-pts-step-1' : '#cm-pts-edit-btn';
    if (when !== 'start') return '#cm-pct-edit-btn';
    return cat(CmPtsEdit.selected()).rows.length ? '.cm-cat-name[data-idx="0"]' : '#cm-pct-cancel';
  }

  return {
    open: open,
    close: close,
    settle: settle,
    resnap: resnap,
    changed: changed,
    saveable: saveable,
    refreshSave: refreshSave,
    roundOf: roundOf,
    pickRound: pickRound,
    missingOf: missingOf,
    pickMissing: pickMissing,
    ask: ask,
    commit: commit,
    saveCategoryList: saveCategoryList,
    leave: leave,
    from: from,
    focusSel: focusSel,
    busy: function () {
      return _busy;
    },
  };
})();
