// @ts-check
/* assign-form-each-save.js: what Save does with Grade Individually's ticks (teacher/assign-form-each.js;
   docs/plans/graded-for-plan.md, slice G2, rules 5 and 6).

   Save Changes asks first (askFirst), before anything is written, when a row going back to the group would give a
   member with nothing on it the group's mark, comment, Went Beyond note or checkboxes. It works that out on the
   piece as Save will write it (the form's pairs or groups, not the stored ones), through the data layer's
   groupRowMovesOn, so the question and the write use the same groups. Members whose differing marks they keep are
   named in the question when it is asked, and after Save otherwise; nothing is asked for them alone.

   Once the piece is saved, save() writes each row through Grader.gradeRowIndividually and gives back one Undo for
   the whole save: it puts back every row the save changed (ticked on or off, a mark moved or not) and the marks,
   comments and checkboxes it copied. The caller shows it, alone (toast) or in one message with the Factor's or
   Category's (GradeChange.offerUndo). An answered question holds only for the form it was asked on (reset). */
import { AssignFormEach } from './assign-form-each.ts';
import type { AssignEachState } from './assign-form-each.ts';

export const AssignFormEachSave = (function () {
  'use strict';

  var _approved = ''; // the question the teacher said yes to, on this form
  function E() {
    return AssignFormEach._in;
  }
  function grouped(a: FvAssessment) {
    return !!a && (a.collaboration === 'pair' || a.collaboration === 'group') && !isDibelsScored(a);
  }

  /* Save Changes, before anything is written: `next` is the piece as it will be saved over `before`. Individual work
     keeps no rows of its own (the server drops them), so `next` loses them when it is Individual or was. True while
     a question waits; Yes calls `retry`, which saves. */
  function askFirst(ps: AssignPageState, before: FvAssessment, next: FvAssessment, retry: () => void) {
    if (!grouped(before) || !grouped(next)) {
      delete next.eachStudent;
      delete next.apart;
    }
    var s = ps._formEach;
    if (!s || !s.key || !grouped(next) || typeof showConfirm !== 'function') return false;
    var q = question(ps, s, before, next);
    if (!q || _approved === q.message) return false;
    var said = q.message;
    showConfirm(q.title, said, 'Grade as a Group', 'primary', function () {
      _approved = said;
      retry();
    });
    return true;
  }

  /* The question, or null when no grade would move. Edit a Copy on scored work moves the marks onto the copy's rows
     after Save: until then they sit on the original's rows, so those are asked about. */
  function question(ps: AssignPageState, s: AssignEachState, before: FvAssessment, next: FvAssessment) {
    var cid = ps.activeCourse;
    // Asked before the copy is saved (assign-past.js), so a copy still held for the form counts too.
    var held = ps._pendingFormRubric;
    var move =
      (ps._scoreMoveAfterSave && ps._scoreMoveAfterSave.aid === before.id) ||
      !!(held && held._copiedFrom && held.id === next.rubricId);
    var piece = Object.assign(structuredClone(next), { id: before.id }, move ? { rubricId: before.rubricId } : {});
    var rows = groupRowIds(cid, piece) || [];
    var said: string[] = [];
    var named: string[] = [];
    E()
      .pending(s, next)
      .forEach(function (id: string) {
        if (E().isOn(s!, id)) return;
        var row = E().rowIn(rows, (move && s.from[id]) || id, next.rubricId ? 'criterion' : 'tag');
        var moves = row ? groupRowMovesOn(cid, piece, row) : null;
        if (!moves || !moves.takes.length) return;
        var name = E().rowName(cid, next, id);
        var takes = moves.takes.map(function (t) {
          return t.sid;
        });
        said.push(
          E().names(cid, takes) +
            (takes.length === 1 ? ' has' : ' have') +
            ' nothing on ' +
            name +
            ' yet and will take the group’s ' +
            E().joined(what(cid, piece, row, moves.takes)) +
            ' when you save.',
        );
        if (moves.apart.length)
          said.push(E().names(cid, moves.apart) + ' hold different marks on ' + name + ', so each keeps their own.');
        named.push(name);
      });
    if (!said.length) return null;
    var title =
      ((document.getElementById('af-title') || {}) as HTMLInputElement).value || before.title || 'This assessment';
    return {
      title: named.length === 1 ? 'Grade ' + named[0] + ' as a Group?' : 'Grade These Rows as a Group?',
      message: 'On “' + title.trim() + '”, ' + said.join(' ') + ' This changes students’ grades. You can undo it.',
    };
  }
  /* What the members giving their row to the others hold on it: mark, comment, Went Beyond note, checkboxes. */
  function what(cid: string, a: FvAssessment, row: string, takes: { from: string }[]) {
    var rubric = a.rubricId ? getRubricById(cid, a.rubricId) : null;
    var crit = ((rubric && rubric.criteria) || []).find(function (c: FvCriterion) {
      return c && c.id === row;
    });
    var checks = ((crit && crit.checks) || []).map(function (k: FvRubricCheck) {
      return k && k.id;
    });
    var has = { mark: false, comment: false, beyond: false, boxes: false };
    takes.forEach(function (t) {
      var e: FvScoreEntry =
        (getScores(cid)[t.from] || []).find(function (x: FvScoreEntry) {
          return x && x.assessmentId === a.id && x.tagId === row;
        }) || {};
      has.mark = has.mark || isScoreEntered(a, e);
      has.comment = has.comment || !!e.critNote;
      has.beyond = has.beyond || !!e.critBeyond;
      has.boxes =
        has.boxes ||
        getRubricCheckIds(cid, t.from, a.id).some(function (k: string) {
          return checks.indexOf(k) >= 0;
        });
    });
    var out = [];
    if (has.mark) out.push('mark');
    if (has.comment) out.push('comment');
    if (has.beyond) out.push('Went Beyond note');
    if (has.boxes) out.push('checkboxes');
    return out.length ? out : ['mark'];
  }

  /* After piece `aid` is saved: each row the teacher changed (and each a copy takes from its original) is written.
     Gives back { text, undo } when any row was written, else null; `text` is '' when no member's marks moved or were
     kept apart, and then no message is shown for the rows alone. */
  function save(ps: AssignPageState, aid: string, redraw: () => void) {
    var s = ps._formEach;
    var cid = ps.activeCourse;
    var a = s ? E().piece(cid, aid) : null;
    _approved = '';
    if (!grouped(a)) return null;
    var rows = groupRowIds(cid, a);
    if (!rows || !rows.length) return null;
    var before = structuredClone(getScores(cid));
    var keys = structuredClone({ each: a.eachStudent, apart: a.apart });
    var back: { row: string; takes: string[]; apart: string[] }[] = [];
    var wrote = false;
    E()
      .pending(s!, a)
      .forEach(function (id: string) {
        var row = E().rowIn(rows!, id, a.rubricId ? 'criterion' : 'tag');
        if (!row) return;
        var want = E().isOn(s!, id);
        var now = isRowForEachStudent(cid, E().piece(cid, aid), row);
        // A copy's row takes its original's setting first, so going back to the group moves what was asked about.
        if (s!.from[id] && E().saved(s!, id) && !now) now = wrote = Grader.gradeRowIndividually(cid, aid, row, true);
        if (want === now) return;
        var moves = want ? null : backToGroupRowMoves(cid, aid, row);
        if (!Grader.gradeRowIndividually(cid, aid, row, want)) return;
        wrote = true;
        if (moves && (moves.takes.length || moves.apart.length))
          back.push({ row: row, takes: takesOf(moves), apart: moves.apart });
      });
    return wrote ? undoOf(cid, aid, back, before, keys, redraw) : null;
  }
  function takesOf(moves: { takes: { sid: string }[] }) {
    return moves.takes.map(function (t) {
      return t.sid;
    });
  }
  /* Save's Undo shown alone, when nothing else in the save offers one. */
  function toast(u: { text: string; undo: () => void } | null) {
    if (u && u.text) showUndoToast(u.text, u.undo);
  }

  /* "Simulation is graded as a group again." for rows where a member took the group's mark, and "Priya and Jordan
     keep their own marks on Simulation." for members set apart. */
  function undoText(cid: string, a: FvAssessment, back: { row: string; takes: string[]; apart: string[] }[]) {
    var list = back
      .filter(function (b) {
        return b.takes.length;
      })
      .map(function (b) {
        return E().rowName(cid, a, b.row);
      });
    var said = list.length ? [E().joined(list) + (list.length > 1 ? ' are' : ' is') + ' graded as a group again.'] : [];
    back.forEach(function (b) {
      if (!b.apart.length) return;
      var keep = b.apart.length === 1 ? ' keeps their own mark on ' : ' keep their own marks on ';
      said.push(E().names(cid, b.apart) + keep + E().rowName(cid, a, b.row) + '.');
    });
    return said.join(' ');
  }

  /* Undo for the whole save: the piece's rows go back to how they were before it (`keys`), the levels the rows
     copied come off (Grader.undo), and so do the comments and checkboxes they brought. */
  function undoOf(
    cid: string,
    aid: string,
    back: { row: string; takes: string[]; apart: string[] }[],
    before: Record<string, FvScoreEntry[]>,
    keys: { each: FvAssessment['eachStudent']; apart: FvAssessment['apart'] },
    redraw: () => void,
  ) {
    var after = structuredClone(getScores(cid));
    return {
      text: undoText(cid, E().piece(cid, aid), back),
      undo: function () {
        var list = getAssessments(cid);
        var a = list.find(function (x: FvAssessment) {
          return x && x.id === aid;
        });
        if (!a) return;
        if (keys.each) a.eachStudent = keys.each;
        else delete a.eachStudent;
        if (keys.apart) a.apart = keys.apart;
        else delete a.apart;
        saveAssessments(cid, list);
        Grader.undo(cid, before, after);
        back.forEach(function (b) {
          b.takes.forEach(function (sid) {
            clearCopied(cid, aid, sid, b.row, after);
          });
        });
        redraw();
      },
    };
  }
  /* Undo for a member who took the group's mark on `row`: they had nothing on it, so the comments and checkboxes it
     brought come off too (Grader.undo puts back the level). A comment changed since stays. */
  function clearCopied(cid: string, aid: string, sid: string, row: string, after: Record<string, FvScoreEntry[]>) {
    var entryOf = function (scores: Record<string, FvScoreEntry[]>) {
      return (scores[sid] || []).find(function (e) {
        return e && e.assessmentId === aid && e.tagId === row;
      });
    };
    var was: Partial<FvScoreEntry> = entryOf(after) || {};
    var now: Partial<FvScoreEntry> = entryOf(getScores(cid)) || {};
    var a = E().piece(cid, aid);
    var rubric = a && a.rubricId ? getRubricById(cid, a.rubricId) : null;
    var crit = ((rubric && rubric.criteria) || []).find(function (c: FvCriterion) {
      return c && c.id === row;
    });
    if (now.critNote && now.critNote === was.critNote) {
      if (crit) Grader.setCriterionComment(cid, sid, aid, row, '');
      else Grader.setCompetencyComment(cid, sid, aid, row, '');
    }
    if (crit && now.critBeyond && now.critBeyond === was.critBeyond) Grader.setWentBeyond(cid, sid, aid, row, '');
    var mine = getRubricCheckIds(cid, sid, aid);
    ((crit && crit.checks) || []).forEach(function (k: FvRubricCheck) {
      if (k && mine.indexOf(k.id) >= 0) Grader.setTick(cid, sid, aid, k.id, false);
    });
  }

  return {
    askFirst: askFirst,
    save: save,
    toast: toast,
    reset: function () {
      _approved = '';
    },
  };
})();

window.AssignFormEachSave = AssignFormEachSave; // bridge until the classic files that read it import it
