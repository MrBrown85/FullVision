// @ts-check
/* grader-group-rows.js — Group work graded two ways in the desktop grader (G3; docs/plans/graded-for-plan.md,
   docs/decisions/2026-12-02-group-rows-and-student-rows.md; the board Colin approved on Dec 2 2026).

   On a pair or group piece whose two keys split its rows (assessment.eachStudent, assessment.apart, read through
   shared/data-group-rows.js):
   - the group's rows are marked once, as before, on the lead: a linked member who is with the group on every one of
     its rows (lead), so the grade is drawn from them and the copy carries it to the others;
   - a row Graded Individually is a grid: the level names once, then a line per linked member with four equal cells;
   - a member apart on a group row has a line of their own under its levels, its ⋯ holding Back to Group Grade; the
     row's ⋯ takes a member apart on it (GraderRowActs does both);
   - the members card shows each member's own grade (the footer's, through calc.js), never "Same as group";
   - choosing a member's line shows that member's own pages beside the rubric (workSid, workView, asSent).
   The rubric drawn by assign-card-list.js is changed in place after each draw (draw), so a piece with neither key
   is drawn byte for byte as before: every hook here answers as if this file were not loaded. */
import { esc } from '../shared/html.js';

export const GraderGroupRows = (function () {
  'use strict';
  var W = /** @type {any} */ (window);

  var MORE_ICON =
    '<svg width="16" height="4" viewBox="0 0 16 4" aria-hidden="true"><circle cx="2" cy="2" r="1.8" fill="currentColor"/><circle cx="8" cy="2" r="1.8" fill="currentColor"/><circle cx="14" cy="2" r="1.8" fill="currentColor"/></svg>';
  var BACK_ICON =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="5.5" r="2.5"/><path d="M1.5 13.5a4.5 4.5 0 0 1 9 0"/><path d="M10.5 3.2a2.5 2.5 0 0 1 0 4.6"/><path d="M12 9.6a4.5 4.5 0 0 1 2.5 3.9"/></svg>';
  var COUNT_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six'];

  /** The Assignments page's state, handed over by each draw (the grader lives there). @type {any} */
  var _ps = null;

  /* The piece's split ({ each, apart }: row id sets, apart by student), or null when nothing on it is anyone's own,
     or when its rows cannot be worked out (then nothing is drawn differently, and draw says why). */
  /** @param {string} cid @param {FvAssessment | null | undefined} a @returns {import('../types/strict/L1-16').GrSplit | null} */
  function _splitOf(cid, a) {
    /** @type {any} */
    var split = a ? _groupRowSplit(cid, a) : null;
    return split && !split.unknown ? split : null;
  }
  /* True when the piece has rows of a member's own: a row Graded Individually, or a member apart on a row. */
  /** @param {string} cid @param {FvAssessment | null | undefined} a */
  function on(cid, a) {
    return !!_splitOf(cid, a);
  }

  /* The member the group's grade is drawn from and saved for: a linked member with the group on every row (not apart
     on any), not Missing or Excused; else the group's source, as before. With no split, the source. */
  /** @param {string} cid @param {FvAssessment} a @param {GraderGroupView | null} view */
  function lead(cid, a, view) {
    if (!view) return null;
    var split = _splitOf(cid, a);
    if (!split) return view.source;
    var apart = split.apart;
    return (
      view.linked.find(function (/** @type {string} */ m) {
        return !apart[m] && !isGroupWithheld(cid, m, a.id);
      }) || view.source
    );
  }

  /** @param {string} cid @param {string | null | undefined} sid */
  function student(cid, sid) {
    return (
      getStudents(cid).find(function (/** @type {FvStudent} */ s) {
        return s.id === sid;
      }) || null
    );
  }

  /* The group view the grader shows now, its piece and its split, or null. */
  function _now() {
    var g = _ps && _ps._grader;
    if (!g) return null;
    var cid = _ps.activeCourse;
    var a = _assessmentById(cid, g.aid);
    var view = a && _ps.focusStudentId ? W.AssignGraderParts._graderGroupView(cid, a, _ps.focusStudentId) : null;
    var split = view && _splitOf(cid, a);
    return split ? { g: g, cid: cid, a: a, view: view, split: split } : null;
  }

  /* The member whose work the pane shows: on a split piece the member chosen (a line's name), else the lead; with
     no split, the student the grader is on, as before. */
  /** @param {GraderPageState | null | undefined} ps */
  function workSid(ps) {
    _ps = ps || _ps;
    var focus = _ps && _ps.focusStudentId;
    var now = _now();
    var chosen = now && now.g.rowsMember;
    return now && chosen && now.view.linked.indexOf(chosen) >= 0 ? chosen : focus;
  }
  /* What the work pane is drawn for: { st, view }. On a split piece, the member chosen, named in full ("Add Work
     for Liam Chen"), and no Grade From Paper (it would set the group's rows too). Otherwise as given. */
  /** @param {GraderPageState} ps @param {string} cid @param {FvAssessment} a @param {FvStudent | null} st @param {GraderGroupView | GraderWorkFor | null} view @returns {import('../types/strict/L1-16').GrWorkView} */
  function workView(ps, cid, a, st, view) {
    _ps = ps;
    if (!view || !on(cid, a)) return { st: st, view: view };
    var member = student(cid, workSid(ps)) || st;
    return { st: member, view: { label: displayNameWithLast(member), noPaper: true } };
  }
  /* The work shown for one member of a One per Group piece in the grader (ownSub): with the grader on a split
     piece, the member's own send, as sent by them ("Sent by Priya K. Nov 28"); otherwise `own` as before. */
  /** @param {string} cid @param {string} aid */
  function ownWork(cid, aid) {
    var g = _ps && _ps._grader;
    return !!g && g.aid === aid && on(cid, _assessmentById(cid, aid));
  }
  /** @param {GraderWorkSub | null} own @param {boolean} group @param {string} sid @returns {GraderWorkSub | null} */
  function asSent(own, group, sid) {
    if (!group || !own) return own;
    return Object.assign({}, own, { group: true, sender: sid, noteBy: own.note ? sid : null, own: own });
  }
  /* The grader's work for `sid` (its pane and chip, never the Assignments page's lines): `sub` as before, or on a
     split piece the member's own send. */
  /** @param {string} cid @param {string} sid @param {string} aid @param {GraderWorkSub | null} sub @returns {GraderWorkSub | null} */
  function ownSub(cid, sid, aid, sub) {
    if (!sub || !sub.group || !ownWork(cid, aid)) return sub;
    return asSent(/** @type {GraderWorkSub | null} */ (getStudentSubmission(cid, sid, aid)), true, sid);
  }

  /* The work chip for the member chosen (`chip`, AssignGraderWork._workChip's for `own`, their own send): with none
     of their own while someone in the group has sent, "Not In" and no Late, since any member can send group work and
     Late is each student's own (their own send, or their status). Otherwise as given. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {FvWorkSubmission | null | undefined} own @param {GraderWorkChip} chip */
  function ownChip(cid, a, sid, own, chip) {
    if (own || !ownWork(cid, a.id)) return chip;
    var group = getCollabGroupOf(a, sid);
    var sent = ((group && group.members) || []).some(function (/** @type {string} */ m) {
      return !!getStudentSubmission(cid, m, a.id);
    });
    return sent ? { text: chip.text } : chip;
  }

  /* ── The members card ─────────────────────────────────────── */

  /* Where "Same as group" was: on a split piece, the member's own grade, as the footer shows a grade (_graderGrade:
     calc.js's cell, in the class's grading style). */
  // html-safe: the grade's text through esc; the tone is a fixed word
  /** @param {string} cid @param {FvAssessment} a @param {string} sid */
  function sameHtml(cid, a, sid) {
    if (!on(cid, a)) return '<p class="grader-member-same">Same as group</p>';
    var grade = W.AssignGraderNotes._graderGrade(cid, a, sid);
    return (
      '<p class="gf-own-grade"><span class="grader-grade' +
      (grade.tone ? ' tone-' + grade.tone : '') +
      '">' +
      esc(grade.text) +
      '</span></p>'
    );
  }
  /* The card's line under its title: "One grade for all three. …", not true on a split piece, so not drawn there. */
  // html-safe: fixed words and a count, through esc
  /** @param {string} cid @param {FvAssessment} a @param {number} n */
  function hintHtml(cid, a, n) {
    if (on(cid, a)) return '';
    return (
      '<p class="grader-members-hint">' +
      esc(
        (n === 2 ? 'One grade for both' : 'One grade for all ' + (COUNT_WORDS[n] || n)) +
          '. Change one student only when their part was different.',
      ) +
      '</p>'
    );
  }

  /* ── The rows ─────────────────────────────────────────────── */

  /* What `sid` holds on row `rowId`: { level, mod }. A row's score is kept under its own id. */
  /** @param {string} cid @param {string} sid @param {string} aid @param {string} rowId */
  function held(cid, sid, aid, rowId) {
    var e = (getScores(cid)[sid] || []).find(function (/** @type {FvScoreEntry} */ x) {
      return x && x.assessmentId === aid && x.tagId === rowId;
    });
    var level = e ? Number(e.score) || 0 : 0;
    return { level: level, mod: level ? e.mod || 0 : 0 };
  }
  /* The row's name: its criterion's, or its competency's. */
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId */
  function rowName(cid, a, rowId) {
    var info = scoreKeyInfo(cid, a, rowId);
    return (info && info.label) || 'Criterion';
  }
  /* The member a group row is drawn and saved for: the lead when with the group on it, else the first linked member
     who is (not Missing or Excused), else none (everyone is apart on it). */
  /** @param {string} cid @param {FvAssessment} a @param {GraderGroupView} view @param {import('../types/strict/L1-16').GrSplit} split @param {string} rowId */
  function rowFor(cid, a, view, split, rowId) {
    var withGroup = function (/** @type {string} */ m) {
      return !(split.apart[m] && split.apart[m][rowId]);
    };
    var first = lead(cid, a, view);
    if (withGroup(/** @type {string} */ (first))) return first;
    return (
      view.linked.find(function (/** @type {string} */ m) {
        return withGroup(m) && !isGroupWithheld(cid, m, a.id);
      }) || null
    );
  }

  /* One cell of a member's line. The chosen cell holds the level's − | +; picking it again clears it. */
  // html-safe: the name through esc; ids are ours; levels are numbers
  /** @param {import('../types/strict/L1-16').GrCol} col @param {import('../types/strict/L1-16').GrNow} now @param {string} name @param {boolean} locked */
  function _cellHtml(col, now, name, locked) {
    var label = esc(name + ', ' + col.word);
    var on = now.k === col.k;
    var pick =
      '<button type="button" class="gf-pick" data-gr="level" data-level="' +
      col.k +
      '" aria-label="' +
      label +
      (on ? ', chosen" aria-pressed="true"' : '" aria-pressed="false"') +
      (locked ? ' disabled' : '') +
      '></button>';
    if (!on) return '<span class="gf-cell" role="cell">' + pick + '</span>';
    var step = function (/** @type {number} */ m, /** @type {string} */ mark, /** @type {string} */ word) {
      var off = locked || normalizeScoreMod(col.k, m) !== m;
      return (
        '<button type="button" class="gf-step' +
        (now.mod === m ? ' is-on' : '') +
        '" data-gr="mod" data-mod="' +
        m +
        '" aria-label="' +
        esc(word + ' ' + col.word + ', ' + name) +
        '" aria-pressed="' +
        (now.mod === m) +
        '"' +
        (off ? ' disabled' : '') +
        '>' +
        mark +
        '</button>'
      );
    };
    return (
      '<span class="gf-cell is-on l' +
      col.tone +
      '" role="cell">' +
      pick +
      (col.steps
        ? step(-1, '−', 'Low') + '<span class="gf-cell-sep" aria-hidden="true"></span>' + step(1, '+', 'High')
        : '<span class="gf-cell-word" aria-hidden="true">' + esc(col.head) + '</span>') +
      '</span>'
    );
  }

  /* ⋯ on a line apart: Back to Group Grade on <Row>. */
  // html-safe: the name through esc; the icons are fixed
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {string} name @param {boolean} open */
  function _lineMoreHtml(cid, a, rowId, name, open) {
    return (
      '<span class="gf-more-wrap" role="cell"><button type="button" class="grader-member-more" data-gr="apart-menu" aria-label="' +
      esc('More for ' + name + ' on ' + rowName(cid, a, rowId)) +
      '" aria-haspopup="menu" aria-expanded="' +
      open +
      '">' +
      MORE_ICON +
      '</button>' +
      (open
        ? '<div class="gf-menu" role="menu" aria-label="' +
          esc(name) +
          '"><button type="button" role="menuitem" data-gr="back">' +
          BACK_ICON +
          '<span>' +
          esc('Back to Group Grade on ' + rowName(cid, a, rowId)) +
          '</span></button></div>'
        : '') +
      '</span>'
    );
  }

  /* A member's line: who (choosing them shows their pages), the cells, and ⋯ on a line apart. `opts.label` draws a
     group's line instead (the group's grade saved for `sid`), with no choosing and no ⋯. */
  // html-safe: names through esc; ids are ours; levels are numbers; icons are fixed
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {string} sid @param {import('../types/strict/L1-16').GrLineOpts} opts */
  function lineHtml(cid, a, rowId, sid, opts) {
    var st = student(cid, sid);
    var name = opts.label || (st ? displayNameWithLast(st) : '');
    var locked = isScoreLocked(cid, sid, a.id);
    var face =
      '<span class="student-avatar" style="background:' +
      _avatarColor(sid) +
      '" aria-hidden="true">' +
      esc(opts.label ? '' : initials(st)) +
      '</span><span class="gf-name">' +
      esc(name) +
      '</span>';
    var who = opts.label
      ? '<span class="gf-who is-group">' + face + '</span>'
      : '<button type="button" class="gf-who" data-gr="who" aria-pressed="' +
        !!opts.chosen +
        '" aria-label="' +
        esc(name + ', show their pages') +
        '">' +
        face +
        '</button>';
    var more = opts.apart ? _lineMoreHtml(cid, a, rowId, name, !!opts.menu) : '<span aria-hidden="true"></span>';
    var cells = W.GraderRowKinds.cols(cid, a)
      .map(function (/** @type {import('../types/strict/L1-16').GrCol} */ col) {
        return _cellHtml(col, W.GraderRowKinds.now(cid, a, sid, rowId), name, locked);
      })
      .join('');
    return (
      '<div class="gf-line" role="row" data-sid="' +
      sid +
      '" data-row="' +
      esc(rowId) +
      '"><span class="gf-who-cell" role="rowheader">' +
      who +
      '</span>' +
      cells +
      more +
      '</div>'
    );
  }

  /* A grid: the level names once, then `lines` (lineHtml's). `kind` names it for a screen reader. A table, not an
     ARIA grid: Tab goes through its buttons, ↓ and ↑ through its lines, and ← and → stay the grader's (the next or
     previous student), as on every other row of the grader. */
  // html-safe: the row's name through esc; level names are fixed; lines are lineHtml's
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId @param {string} kind @param {string} lines @param {string} [extra] */
  function gridHtml(cid, a, rowId, kind, lines, extra) {
    var cols = W.GraderRowKinds.cols(cid, a);
    return (
      '<div class="gf-grid' +
      (extra || '') +
      '" role="table" style="--gf-n:' +
      cols.length +
      '" aria-label="' +
      esc(rowName(cid, a, rowId) + ', ' + kind) +
      '"><div class="gf-line gf-head" role="row"><span aria-hidden="true"></span>' +
      cols
        .map(function (/** @type {import('../types/strict/L1-16').GrCol} */ col) {
          return (
            '<span class="gf-grid-head" role="columnheader" title="' +
            esc(col.word) +
            '">' +
            esc(col.head) +
            (col.sub ? '<span class="gf-grid-sub">' + esc(col.sub) + '</span>' : '') +
            '</span>'
          );
        })
        .join('') +
      '<span aria-hidden="true"></span></div>' +
      lines +
      '</div>'
    );
  }

  /* The grader's rows after each draw (AssignGraderKeys._renderGrader), changed in place: GraderRowDraw. */
  /** @param {HTMLElement} dialog @param {GraderPageState} ps @param {string} cid @param {FvAssessment} a @param {GraderGroupView | null} view */
  function draw(dialog, ps, cid, a, view) {
    _ps = ps;
    W.GraderRowDraw.draw(dialog, ps, cid, a, view, _splitOf(cid, a));
  }

  return {
    MORE_ICON: MORE_ICON,
    asSent: asSent,
    draw: draw,
    gridHtml: gridHtml,
    held: held,
    hintHtml: hintHtml,
    lead: lead,
    lineHtml: lineHtml,
    on: on,
    ownChip: ownChip,
    ownSub: ownSub,
    ownWork: ownWork,
    rowFor: rowFor,
    rowName: rowName,
    sameHtml: sameHtml,
    student: student,
    workSid: workSid,
    workView: workView,
  };
})();

window.GraderGroupRows = GraderGroupRows; // bridge until the classic files that read it import it
