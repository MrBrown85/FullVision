// @ts-check
/* ── grade-change.js — a change that moves grades asks first ───────────
   Colin, Nov 16: "when doing things that change grade math, give teachers
   a warning prompt before making changes, provide undo as well."

   Which changes to an assessment move grades (shared/calc.js):
     Factor         always: the course % and the factored mean of levels.
     Category       in a Letter or Both class, and in any class when it
                    takes work into or out of a 0% category
                    (countsTowardGrades).
     Date Assigned  when it crosses the end of a reporting term: each
                    term's grade counts the work dated up to its end.
   DIBELS counts toward no grade, so it never asks. Nothing else here asks.

   The Assignments List (teacher/assign-list.js) asks through question()
   for one field on one row or many ticked rows. The assessment form
   (teacher/page-assignments.js, Save Changes) asks through askFirst() for
   everything one save changes, and offers Undo through offerUndo(). */
export const GradeChange = (function () {
  'use strict';

  var G = window;
  var TAIL = ' This changes students’ grades. You can undo it.';
  var TITLES = {
    factor: 'Change the Factor?',
    category: 'Change the Category?',
    date: 'Change the Date Assigned?',
  };
  var NAMES = { factor: 'Factor', category: 'Category', date: 'Date Assigned' };
  // The fields each change writes, so Undo can put them back.
  var KEYS = { factor: ['weight'], category: ['categoryId', 'category_id'], date: ['date', 'dateAssigned'] };

  function dateOf(a: FvAssessment | null) {
    return String((a && (a.date || a.dateAssigned || a.assigned_at || a.date_assigned)) || '').slice(0, 10);
  }
  function categoryOf(a: FvAssessment) {
    return (a && (a.categoryId || a.category_id)) || '';
  }
  function valueOf(a: FvAssessment, field: string) {
    if (field === 'factor') return G.getAssessmentWeight(a);
    if (field === 'category') return categoryOf(a);
    return dateOf(a);
  }

  /* The first reporting term whose end lies between two dates, and
     whether the move takes work out of it (later) or into it (earlier). */
  function termCrossed(cid: string, from: string, to: string) {
    if (from === to || (!from && !to)) return null;
    var terms = typeof G.getReportingTerms === 'function' ? G.getReportingTerms(cid) || [] : [];
    for (var i = 0; i < terms.length; i++) {
      var end = terms[i].ends_on;
      if (!end) continue;
      // A piece with no date assigned counts in every term (calc.js): given one
      // after a term's end it leaves that term; losing it, it joins.
      if (!from || !to) {
        if ((from || to) > end) return { label: terms[i].label || 'the term', out: !from };
      } else if (from <= end !== to <= end) return { label: terms[i].label || 'the term', out: to > end };
    }
    return null;
  }

  /* Whether setting `field` to `value` on `a` moves grades. */
  function moves(cid: string, a: FvAssessment, field: string, value: string | number) {
    if (!a || G.isDibelsScored(a)) return false;
    if (field === 'factor') return Number(value) !== G.getAssessmentWeight(a);
    if (field === 'category') {
      if ((value || '') === categoryOf(a)) return false;
      if (G.courseGradeMode(cid) !== 'proficiency') return true;
      return G.countsTowardGrades(cid, a) !== G.countsTowardGrades(cid, { categoryId: (value as string) || '' });
    }
    if (field === 'date') return !!termCrossed(cid, dateOf(a), value as string);
    return false;
  }

  function _catName(cid: string, id: string) {
    var c = id ? G.getCategoryById(cid, id) : null;
    return c ? c.name || 'Untitled' : 'No Category';
  }
  function _sharePct(cid: string, a: FvAssessment) {
    var info = G.assessmentCategoryShare(cid, a);
    return info && info.kind === 'share' ? G.formatShare(info.share, true) : '';
  }
  function _quoted(a: FvAssessment) {
    return '“' + ((a && a.title) || 'Untitled') + '”';
  }

  /* What one change does, in a sentence. `one` is the piece when there is
     one, else null and `n` pieces; `after` is the piece as it will be. */
  function _sentence(
    cid: string,
    one: FvAssessment | null,
    n: number,
    field: string,
    value: string | number,
    after?: FvAssessment,
  ) {
    var name = one ? _quoted(one) : _assessmentCount(n);
    if (field === 'factor') {
      var msg = name + ' will count ' + G.formatFactor(value) + ' as much as work at Factor 1×.';
      var next = after || (one && Object.assign({}, one, { weight: Number(value) }));
      if (one && next && categoryOf(next) === categoryOf(one)) {
        var was = _sharePct(cid, one);
        var now = _sharePct(cid, next);
        if (was && now && was !== now) msg += ' Its share of its category goes from ' + was + ' to ' + now + '.';
      }
      return msg;
    }
    if (field === 'category') {
      var to = _catName(cid, value as string);
      var msg2 = one
        ? name + ' moves from ' + _catName(cid, categoryOf(one)) + ' to ' + to + '.'
        : name + ' move to ' + to + '.';
      if (!G.countsTowardGrades(cid, { categoryId: (value as string) || '' }))
        msg2 += ' ' + to + ' counts 0%, so ' + (one ? 'it' : 'they') + ' will count toward no grade.';
      else if (one && !G.countsTowardGrades(cid, one)) msg2 += ' It will start counting toward grades.';
      return msg2;
    }
    var crossed = termCrossed(cid, dateOf(one), value as string);
    return (
      name +
      (crossed && crossed.out ? ' moves out of ' : ' moves into ') +
      (crossed ? crossed.label : 'the term') +
      '’s grades.'
    );
  }

  /* The question before setting one field on `pieces` (the List), or null
     when no grade moves. `bulk`: the ticked rows, asked about together. */
  function question(cid: string, pieces: FvAssessment[], field: string, value: string | number, bulk: boolean) {
    var hit = pieces.filter(function (a) {
      return moves(cid, a, field, value);
    });
    if (!hit.length) return null;
    var one = hit.length === 1 && !bulk ? hit[0] : null;
    if (field === 'date' && !one) one = hit[0];
    return {
      title: TITLES[field as 'factor'],
      message: _sentence(cid, one, hit.length, field, value) + TAIL,
      ok: bulk ? 'Set ' + NAMES[field as 'factor'] : 'Change ' + (field === 'date' ? 'Date' : NAMES[field as 'factor']),
    };
  }

  /* The question before moving several pieces' dates assigned by
     different amounts (Bulk Edit's All Dates): `to` maps each piece's id to
     its new date, `ok` is the words of what the teacher chose. It names
     every piece that moves across a term's end, or null when none does. */
  function datesQuestion(cid: string, pieces: FvAssessment[], to: Record<string, string>, ok: string) {
    var hit = pieces.filter(function (a) {
      return moves(cid, a, 'date', to[a.id]);
    });
    if (!hit.length) return null;
    var crossed = hit.map(function (a) {
      var c = termCrossed(cid, dateOf(a), to[a.id]);
      return (c && c.out ? 'out of ' : 'into ') + (c ? c.label : 'the term') + '’s grades';
    });
    var same = crossed.every(function (c) {
      return c === crossed[0];
    });
    var names = hit.map(_quoted);
    var who = names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
    var where = same ? crossed[0] : 'across the end of a reporting term';
    return {
      title: TITLES.date,
      message: who + (hit.length === 1 ? ' moves ' : ' move ') + where + '.' + TAIL,
      ok: ok,
    };
  }

  /* The fields a save from `before` to `after` changes that move grades. */
  function _formFields(cid: string, before: FvAssessment, after: FvAssessment) {
    return ['factor', 'category', 'date'].filter(function (f) {
      return moves(cid, before, f, valueOf(after, f));
    });
  }

  /* The question before the form saves `after` over `before`, or null. */
  function formQuestion(cid: string, before: FvAssessment, after: FvAssessment) {
    var fields = _formFields(cid, before, after);
    if (!fields.length) return null;
    return {
      title: fields.length === 1 ? TITLES[fields[0] as 'factor'] : 'Change How This Counts?',
      message:
        fields
          .map(function (f) {
            return _sentence(cid, before, 1, f, valueOf(after, f), after);
          })
          .join(' ') + TAIL,
      ok: 'Save Changes',
    };
  }

  /* The form's guard, as its other guards: when the save moves grades and
     the teacher has not said yes to this change, ask, and on yes run
     `retry` (the save again). True when it took over the save. A yes holds
     through the save's later steps (a rubric made on the form is saved
     after it, and the save runs again) until the save is done (offerUndo)
     or a form opens (forget). */
  var _approved: string | null = null;
  function askFirst(cid: string, before: FvAssessment, after: FvAssessment, retry: () => void) {
    var q = formQuestion(cid, before, after);
    if (!q || typeof G.showConfirm !== 'function') return false;
    var said = cid + '|' + (before && before.id) + '|' + q.message;
    if (_approved === said) return false;
    G.showConfirm(q.title, q.message, q.ok, 'primary', function () {
      _approved = said;
      retry();
    });
    return true;
  }

  /* Puts back what moved grades on piece `aid`: the fields of `before`
     for each of `fields`. */
  function restore(cid: string, aid: string, before: FvAssessment, fields: string[]) {
    var list = G.getAssessments(cid);
    var a = list.find(function (x: FvAssessment) {
      return x && x.id === aid;
    });
    if (!a) return false;
    fields.forEach(function (f) {
      KEYS[f as 'factor'].forEach(function (k) {
        if (k in before) (a as Loose<FvAssessment>)[k] = (before as Loose<FvAssessment>)[k];
        else delete (a as Loose<FvAssessment>)[k];
      });
    });
    G.saveAssessments(cid, list);
    return true;
  }

  /* After the form saved a change that moved grades: Undo, on the app's
     Undo toast, puts those fields back without asking; then `redraw`.
     `also` is another Undo the same save made (Grade Individually's,
     teacher/assign-form-each-save.js): one message names both and its
     Undo undoes both, so neither replaces the other. */
  function offerUndo(
    cid: string,
    before: FvAssessment,
    after: FvAssessment,
    redraw: () => void,
    also: { text: string; undo: () => void } | null,
  ) {
    _approved = null;
    var fields = _formFields(cid, before, after);
    if (typeof G.showUndoToast !== 'function') return;
    if (!fields.length) return also && also.text ? G.showUndoToast(also.text, also.undo) : undefined;
    var text =
      fields.length === 1
        ? 'Changed the ' + NAMES[fields[0] as 'factor'] + ' of ' + _quoted(before) + '.'
        : 'Changed how ' + _quoted(before) + ' counts.';
    G.showUndoToast(also && also.text ? text + ' ' + also.text : text, function () {
      if (also) also.undo();
      if (restore(cid, before.id, before, fields)) redraw();
    });
  }

  return {
    moves: moves,
    question: question,
    datesQuestion: datesQuestion,
    formQuestion: formQuestion,
    askFirst: askFirst,
    offerUndo: offerUndo,
    forget: function () {
      _approved = null;
    },
    restore: restore,
    termCrossed: termCrossed,
  };
})();

window.GradeChange = GradeChange; // bridge until the classic files that read it import it
