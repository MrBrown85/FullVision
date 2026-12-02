// @ts-check
/* assign-form-each.js: Grade Individually on the assessment form (docs/plans/graded-for-plan.md, slice G2; board
   "Group Work Graded Two Ways": Form, FormChosen, FormWide, FormIndividual).

   On Pair or Group work scored by rows (a rubric's criteria, or the competencies it is scored by) each row's name has
   one tick under it: ticked, the row is graded for each student (assessment.eachStudent); unticked, for the group.
   It is drawn in the rubric editor on the form, in the chosen rubric and in the Competency Rubric; never on
   Individual, Points, Complete/Incomplete or DIBELS work, and never in the Rubric Bank's editor window.

   The setting is the piece's, not the rubric's. The form holds what the teacher changed (pageState._formEach) and
   Save writes it once the piece is saved, through Grader.gradeRowIndividually (shared/grader.js) to the data layer
   (shared/data-group-rows-set.js), which keeps it with the piece's group settings. Ticking changes no score and asks
   nothing. Unticking a row of saved work asks first when a member would take the group's mark (backToGroupRowMoves);
   when the only change is that members with differing marks keep their own, it asks nothing. After Save either one
   offers Undo, which puts the row and the marks back (Colin, Nov 16), in one message with the Factor's or
   Category's (GradeChange.offerUndo). Save stops at the tick, with a sentence under it, when the piece's rubric is
   not loaded. Edit a Copy's new criteria take their original's tick (copied). Text reaches the HTML only through
   esc. */
/** @type {any} */ (window).AssignFormEach = (function () {
  'use strict';

  var TICK =
    '<span class="af-sw-box" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2l2.4 2.4 4.6-5"></path></svg></span>';
  var NOT_LOADED = 'This assessment’s rubric isn’t loaded yet, so this can’t be changed. Try again in a moment.';
  /** @type {any} */
  var _ps = null; // the Assignments page's state, from the last draw

  /** @param {string} cid @param {string} aid */
  function piece(cid, aid) {
    return (
      (getAssessments(cid) || []).find(function (/** @type {any} */ a) {
        return a && a.id === aid;
      }) || null
    );
  }

  /* The open form's ticks: { key, base (the saved piece's rows graded for each student), changes (row id → on, what
     the teacher changed), drawn (the rows last drawn, by kind), note (row id → a sentence under its tick), from (a
     copy's criterion id → its original's, from Edit a Copy) }. A new form, or another piece's, starts again. */
  /** @param {any} ps */
  function state(ps) {
    _ps = ps;
    var key = ps._editingAssessId || '';
    if (ps._formEach && ps._formEach.key === key) return ps._formEach;
    var a = key ? piece(ps.activeCourse, key) : null;
    /** @type {Record<string, boolean>} */
    var base = {};
    ((a && a.eachStudent) || []).forEach(function (/** @type {string} */ id) {
      base[id] = true;
    });
    ps._formEach = { key: key, base: base, changes: {}, drawn: { rubric: [], tags: [] }, note: {}, from: {} };
    return ps._formEach;
  }

  /* Pair or Group work scored on a rubric or by competencies. */
  /** @param {any} ps */
  function shown(ps) {
    var collab = ps.newCollaboration || 'individual';
    var mode = /** @type {any} */ (document.getElementById('af-scoremode') || {}).value || 'proficiency';
    return (collab === 'pair' || collab === 'group') && (mode === 'proficiency' || mode === 'competencies');
  }

  /* What a row shows before the teacher changes it: the saved setting, or on a copy of the rubric made for this
     piece (Edit a Copy), its original criterion's. */
  /** @param {any} s @param {string} id */
  function saved(s, id) {
    return !!s.base[id] || !!(s.from[id] && s.base[s.from[id]]);
  }
  /* Edit a Copy made criteria with new ids: `from` maps each to the criterion it copies, scored work or not. */
  /** @param {any} ps @param {Record<string, string>} from */
  function copied(ps, from) {
    Object.assign(state(ps).from, from);
  }
  /** @param {any} s @param {string} id */
  function isOn(s, id) {
    return id in s.changes ? !!s.changes[id] : saved(s, id);
  }

  // html-safe: the row's name and id through esc; the icon and box are ours
  /** @param {any} s @param {string} id @param {string} name */
  function tickHtml(s, id, name) {
    var on = isOn(s, id);
    return (
      '<button type="button" class="af-sw-kind af-each' +
      (on ? ' is-on' : '') +
      '" role="checkbox" aria-checked="' +
      on +
      '" aria-label="' +
      esc('Grade Individually: ' + (name || 'this row')) +
      '" data-each-row="' +
      esc(id) +
      '">' +
      LINE_ICONS.student +
      '<span class="af-sw-kind-name">Grade Individually</span>' +
      TICK +
      '</button>' +
      (s.note[id] ? '<p class="af-each-note" role="status">' + esc(s.note[id]) + '</p>' : '')
    );
  }

  /* RubricBank.gridHtml's options for a grid of this piece's rows: 'rubric' (the chosen rubric) or 'tags' (the
     Competency Rubric). Each row gets its tick under its name. */
  /** @param {any} ps @param {'rubric' | 'tags'} kind */
  function gridOpts(ps, kind) {
    var s = state(ps);
    var drawn = (s.drawn[kind] = []);
    if (!shown(ps)) return {};
    return {
      rowExtra: function (/** @type {any} */ c) {
        drawn.push(c.id);
        return tickHtml(s, c.id, c.name);
      },
    };
  }
  /* The tick in the rubric editor on the form, row `i` of the draft: none in the Rubric Bank's editor window. */
  /** @param {any} ps @param {any} c @param {number} i */
  function blankTick(ps, c, i) {
    if (ps._blank && ps._blank.host === 'modal') return '';
    var s = state(ps);
    if (i === 0) s.drawn.rubric = [];
    if (!shown(ps)) return '';
    s.drawn.rubric.push(c.id);
    return tickHtml(s, c.id, c.name);
  }

  /* What the form holds, for telling whether it changed (Cancel asks first). */
  /** @param {any} ps */
  function snapshot(ps) {
    var s = ps._formEach;
    return s ? JSON.stringify(Object.keys(s.changes).sort()) : '[]';
  }

  /* The ticks of row `id` show what the form holds, and its sentence under them. */
  /** @param {any} s @param {string} id */
  function paint(s, id) {
    document.querySelectorAll('.af-each[data-each-row]').forEach(function (el) {
      var btn = /** @type {HTMLElement} */ (el);
      if (btn.dataset.eachRow !== id) return;
      var on = isOn(s, id);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-checked', String(on));
      var next = btn.nextElementSibling;
      var note = next && next.classList.contains('af-each-note') ? next : null;
      if (s.note[id] && !note) {
        note = document.createElement('p');
        note.className = 'af-each-note';
        note.setAttribute('role', 'status');
        btn.after(note);
      }
      if (note && s.note[id]) note.textContent = s.note[id];
      else if (note) note.remove();
    });
  }

  /* A press on a tick. On saved work whose rubric is not loaded, the data layer cannot change the row (it fails
     closed): a sentence says so under the tick. Unticking a row of saved work asks first when a mark would move. */
  /** @param {any} ps @param {string} id */
  function press(ps, id) {
    var s = state(ps);
    var cid = ps.activeCourse;
    var a = s.key ? piece(cid, s.key) : null;
    var on = !isOn(s, id);
    delete s.note[id];
    // Pressing back to the saved setting is always allowed: it writes nothing, and lets a stopped Save go ahead.
    if (a && on !== saved(s, id) && notLoaded(cid, a)) {
      s.note[id] = NOT_LOADED;
      return paint(s, id);
    }
    var set = function () {
      if (on === saved(s, id)) delete s.changes[id];
      else s.changes[id] = on;
      paint(s, id);
    };
    // Only a mark that would move asks; members who keep their own are named after Save, with Undo.
    var moves = !on && a && s.base[id] ? backToGroupRowMoves(cid, a.id, id) : null;
    if (moves && moves.takes.length) return ask(cid, a, id, moves, set);
    set();
  }
  /* Before Save writes anything: a row change the data layer would refuse (the piece's rubric is not loaded) stops
     the save at its tick, with a sentence under it, as Title and Max Points stop it at their box. */
  /** @param {any} ps */
  function ok(ps) {
    var s = ps._formEach;
    var a = s && s.key ? piece(ps.activeCourse, s.key) : null;
    if (!a || !shown(ps) || !notLoaded(ps.activeCourse, a)) return true;
    var held = pending(s, a);
    held.forEach(function (id) {
      s.note[id] = NOT_LOADED;
      paint(s, id);
    });
    var first = [].find.call(document.querySelectorAll('.af-each[data-each-row]'), function (/** @type {any} */ b) {
      return b.dataset.eachRow === held[0];
    });
    if (first) /** @type {any} */ (first).focus();
    return !held.length;
  }
  /* The drawn rows Save would write: each the teacher changed, and each a copy takes from its original. */
  /** @param {any} s @param {any} a */
  function pending(s, a) {
    return (a.rubricId ? s.drawn.rubric : s.drawn.tags).filter(function (/** @type {string} */ id) {
      return id in s.changes || (!s.base[id] && isOn(s, id));
    });
  }
  /* The saved piece keeps its rubric and that rubric is not loaded: its rows cannot be worked out. */
  /** @param {string} cid @param {any} a */
  function notLoaded(cid, a) {
    var sel = /** @type {any} */ (document.getElementById('af-rubric'));
    return !!a.rubricId && (!sel || !sel.value || sel.value === a.rubricId) && groupRowIds(cid, a) === null;
  }

  /** @param {string} cid @param {any} a @param {string} id */
  function rowName(cid, a, id) {
    var rubric = a.rubricId ? getRubricById(cid, a.rubricId) : null;
    var crit = ((rubric && rubric.criteria) || []).find(function (/** @type {any} */ c) {
      return c && c.id === id;
    });
    var tag = crit ? null : getTagById(cid, id);
    return (crit && crit.name) || (tag && (tag.label || tag.code)) || 'this row';
  }
  /** @param {string} cid @param {string[]} ids */
  function names(cid, ids) {
    var students = getStudents(cid) || [];
    var list = ids.map(function (sid) {
      var st = students.find(function (/** @type {any} */ x) {
        return x && x.id === sid;
      });
      return st ? displayName(st) : 'A student';
    });
    if (list.length > 4) list = list.slice(0, 3).concat([list.length - 3 + ' more']);
    return joined(list);
  }
  /* Back to the group, asked first: who takes the group's mark on the row, and who keeps a mark of their own. */
  /** @param {string} cid @param {any} a @param {string} id @param {any} moves @param {() => void} go */
  function ask(cid, a, id, moves, go) {
    var row = rowName(cid, a, id);
    var title = /** @type {any} */ (document.getElementById('af-title') || {}).value || a.title || 'This assessment';
    var parts = [];
    var takes = takesOf(moves);
    parts.push(
      names(cid, takes) +
        (takes.length === 1 ? ' has' : ' have') +
        ' no mark on ' +
        row +
        ' yet and will take the group’s mark when you save.',
    );
    if (moves.apart.length)
      parts.push(
        names(cid, moves.apart) +
          ' hold different marks on ' +
          row +
          ' in their group, so each keeps their own and is graded on it alone.',
      );
    var msg = 'On “' + title.trim() + '”, ' + parts.join(' ') + ' This changes students’ grades. You can undo it.';
    showConfirm('Grade ' + row + ' as a Group?', msg, 'Grade as a Group', 'primary', go);
  }

  /* Save: after piece `aid` is saved, each row the teacher changed (and each row a copy of the rubric takes from its
     original) is written through the data layer. Gives back { text, undo } when a row back to the group moved
     anyone (Undo puts the row and the marks back, then `redraw`), for the caller's one Undo message; else null. */
  /** @param {any} ps @param {string} aid @param {() => void} redraw */
  function save(ps, aid, redraw) {
    var s = ps._formEach;
    var cid = ps.activeCourse;
    var a = s ? piece(cid, aid) : null;
    if (!a || (a.collaboration !== 'pair' && a.collaboration !== 'group') || isDibelsScored(a)) return null;
    var rows = groupRowIds(cid, a);
    if (!rows || !rows.length) return null;
    var before = structuredClone(getScores(cid));
    /** @type {{ row: string, takes: string[], apart: string[] }[]} */
    var back = [];
    pending(s, a).forEach(function (/** @type {string} */ id) {
      var row = rowIn(rows, id, a.rubricId ? 'criterion' : 'tag');
      if (!row) return;
      var want = isOn(s, id);
      if (want === isRowForEachStudent(cid, piece(cid, aid), row)) return;
      var moves = want ? null : backToGroupRowMoves(cid, aid, row);
      if (!Grader.gradeRowIndividually(cid, aid, row, want) || !moves) return;
      if (moves.takes.length || moves.apart.length) back.push({ row: row, takes: takesOf(moves), apart: moves.apart });
    });
    return back.length ? undoOf(cid, aid, back, before, redraw) : null;
  }
  /* The Undo message for what save() gave back, when nothing else offers one. */
  /** @param {{ text: string, undo: () => void } | null} u */
  function toast(u) {
    if (u) showUndoToast(u.text, u.undo);
  }
  /** @param {any} moves */
  function takesOf(moves) {
    return moves.takes.map(function (/** @type {any} */ t) {
      return t.sid;
    });
  }
  /* Row `id` as the saved piece knows it: a criterion or competency made on this form has the server's id once it
     landed. */
  /** @param {string[]} rows @param {string} id @param {string} kind */
  function rowIn(rows, id, kind) {
    if (rows.indexOf(id) >= 0) return id;
    var now = typeof _resolveKnownId === 'function' ? _resolveKnownId(kind, id) : id;
    return rows.indexOf(now) >= 0 ? now : '';
  }

  /* "Simulation is graded as a group again." for rows where a member took the group's mark, and "Priya and Jordan
     keep their own marks on Simulation." for members set apart. */
  /** @param {string} cid @param {any} a @param {{ row: string, takes: string[], apart: string[] }[]} back */
  function undoText(cid, a, back) {
    var list = back
      .filter(function (b) {
        return b.takes.length;
      })
      .map(function (b) {
        return rowName(cid, a, b.row);
      });
    var said = list.length ? [joined(list) + (list.length > 1 ? ' are' : ' is') + ' graded as a group again.'] : [];
    back.forEach(function (b) {
      if (!b.apart.length) return;
      var keep = b.apart.length === 1 ? ' keeps their own mark on ' : ' keep their own marks on ';
      said.push(names(cid, b.apart) + keep + rowName(cid, a, b.row) + '.');
    });
    return said.join(' ');
  }
  /** @param {string[]} list */
  function joined(list) {
    return list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0];
  }

  /** @param {string} cid @param {string} aid @param {{ row: string, takes: string[], apart: string[] }[]} back @param {any} before @param {() => void} redraw */
  function undoOf(cid, aid, back, before, redraw) {
    var after = structuredClone(getScores(cid));
    return {
      text: undoText(cid, piece(cid, aid), back),
      undo: function () {
        back.forEach(function (b) {
          Grader.gradeRowIndividually(cid, aid, b.row, true);
        });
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
  /** @param {string} cid @param {string} aid @param {string} sid @param {string} row @param {any} after */
  function clearCopied(cid, aid, sid, row, after) {
    var entryOf = function (/** @type {any} */ scores) {
      return (scores[sid] || []).find(function (/** @type {any} */ e) {
        return e && e.assessmentId === aid && e.tagId === row;
      });
    };
    var was = entryOf(after) || {};
    var now = entryOf(getScores(cid)) || {};
    var a = piece(cid, aid);
    var rubric = a && a.rubricId ? getRubricById(cid, a.rubricId) : null;
    var crit = ((rubric && rubric.criteria) || []).find(function (/** @type {any} */ c) {
      return c && c.id === row;
    });
    if (now.critNote && now.critNote === was.critNote) {
      if (crit) Grader.setCriterionComment(cid, sid, aid, row, '');
      else Grader.setCompetencyComment(cid, sid, aid, row, '');
    }
    if (crit && now.critBeyond && now.critBeyond === was.critBeyond) Grader.setWentBeyond(cid, sid, aid, row, '');
    var mine = getRubricCheckIds(cid, sid, aid);
    ((crit && crit.checks) || []).forEach(function (/** @type {any} */ k) {
      if (k && mine.indexOf(k.id) >= 0) Grader.setTick(cid, sid, aid, k.id, false);
    });
  }

  // A script loaded twice (the tests do) takes its earlier listener off first.
  var G = /** @type {any} */ (window);
  if (G.AssignFormEach && G.AssignFormEach.off) G.AssignFormEach.off();
  /** @param {Event} e */
  function onClick(e) {
    var t = /** @type {any} */ (e.target);
    var btn = t && t.closest ? t.closest('.af-each[data-each-row]') : null;
    if (btn && _ps) press(_ps, btn.dataset.eachRow);
  }
  document.addEventListener('click', onClick);

  return {
    gridOpts: gridOpts,
    blankTick: blankTick,
    snapshot: snapshot,
    press: press,
    ok: ok,
    save: save,
    toast: toast,
    copied: copied,
    off: function () {
      document.removeEventListener('click', onClick);
    },
  };
})();
