// @ts-check
/* grade-group-rows.js — the phone grader on a pair or group piece whose rows are graded two ways (G4 of
   docs/plans/graded-for-plan.md; docs/decisions/2026-12-02-group-rows-and-student-rows.md; Colin approved the
   board Dec 2). The card has a part headed The Group with the group's rows, marked once and copied to every
   member, then a part per member, headed by their name and the grade the piece gives them (shared/calc.js),
   with the rows graded for each student and the rows they are marked on their own for. A group row's ⋯ has
   "Grade <Name> Separately on <Row>" for each member; that member's row's ⋯ has "Back to Group Grade on <Row>",
   which asks first
   when a mark would move and offers Undo. A piece with neither key looks as it always has.

   Also here, moved from tab-grade.js: Grade Separately and Back to Group Grade for a whole member, and why
   Missing and Excused can't be picked. tab-grade.js draws the rows (configure) and calls in. */
import type { Assessment } from '../data-api/assessments.ts';
import type { CompetencyRow } from '../data-api/byCompetency.ts';
import { readCellShown, readKeptText } from '../data-api/grades.ts';
import { hasOwnGrade } from '../data-api/groups.ts';
import { type RowId, type StudentId, toClassId } from '../data-api/ids.ts';
import { type Cell, readMark } from '../data-api/marks.ts';
import { readRowsApart, type RowsApart } from '../data-api/rowsApart.ts';
import type { Student } from '../data-api/students.ts';
import { _ownRubric, _tagRows } from './grade-rubric.ts';
import { cellOf, pieceAt, studentAt } from './grade-shared.ts';

export const MGroupRows = (function () {
  'use strict';

  var W = window;
  /** What grade-card.ts lends: how one criterion row and one competency row are drawn. */
  type GroupRowsDeps = {
    critRow: (cell: Cell, critId: string, more?: string) => string;
    tagRow: (cell: Cell, row: CompetencyRow, more?: string) => string;
  };
  var _deps: GroupRowsDeps = {
    critRow: function () {
      return '';
    },
    tagRow: function () {
      return '';
    },
  };
  function configure(deps: GroupRowsDeps) {
    _deps = deps;
  }

  // Said when the data layer refuses because the piece's rubric is not loaded (it then moves nothing).
  var NOT_LOADED = 'The rubric for this piece has not loaded yet, so nothing was changed. Try again in a moment.';

  function _esc(s: string) {
    return W.MComponents.esc(s);
  }

  const _apartIn = (cid: string, aid: string): RowsApart | null => {
    var piece = pieceAt(cid, aid);
    return piece && readRowsApart(toClassId(cid), piece.id);
  };

  /* True when the piece carries the two keys but its rows can't be worked out (its rubric is not loaded): the group's
     copy then writes no member. */
  function blocked(cid: string, a: { id: string }) {
    return !!a && !!_apartIn(cid, a.id)?.isUnknown;
  }

  /* Whether a row is this student's own: graded for each student, or they are marked on their own for it. */
  const _isApart = (split: RowsApart, sid: StudentId, row: RowId) => !!split.apart[sid]?.includes(row);
  const _isTheirs = (split: RowsApart, sid: StudentId, row: RowId) =>
    split.each.includes(row) || _isApart(split, sid, row);

  /* True on a group's card when a row of the piece is graded for each student or a member is apart on one. */
  function on(cid: string, a: { id: string }, unit: PhoneGradeUnit) {
    var split = unit && unit.view && a ? _apartIn(cid, a.id) : null;
    if (!split || split.isUnknown) return false;
    return split.each.length > 0 || unit.view!.linked.some(m => (split!.apart[m] || []).length > 0);
  }

  /* A row's name: its criterion's, or its competency's. */
  function rowName(cid: string, a: { id: string }, rowId: string) {
    var piece = pieceAt(cid, a.id);
    var row = piece && piece.rows.find(({ id }) => id === rowId);
    return row ? row.name : '';
  }

  // The ⋯ beside a row: a group row's (no sid) or a member's row they are apart on.
  // html-safe: the name goes through _esc; ids are ours; the icon is fixed markup
  function _moreBtn(cid: string, a: Assessment, rowId: string, sid: string) {
    return (
      '<button type="button" class="m-gr-more" data-action="m-gr-row" data-aid="' +
      a.id +
      '" data-row="' +
      rowId +
      '"' +
      (sid ? ' data-sid="' + sid + '"' : '') +
      ' aria-label="' +
      _esc('More for ' + rowName(cid, a, rowId)) +
      '">' +
      W.MComponents.ICONS.more +
      '</button>'
    );
  }

  // One row, drawn for `sid` by grade-card.ts: a rubric criterion, or a competency.
  function _row(cid: string, a: Assessment, sid: string, rowId: string, more: string) {
    var cell = cellOf(cid, sid, a.id);
    if (_ownRubric(cid, a)) return _deps.critRow(cell, rowId, more);
    var row = _tagRows(cid, a).find(({ id }) => id === rowId);
    return row ? _deps.tagRow(cell, row, more) : '';
  }

  /* The grade the piece gives `sid`, as the desktop's Students in This Group says it: the level's word (none in a
     Letter class) and the figure in the class's grading style ("Proficient (3.0)"); Missing or Excused; nothing yet. */
  function _overall(cell: Cell) {
    var shown = readCellShown(cell.classId, cell.studentId, cell.assessmentId);
    if (shown.kind === 'missing' || shown.kind === 'excused') {
      // A score kept under Missing or Excused follows it (teacher/held-score.js).
      const held = readKeptText(cell.classId, cell.studentId, cell.assessmentId);
      return { text: (shown.kind === 'missing' ? 'Missing' : 'Excused') + (held ? ' \u00b7 ' + held : ''), tone: '' };
    }
    if (shown.kind !== 'level') return { text: '', tone: '' };
    return {
      text: shown.word ? shown.word + ' (' + shown.text + ')' : shown.text,
      tone: String(shown.level),
    };
  }

  // A part's head: The Group's faces, or a member's face, name and grade.
  // html-safe: names go through _esc; colours are the door's; ids are ours
  function _face(st: Student) {
    return (
      '<span class="m-gr-av" style="background:' + st.colour + '" aria-hidden="true">' + _esc(st.initials) + '</span>'
    );
  }
  function _head(cid: string, a: Assessment, ids: readonly string[], name: string) {
    var faces = ids
      .map(function (m) {
        var st = studentAt(cid, m);
        return st ? _face(st) : '';
      })
      .join('');
    var now = ids.length === 1 && name !== 'The Group' ? _overall(cellOf(cid, ids[0], a.id)) : null;
    return (
      '<div class="m-gr-head"><span class="m-gr-faces">' +
      faces +
      '</span><span class="m-gr-name">' +
      _esc(name) +
      '</span>' +
      (now
        ? '<span class="m-gr-overall" data-sid="' +
          ids[0] +
          '" data-tone="' +
          now.tone +
          '">' +
          _esc(now.text) +
          '</span>'
        : '') +
      '</div>'
    );
  }

  /* The card's marks on a split piece: The Group's rows, each drawn for a member not apart on it (the card's own
     first), then each member with rows of their own. `today` (the card's marks as always) when the piece is not
     split; with a sentence above them when its rubric is not loaded. */
  // html-safe: _head, _row and _moreBtn are checked; names go through _esc
  function marks(cid: string, st: { id: string }, a: { id: string }, unit: PhoneGradeUnit, today: string) {
    if (unit && unit.view && blocked(cid, a))
      return (
        '<p class="m-gr-note">' +
        _esc(NOT_LOADED.split(',')[0] + ', so levels here are not copied to the group.') +
        '</p>' +
        today
      );
    var piece = pieceAt(cid, a.id);
    var split = _apartIn(cid, a.id);
    if (!piece || !split || !on(cid, a, unit)) return today;
    return _parts(cid, piece, split, unit.view!.linked, st.id);
  }
  // html-safe: _head, _row and _moreBtn are checked; names go through _esc
  function _parts(cid: string, a: Assessment, split: RowsApart, linked: readonly StudentId[], first: string) {
    var rows = a.rows.map(({ id }) => id);
    var isHeld = (m: StudentId) => readMark(cellOf(cid, m, a.id)).locked;
    var order = linked.filter(m => m === first).concat(linked.filter(m => m !== first));
    var group = rows
      .filter(r => !split.each.includes(r))
      .map(function (r) {
        // Never one with a grade of their own that isn't the group's, but where the whole card is theirs.
        var with_ = order.filter(m => !_isApart(split, m, r) && (m === first || !hasOwnGrade(cellOf(cid, m, a.id))));
        var who = with_.find(m => !isHeld(m)) || with_[0];
        return who ? _row(cid, a, who, r, _moreBtn(cid, a, r, '')) : '';
      })
      .join('');
    var html = group ? '<div class="m-gr-part">' + _head(cid, a, linked, 'The Group') + group + '</div>' : '';
    linked.forEach(function (m) {
      var own = rows.filter(r => _isTheirs(split, m, r));
      var mst = studentAt(cid, m);
      if (!own.length || !mst) return;
      html +=
        '<div class="m-gr-part m-gr-member' +
        (isHeld(m) ? ' is-held' : '') +
        '" data-sid="' +
        m +
        '">' +
        _head(cid, a, [m], mst.name) +
        own.map(r => _row(cid, a, m, r, split.each.includes(r) ? '' : _moreBtn(cid, a, r, m))).join('') +
        '</div>';
    });
    return html;
  }

  // After any write on the grading screen: each member's grade in their part's head.
  function paint() {
    var ctx = W.MGrade && W.MGrade.moreContext();
    if (!ctx) return;
    document.querySelectorAll('#m-swiper .m-gr-overall').forEach(function (el) {
      var now = _overall(cellOf(ctx!.cid, el.getAttribute('data-sid') as string, ctx!.a.id));
      if (el.textContent !== now.text) el.textContent = now.text;
      el.setAttribute('data-tone', now.tone);
    });
  }

  return {
    configure: configure,
    on: on,
    blocked: blocked,
    marks: marks,
    paint: paint,
    rowName: rowName,
    NOT_LOADED: NOT_LOADED,
    isTheirs: _isTheirs,
    isApart: _isApart,
    split: _apartIn,
    _esc: _esc,
  };
})();

window.MGroupRows = MGroupRows; // bridge until the classic files that read it import it
