// @ts-check
/* assign-group-lines.js — The Assignments page's grading list on a pair or group piece whose rows split
   (docs/plans/graded-for-plan.md; a row Graded Individually, `collab_config.eachStudent`, or a member apart on one
   row, `collab_config.apart`). The list draws a group as one block, graded through a member the group's grade is
   copied from (teacher/assign-rubric-grading.js, "Group work on the page"). On such a piece each row of the block
   is drawn here, as the desktop grader draws it (G3, teacher/grader-group-rows.js; its rules are reused, not
   copied):
   - a row Graded Individually: the row's name, then a line for each linked member, their own levels, comment and
     checklist, written for them alone;
   - a row of the group's: one line for the group, drawn for a member with the group on that row
     (GraderGroupRows.rowFor), so every control on it is copied to the members with the group and never to a member
     apart on it; under it, a line for each member apart on it. With everyone apart, a sentence and no controls;
   - rows that cannot be read (the rubric has not loaded): a sentence, and the rows set aside.
   Each line is the list's own criterion row (data-student is the member it writes for), so a level, the number
   keys, − | +, Comment, the checklist and Clear all go through the page's own actions and shared/grader.js.
   Fill Row and Clear on the block write every line the block shows (fillRow). A piece with neither key, and every
   student who is not drawn as a group, is drawn exactly as before. Taking a member apart on a row, and Back to Group
   Grade on a row, stay in the graders. */
import { Grader } from '../shared/grader.ts';
import { _groupRowSplit, _groupRowsBlocked } from '../shared/data-group-rows.ts';

export type GroupSplit = import('../types/strict/L2-19').GroupSplit;
export type GroupBlockView = import('../types/strict/L3-25').GroupBlockView;
export type GroupLineRow = import('../types/strict/L3-25').GroupLineRow;
export type GroupLineSids = import('../types/strict/L3-25').GroupLineSids;
export type GroupLineDraw = import('../types/strict/L3-25').GroupLineDraw;

export const AssignGroupLines = (function () {
  'use strict';
  var W = window as any;

  var BLOCKED =
    'This rubric hasn’t loaded, so FullVision can’t tell which rows are the group’s and which are each ' +
    'student’s. Grading this group waits until it loads.';

  /* The piece's split ({ each, apart }), or null when nothing on it is anyone's own or its rows can't be read. */
  function _split(cid: string, a: FvAssessment | null | undefined): GroupSplit | null {
    if (!a || !(a.eachStudent || a.apart)) return null;
    var split = _groupRowSplit(cid, a);
    return split && !split.unknown ? split : null;
  }
  /* The group `sid` is drawn for on the list (the block's view), or null for a student drawn as themselves. */
  function _view(a: FvAssessment | null | undefined, sid: string): GroupBlockView | null {
    var row = a ? W.AssignRubricGrading._groupRowFor(a.id, sid) : null;
    return row && row.view ? row.view : null;
  }
  function _isApart(split: GroupSplit, sid: string, rowId: string) {
    return !!(split.apart[sid] && split.apart[sid][rowId]);
  }
  /* Who the lines of row `rowId` write for, in order: each linked member on a row Graded Individually; else the
     member the group's line is drawn for (null when everyone is apart on it), then each member apart on it. */
  function _lineSids(
    cid: string,
    a: FvAssessment,
    view: GroupBlockView,
    split: GroupSplit,
    rowId: string,
  ): GroupLineSids {
    if (split.each[rowId]) return { group: undefined, own: view.linked.slice() };
    return {
      group: W.GraderGroupRows.rowFor(cid, a, view, split, rowId),
      own: view.linked.filter(function (m: string) {
        return _isApart(split, m, rowId);
      }),
    };
  }

  /* ── Drawing ──────────────────────────────────────────────── */

  // html-safe: the name through esc; the label is fixed words
  function _wrapHtml(label: string, cls: string, inner: string) {
    return '<div class="gfl-rows' + cls + '" role="group" aria-label="' + esc(label) + '">' + inner + '</div>';
  }
  /* A member's own line: the row drawn for them, dimmed while they are Missing or Excused. */
  function _linesHtml(cid: string, a: FvAssessment, sids: string[], row: GroupLineRow, draw: GroupLineDraw) {
    return sids
      .map(function (m: string) {
        return (
          '<div class="gfl-line' + (isGroupWithheld(cid, m, a.id) ? ' is-away' : '') + '">' + draw(m, row) + '</div>'
        );
      })
      .join('');
  }
  /* Why a group's row has no line for the group: everyone is apart on it, or each member with the group on it is
     Missing or Excused (GraderGroupRows.rowFor draws the group's line for none of them). */
  function _noGroupWords(cid: string, a: FvAssessment, view: GroupBlockView, split: GroupSplit, rowId: string) {
    var away = view.linked.filter(function (m: string) {
      return !_isApart(split, m, rowId);
    });
    if (!away.length) return 'Everyone in ' + view.label + ' is graded separately on this row.';
    var who = away.map(function (m: string) {
      var st = W.GraderGroupRows.student(cid, m);
      var word = getAssignmentStatus(cid, m, a.id) === 'EXC' ? 'Excused' : 'Missing';
      return (st ? displayNameWithLast(st) : '') + ' is ' + word;
    });
    return who.join(' and ') + ', so no one in ' + view.label + ' is graded for the group on this row.';
  }
  /* A row with lines of a member's own: its name above them, then (as the desktop grader names its grids) the lines
     Graded Individually, or the group's line, Graded for the Group, and the lines Graded Separately. */
  // html-safe: names and words through esc; lines are the list's own row builders'
  function _rowHtml(
    cid: string,
    a: FvAssessment,
    view: GroupBlockView,
    split: GroupSplit,
    row: GroupLineRow,
    draw: GroupLineDraw,
  ) {
    var name = W.GraderGroupRows.rowName(cid, a, row.id);
    var who = _lineSids(cid, a, view, split, row.id);
    if (!who.own.length && who.group) return draw(who.group, row);
    var head =
      '<div class="rsg-criterion-label gfl-row-name"><span class="rsg-criterion-name">' + esc(name) + '</span></div>';
    var own = _linesHtml(cid, a, who.own, row, draw);
    if (who.group === undefined) return _wrapHtml(name + ', Graded Individually', ' is-each', head + own);
    var group = who.group
      ? draw(who.group, row)
      : '<div class="gfl-all-apart"><span aria-hidden="true"></span><p class="gfl-all-apart-text">' +
        esc(_noGroupWords(cid, a, view, split, row.id)) +
        '</p></div>';
    return _wrapHtml(
      name,
      '',
      head +
        _wrapHtml(name + ', Graded for the Group', '', group) +
        (own ? _wrapHtml(name + ', Graded Separately', '', own) : ''),
    );
  }

  /* The rows of `sid`'s block, each drawn by `draw(sid, row)` for the student it writes for. `rows` are objects with
     the row's `id` (a criterion, or a competency). As before for a student drawn as themselves, and on a piece with
     no split. */
  // html-safe: the sentence is fixed words; rows are drawn by the list's own builders
  function rowsHtml(cid: string, a: FvAssessment, sid: string, rows: GroupLineRow[], draw: GroupLineDraw) {
    var view = _view(a, sid);
    if (view && (a.eachStudent || a.apart) && _groupRowsBlocked(cid, a))
      return '<p class="gfl-refused" role="status">' + esc(BLOCKED) + '</p>';
    var split = view ? _split(cid, a) : null;
    return rows
      .map(function (row: GroupLineRow) {
        return split ? _rowHtml(cid, a, view as GroupBlockView, split, row, draw) : draw(sid, row); // split is read only for a block
      })
      .join('');
  }

  /* A criterion's name at the left of its row, as the list draws it. */
  // html-safe: the name through esc
  function critLabelHtml(name: string | undefined) {
    return (
      '<div class="rsg-criterion-label" data-chip-tip-name="' +
      esc(name) +
      '"><span class="rsg-criterion-name">' +
      esc(name) +
      '</span></div>'
    );
  }
  /* The name at the left of a criterion row: `html` as drawn, or on a member's own line (a linked member on a row
     Graded Individually or a row they are apart on) their face and name. */
  // html-safe: the name through esc; the colour and initials are ours
  function labelHtml(cid: string, aid: string, sid: string, rowId: string, html: string) {
    var a = _assessmentById(cid, aid);
    if (!a || !(a.eachStudent || a.apart) || !isLinkedGroupMember(cid, aid, sid)) return html;
    var split = _split(cid, a);
    if (!split) return html;
    if (!(split.each[rowId] || _isApart(split, sid, rowId))) return _groupLabelHtml(cid, a, split, sid, rowId, html);
    var st = W.GraderGroupRows.student(cid, sid);
    if (!st) return html;
    return (
      '<div class="rsg-criterion-label gfl-who"><span class="student-avatar" style="background:' +
      _avatarColor(sid) +
      '" aria-hidden="true">' +
      esc(initials(st)) +
      '</span><span class="rsg-criterion-name">' +
      esc(displayNameWithLast(st)) +
      '</span></div>'
    );
  }

  /* The group's line on a row with lines Graded Separately under it is named for the group, as the grader's is (its
     face hidden); elsewhere `html`. */
  // html-safe: the group's name through esc
  function _groupLabelHtml(cid: string, a: FvAssessment, split: GroupSplit, sid: string, rowId: string, html: string) {
    var view = _blockView(a.id, sid);
    var who = view ? _lineSids(cid, a, view, split, rowId) : null;
    if (!who || who.group !== sid || !who.own.length) return html;
    return (
      '<div class="rsg-criterion-label gfl-who is-group"><span class="rsg-criterion-name">' +
      esc((view as GroupBlockView).label) + // who is set only when view is
      '</span></div>'
    );
  }

  /* ── Fill Row and Clear ───────────────────────────────────── */

  /* Fill Row (or Clear, `value` 0) on `sid`'s block: every line it shows takes `value` (the group's line through a
     member with the group on the row, so the copy carries it to them; each member's own lines for that member), but
     a student with a status (Missing, Excused or Late, as before) is left out. `rows` are { id, keys } in order.
     Nothing is written while the rows can't be read. The selector of the rows written, under `base`. */
  function fillRow(
    cid: string,
    a: FvAssessment,
    sid: string,
    value: number,
    rows: { id: string; keys: string[] }[],
    base: string,
  ) {
    var statuses = getAssignmentStatuses(cid);
    var view = _view(a, sid);
    var split = view ? _split(cid, a) : null;
    var blocked = fillRefused(cid, a, sid);
    var sids: string[] = split || blocked ? [] : [sid];
    rows.forEach(function (row: { id: string; keys: string[] }) {
      var lines: string[] = [sid];
      if (blocked) lines = [];
      else if (split) {
        var who = _lineSids(cid, a, view as GroupBlockView, split, row.id); // split is read only for a block
        lines = (who.group ? [who.group] : []).concat(who.own);
      }
      lines.forEach(function (m: string) {
        if (sids.indexOf(m) < 0) sids.push(m);
        if (statuses[m + ':' + a.id]) return;
        row.keys.forEach(function (k: string) {
          Grader.setLevel(cid, m, a.id, k, value);
        });
      });
    });
    return (sids.length ? sids : ['']) // a selector that matches no row when nothing was written
      .map(function (m: string) {
        return base + '[data-assess="' + a.id + '"][data-student="' + m + '"]';
      })
      .join(', ');
  }
  /* True when Fill Row on `sid`'s block writes nothing: a group whose rows split, while they can't be read. The
     callers then leave before writing, showing no "Row filled" and no Undo. */
  function fillRefused(cid: string, a: FvAssessment | null | undefined, sid: string) {
    return !!a && !!_view(a, sid) && !!(a.eachStudent || a.apart) && !_split(cid, a) && !!_groupRowsBlocked(cid, a);
  }

  /* ── For the criterion comment (teacher/crit-comment.js) ───── */

  /* The group's block on the list that `sid` is a linked member of (its view), or null. */
  function _blockView(aid: string, sid: string): GroupBlockView | null {
    var blocks = W.AssignRubricGrading._groupRows[aid] || {};
    var block = Object.keys(blocks)
      .map(function (k: string) {
        return blocks[k];
      })
      .find(function (b: { view?: GroupBlockView } | null) {
        return b && b.view && b.view.linked.indexOf(sid) >= 0;
      });
    return (block && block.view) || null;
  }
  /* True on `sid`'s own line on a row Graded Individually (not a Single-Point rubric's, whose comment is its Work
     On): there the Comment box is their line of their own (critOwn), as the graders write it (GraderRowNotes.
     eachHtml), so one box is one stored comment everywhere; a criterion comment they hold shows under it. */
  function mine(cid: string, aid: string, sid: string, rowId: string) {
    var a = _assessmentById(cid, aid);
    var split = a && isLinkedGroupMember(cid, aid, sid) ? _split(cid, a) : null;
    if (!split || !split.each[rowId] || W.GraderRowKinds.single(cid, a)) return false;
    return !!_blockView(aid, sid);
  }

  /* What `sid`'s row is, for the comment on row `rowId`: the group's block ({ view }) when `sid` draws the group's
     line there (its members, less any member apart on the row), or null on a member's own line. Without a row, or
     on a piece with no split, the block as before (AssignRubricGrading._groupRowFor). */
  function groupRow(cid: string, aid: string, sid: string, rowId: string) {
    var row = W.AssignRubricGrading._groupRowFor(aid, sid);
    var a = rowId != null ? _assessmentById(cid, aid) : null;
    var split = a && isLinkedGroupMember(cid, aid, sid) ? _split(cid, a) : null;
    if (!split) return row;
    var view = _blockView(aid, sid);
    if (!view || _lineSids(cid, a, view, split, rowId).group !== sid) return null;
    var members = view.members.filter(function (m: string) {
      return !_isApart(split as GroupSplit, m, rowId); // checked above
    });
    return { view: Object.assign({}, view, { members: members }) };
  }

  /* What the criterion comment borrows from here (groupRow and mine), for the class `course()` returns. */
  function critDeps(course: () => string) {
    return {
      groupRow: function (aid: string, sid: string, rowId: string) {
        return groupRow(course(), aid, sid, rowId);
      },
      mine: function (aid: string, sid: string, rowId: string) {
        return mine(course(), aid, sid, rowId);
      },
    };
  }

  /* ── Grade by Competencies ─────────────────────────────────── */

  /* Whether rubric work is drawn by its rubric (`states`: the page's choice per piece). A competency fed by several
     criteria writes them all, so on a piece whose rows split it could write a group's criterion and a member's own
     at once: there it is always drawn by its rubric, and the menu does not offer Grade by Competencies. */
  function showRubric(cid: string, a: FvAssessment, states: Record<string, boolean | undefined>) {
    if (a && a.rubricId && _split(cid, a)) return true;
    return states[a.id] !== undefined ? states[a.id] : true;
  }
  /* The card menu's Grade by Competencies (or Grade by Rubric), after a line; '' on a piece whose rows split. */
  // html-safe: ids are ours; the words are fixed
  function viewMenuHtml(
    cid: string,
    a: FvAssessment,
    shown: boolean | undefined,
    item: (attrs: string, icon: null, label: string) => string,
  ) {
    if (_split(cid, a)) return '';
    return (
      '<span class="assess-menu-sep" role="separator"></span>' +
      item(
        'data-action="setRubricView" data-aid="' + a.id + '" data-rubric="' + !shown + '"',
        null,
        shown ? 'Grade by Competencies' : 'Grade by Rubric',
      )
    );
  }

  return {
    critDeps: critDeps,
    critLabelHtml: critLabelHtml,
    fillRefused: fillRefused,
    fillRow: fillRow,
    groupRow: groupRow,
    labelHtml: labelHtml,
    mine: mine,
    rowsHtml: rowsHtml,
    showRubric: showRubric,
    viewMenuHtml: viewMenuHtml,
  };
})();

window.AssignGroupLines = AssignGroupLines; // bridge until the classic files that read it import it
