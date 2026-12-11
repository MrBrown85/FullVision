// @ts-check
/* team-change.js — Change Groups (artboard 58): the groups of a piece as columns, any time after it is made.
   Individual | Pair | Group on top; each group a column with its students and what each has sent ("2 Parts",
   "Graded"); "Made by Students" on a group students formed; Not in a Group last; the box of notes that says
   what a save will do ("Priya and Jordan each started a recording..."); New Group, Cancel, Save Groups.
   A student is moved by drag or by the menu on the student (team-change-move.js). A graded student is held
   where they are (the seam keeps them there on a save too). Save Groups goes through TeamRequests.changeGroups.
   Behind the build flag workTogether.

   TeamChangeDialog.open(cid, aid, { focusTeam?, then? })   false when the piece is not there. `focusTeam` is a
   group students made, shown first; `then(result)` runs once the dialog is closed, saved or not. */
import { TeamChangeMove } from './team-change-move.js';
import { TeamDialog } from './team-dialog.js';
import { TeamTeacherModel } from './team-teacher-model.js';
import { esc } from '../shared/html.js';

export const TeamChangeDialog = (function () {
  'use strict';

  var PLUS =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"></path><path d="M5 12h14"></path></svg>';
  var CHECK =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg>';
  var DOTS =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"></circle><circle cx="12" cy="12" r="1.8"></circle><circle cx="19" cy="12" r="1.8"></circle></svg>';
  var NOTE_ICON = {
    join: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--link)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="17" cy="16" r="3"></circle></svg>',
    stay: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--score-3)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg>',
    info: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--link)" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5"></path><path d="M12 8v.01"></path></svg>',
  };
  var MODES = [
    ['individual', 'Individual'],
    ['pair', 'Pair'],
    ['group', 'Group'],
  ];

  /** The dialog's state: one per open dialog.
   * @typedef {{ cid: string, aid: string, a: any, students: any[], before: string[][], cols: string[][], base: string[][],
   *   mode: string, locked: Record<string, boolean>, sent: Record<string, any>, made: string[], focus: string,
   *   saving: boolean }} ChangeState */

  /** @param {string[]} ids */
  function keyOf(ids) {
    return ids.slice().sort().join(',');
  }

  /** @param {string} cid @param {string} aid @param {any} a @returns {ChangeState | null} */
  function build(cid, aid, a) {
    var out = /** @type {string[]} */ ([]);
    var students = sortStudents(getStudents(cid) || [], 'lastName').filter(function (/** @type {any} */ s) {
      return (a.excludedStudents || []).indexOf(s.id) < 0;
    });
    students.forEach(function (/** @type {any} */ s) {
      out.push(s.id);
    });
    var lists = a.collaboration === 'pair' ? a.pairs : a.collaboration === 'group' ? a.groups : [];
    var before = (Array.isArray(lists) ? lists : []).map(function (/** @type {string[]} */ g) {
      return (Array.isArray(g) ? g : []).filter(function (sid) {
        return out.indexOf(sid) >= 0;
      });
    });
    before = before.filter(function (g) {
      return g.length > 0;
    });
    /** @type {ChangeState} */
    var S = {
      cid: cid,
      aid: aid,
      a: a,
      students: students,
      before: before,
      cols: before.map(copy),
      base: before.map(copy),
      mode: modeOf(a),
      locked: {},
      sent: {},
      made: [],
      focus: '',
      saving: false,
    };
    students.forEach(function (/** @type {any} */ s) {
      S.sent[s.id] = TeamTeacherModel.sentOf(cid, aid, s.id);
      if (S.sent[s.id].graded) S.locked[s.id] = true;
    });
    S.made = TeamRequests.madeByStudents(cid, aid).map(function (t) {
      return keyOf(t.members);
    });
    return S;
  }

  /** @param {string[]} g */
  function copy(g) {
    return g.slice();
  }

  /** @param {any} a */
  function modeOf(a) {
    return a.collaboration === 'pair' ? 'pair' : a.collaboration === 'group' ? 'group' : 'individual';
  }

  /** @param {ChangeState} S @param {string} sid */
  function student(S, sid) {
    return S.students.find(function (s) {
      return s.id === sid;
    });
  }

  /** @param {ChangeState} S @param {string} sid */
  function memberHtml(S, sid) {
    var st = student(S, sid);
    if (!st) return '';
    var sent = S.sent[sid];
    var locked = !!S.locked[sid];
    var name = displayName(st);
    return (
      '<div class="tt-member' +
      (locked ? ' is-locked' : '') +
      '" data-team-sid="' +
      esc(sid) +
      '"' +
      (locked ? '' : ' draggable="true"') +
      '><span class="team-member-name">' +
      esc(name) +
      '</span>' +
      (sent.label ? '<span class="team-sent">' + esc(sent.label) + '</span>' : '') +
      (locked
        ? ''
        : '<button type="button" class="team-move" data-team="move" aria-haspopup="menu" aria-label="' +
          esc('Move ' + name + ' To…') +
          '">' +
          DOTS +
          '</button>') +
      '</div>'
    );
  }

  /** @param {ChangeState} S @param {string} title @param {string} drop @param {string[]} ids @param {string} cls */
  function colHtml(S, title, drop, ids, cls) {
    var made = drop !== 'none' && ids.length > 1 && S.made.indexOf(keyOf(ids)) >= 0;
    var focus = made && S.focus && keyOf(ids) === S.focus;
    return (
      '<div class="team-col ' +
      cls +
      (focus ? ' is-focus' : '') +
      '" data-team-drop="' +
      drop +
      '">' +
      '<div class="team-col-head"><span class="team-col-name">' +
      esc(title) +
      '</span><span class="team-col-count">' +
      ids.length +
      '</span></div>' +
      (made ? '<span class="team-made">Made by Students</span>' : '') +
      ids
        .map(function (sid) {
          return memberHtml(S, sid);
        })
        .join('') +
      '</div>'
    );
  }

  /** @param {ChangeState} S */
  function colsHtml(S) {
    var noun = S.mode === 'pair' ? 'Pair' : 'Group';
    var placed = /** @type {string[]} */ ([].concat.apply([], /** @type {any} */ (S.cols)));
    var rest = S.students
      .map(function (s) {
        return s.id;
      })
      .filter(function (sid) {
        return placed.indexOf(sid) < 0;
      });
    return (
      '<div class="tt-cols">' +
      S.cols
        .map(function (g, i) {
          return colHtml(S, noun + ' ' + (i + 1), String(i), g, '');
        })
        .join('') +
      colHtml(S, 'Not in a Group', 'none', rest, 'team-col-none') +
      '</div>'
    );
  }

  /** @param {ChangeState} S */
  function notesHtml(S) {
    var list = TeamTeacherModel.notes({
      before: S.before,
      draft: S.cols,
      locked: S.locked,
      esc: esc,
      started: function (/** @type {string} */ sid) {
        return !!(S.sent[sid] && S.sent[sid].started);
      },
      parts: function (/** @type {string} */ sid) {
        return S.sent[sid] ? S.sent[sid].parts : 0;
      },
      first: function (/** @type {string} */ sid) {
        var st = student(S, sid);
        return st ? String(st.preferred || st.firstName || displayName(st)) : '';
      },
      pronoun: function (/** @type {string} */ sid) {
        var st = student(S, sid);
        return st ? String(st.pronouns || '') : '';
      },
    });
    if (!list.length) return '';
    return (
      '<div class="team-notes" role="status">' +
      list
        .map(function (n) {
          return '<span class="team-note">' + (NOTE_ICON[n.kind] || '') + '<span>' + n.html + '</span></span>';
        })
        .join('') +
      '</div>'
    );
  }

  /** @param {ChangeState} S */
  function innerHtml(S) {
    var course = (typeof COURSES !== 'undefined' && COURSES[S.cid] && COURSES[S.cid].name) || '';
    var seg = MODES.map(function (m) {
      return (
        '<button type="button" class="team-seg-btn" data-team="mode" data-mode="' +
        m[0] +
        '" aria-pressed="' +
        (S.mode === m[0]) +
        '">' +
        m[1] +
        '</button>'
      );
    }).join('');
    return (
      '<div class="team-head"><div class="team-head-text"><span class="team-title" id="team-change-title">Change Groups</span>' +
      '<span class="team-sub">' +
      esc((S.a.title || '') + (course ? ' · ' + course : '')) +
      '</span></div>' +
      '<div class="team-seg" role="group" aria-label="How students work">' +
      seg +
      '</div></div>' +
      '<div class="team-body">' +
      notesHtml(S) +
      colsHtml(S) +
      '</div>' +
      '<div class="team-foot"><button type="button" class="tt-btn" data-team="new">' +
      PLUS +
      'New Group</button>' +
      '<span class="team-grow"></span><button type="button" class="tt-btn tt-btn-quiet" data-team="cancel">Cancel</button>' +
      '<button type="button" class="tt-btn tt-btn-primary" data-team="save" data-team-first>' +
      CHECK +
      'Save Groups</button></div>'
    );
  }

  /** @param {string} cid @param {string} aid @param {{ focusTeam?: string, then?: (r: any) => void }} [opts] */
  function open(cid, aid, opts) {
    // Read first: in Demo Mode the groups students made are put on the piece the first time they are asked for.
    if (TeamTeacherModel.isQuiz(cid, aid)) return false;
    var made = TeamRequests.madeByStudents(cid, aid);
    var a = (getAssessments(cid) || []).find(function (/** @type {any} */ x) {
      return x && x.id === aid;
    });
    var S = a ? build(cid, aid, a) : null;
    if (!S || !a) return false;
    var o = opts || {};
    var mine = made.find(function (t) {
      return t.id === o.focusTeam;
    });
    S.focus = mine ? keyOf(mine.members) : '';
    var result = /** @type {any} */ (null);
    var dlg = TeamDialog.open({
      id: 'team-change',
      width: 960,
      labelledBy: 'team-change-title',
      html: innerHtml(S),
      onEscape: function () {
        return !!window.TeamChangeMove && TeamChangeMove.closeMenu();
      },
      onClose: function () {
        if (window.TeamHooks) TeamHooks.changed(cid, result);
        if (o.then) o.then(result);
      },
    });
    var draw = function () {
      var box = dlg.el.querySelector('.team-dialog');
      var snap = TeamChangeMove.snap(dlg.el);
      // html-safe: innerHtml escapes every name and title
      if (box) box.innerHTML = innerHtml(/** @type {ChangeState} */ (S));
      TeamChangeMove.glide(dlg.el, snap);
    };
    TeamChangeMove.wire(
      dlg,
      /** @type {ChangeState} */ (S),
      draw,
      function (changed) {
        result = changed;
      },
      { keyOf: keyOf, regroup: TeamTeacherModel.regroup },
    );
    scrollToFocus(dlg.el);
    return true;
  }

  /** @param {HTMLElement} el */
  function scrollToFocus(el) {
    var f = el.querySelector('.team-col.is-focus');
    if (f && f.scrollIntoView) f.scrollIntoView({ block: 'nearest' });
  }

  return { open: open };
})();

window.TeamChangeDialog = TeamChangeDialog; // bridge until the classic files that read it import it
