// @ts-check
/* ── assign-calendar-act.js — the menus' items, and the foot's hiding (B3) ──
   act(el) answers an item of a calendar menu (data-acal-m) or of the foot
   (N Hidden's Show and Show All). Each change is on the line with Undo:
   Reopen, Marked Late and Late Work (saved with the dates, through
   moveAssessmentDates), Module (Bulk Edit's own AssignList.setField),
   1 Week Later / Earlier and Remove Due Date (AssignCalendarEdit.change),
   Hide From Calendar and Show (kept on the device), No School This Day and
   School Is On This Day (AssignCalendarDays). New Assessment on This Day
   opens the form with that day (AssignCalendarNew). toggleUndated() is the
   foot's No Due Date: every piece with no due date hidden or shown. */
export const AssignCalendarAct = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  function _E() {
    return G.AssignCalendarEdit;
  }
  function _K() {
    return G.AssignCalendarKeep;
  }
  /** @param {string} s */
  function _q(s) {
    return '“' + (s || 'Untitled') + '”';
  }

  /* Hides or shows pieces by id, with Undo. */
  /** @param {string} cid @param {string[]} ids @param {boolean} hide @param {string} text */
  function _hide(cid, ids, hide, text) {
    var was = _K().hiddenPieces(cid);
    var now = hide
      ? was.concat(
          ids.filter(function (id) {
            return was.indexOf(id) < 0;
          }),
        )
      : was.filter(function (/** @type {string} */ id) {
          return ids.indexOf(id) < 0;
        });
    _K().setHiddenPieces(cid, now);
    if (hide && ids.indexOf(_E().sel() || '') >= 0) _E().select(null);
    _E().push(text, function () {
      _K().setHiddenPieces(cid, was);
    });
  }

  /* The foot's No Due Date: every piece with no due date hidden or shown. */
  /** @param {string} cid */
  function toggleUndated(cid) {
    var was = _K().undatedHidden(cid);
    _K().setUndatedHidden(cid, !was);
    _E().push(was ? 'Showing the pieces with no due date again.' : 'Hid the pieces with no due date.', function () {
      _K().setUndatedHidden(cid, was);
    });
  }

  /** @param {string} cid @param {any} p @param {string} mid */
  function _module(cid, p, mid) {
    if ((p.moduleId || '') === mid) return;
    var before = G.AssignList.setField(cid, [p.id], 'module', mid);
    var m = (G.getModules(cid) || []).filter(function (/** @type {any} */ x) {
      return x.id === mid;
    })[0];
    _E().push(
      'Moved ' + _q(p.title) + ' to ' + (m ? m.name || 'Untitled' : 'No Module') + '.',
      function () {
        G.AssignList.setField(cid, [p.id], 'module', before[p.id] || '');
      },
      // Undo only while it is still in that module.
      function () {
        var a = (G.getAssessments(cid) || []).find(function (/** @type {any} */ x) {
          return x && x.id === p.id;
        });
        return !!a && (a.moduleId || '') === mid;
      },
      p.title,
    );
  }

  /* An item clicked. after(key): draws the page again, the keyboard on `key`. */
  /** @param {HTMLElement} el @param {(key?: string | null) => void} after */
  function act(el, after) {
    var cid = G.AssignCalendar.state().cid;
    var m = el.dataset.acalM || '';
    var v = el.dataset.v || '';
    if (!cid) return;
    var p = G.AssignCalendarActions.piece(_E().sel() || '');
    var back = p ? 'bar:' + p.id : null;
    G.AssignCalendarMenu.close();
    if (m === 'noschool' || m === 'school') {
      if (m === 'noschool') G.AssignCalendarDays.markOff(cid, Number(v));
      else G.AssignCalendarDays.markOn(cid, Number(v));
      return after('day:' + v);
    }
    if (m === 'newday') return G.AssignCalendarNew.open(Number(v), Number(v));
    if (m === 'show') {
      _hide(cid, [v], false, 'Showing ' + _q(_title(cid, v)) + ' again.');
      return after('hidden');
    }
    if (m === 'showall') {
      _hide(cid, _K().hiddenPieces(cid), false, 'Showing every hidden assessment again.');
      return after('today');
    }
    if (!p) return after();
    if (m === 'reopen') _E().setLate(cid, p, 'keep');
    else if (m === 'late') {
      _E().setLate(cid, p, v);
      if (_E().askUntil()) return after('sel:u');
    } else if (m === 'module') _module(cid, p, v);
    else if (m === 'later' || m === 'earlier' || m === 'nodue')
      return _E().change(
        cid,
        p,
        m === 'nodue' ? 'nodue' : 'move',
        m === 'later' ? 7 : m === 'earlier' ? -7 : 0,
        function () {
          after(back);
        },
      );
    else if (m === 'hide') {
      _hide(cid, [p.id], true, 'Hid ' + _q(p.title) + ' from the calendar.');
      return after('today');
    } else return;
    after(back);
  }

  /** @param {string} cid @param {string} aid */
  function _title(cid, aid) {
    var a = (G.getAssessments(cid) || []).find(function (/** @type {any} */ x) {
      return x && x.id === aid;
    });
    return a ? a.title : '';
  }

  /* The foot's No Due Date (while the class has a piece with none) and
     N Hidden (while pieces are hidden): a menu of them, each with Show,
     then Show All. */
  // html-safe: titles through esc; ids through esc; the rest fixed words and numbers
  /** @param {string} cid */
  function footHtml(cid) {
    var all = G.getAssessments(cid) || [];
    var I = G.AssignCalendarMenu.icons();
    var undated = all.some(function (/** @type {any} */ a) {
      return a && !(a.dueDate || a.due_date);
    });
    var off = _K().undatedHidden(cid);
    var out = undated
      ? '<button type="button" class="acal-mod acal-undated' +
        (off ? ' is-hidden' : '') +
        '" data-acal="undated" data-acal-f="undated" aria-pressed="' +
        !off +
        '" title="' +
        (off ? 'Show' : 'Hide') +
        ' Pieces With No Due Date"><span class="acal-sw acal-sw-open"></span>No Due Date</button>'
      : '';
    var ids = _K()
      .hiddenPieces(cid)
      .filter(function (/** @type {string} */ id) {
        return all.some(function (/** @type {any} */ a) {
          return a && a.id === id;
        });
      });
    if (!ids.length) return out;
    var items =
      ids
        .map(function (/** @type {string} */ id) {
          return G.AssignCalendarMenu.item(
            'data-acal-m="show" data-v="' + G.esc(id) + '"',
            I.show,
            G.esc(_title(cid, id) || 'Untitled'),
          );
        })
        .join('') +
      G.AssignCalendarMenu.SEP +
      G.AssignCalendarMenu.item('data-acal-m="showall"', I.show, 'Show All');
    return (
      out +
      '<span class="assess-menu-wrap acal-hidden-wrap"><button type="button" class="acal-mod acal-hidden" data-action="toggleCardMenu" data-acal-f="hidden" aria-haspopup="menu" aria-expanded="false">' +
      I.hide +
      ids.length +
      ' Hidden</button><div class="assess-menu acal-hidden-menu" role="menu" aria-label="Hidden From the Calendar" hidden>' +
      items +
      '</div></span>'
    );
  }

  return { act: act, toggleUndated: toggleUndated, title: _title, footHtml: footHtml };
})();

window.AssignCalendarAct = AssignCalendarAct; // bridge until the classic files that read it import it
