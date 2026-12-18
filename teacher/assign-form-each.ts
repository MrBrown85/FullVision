// @ts-check
/* assign-form-each.js: Grade Individually on the assessment form (docs/plans/graded-for-plan.md, slice G2; board
   "Group Work Graded Two Ways": Form, FormChosen, FormWide, FormIndividual).

   On Pair or Group work scored by rows (a rubric's criteria, or the competencies it is scored by) each row's name has
   one tick under it: ticked, the row is graded for each student (assessment.eachStudent); unticked, for the group.
   It is drawn in the rubric editor on the form, in the chosen rubric and in the Competency Rubric; never on
   Individual, Points, Complete/Incomplete or DIBELS work.

   The setting is the piece's. A rubric keeps one too, as its default (slice G6, criterion.gradeIndividually): the
   Rubric Bank's editor window draws the same tick on every criterion, always, and it saves with the rubric
   (defaultTick). A piece takes a copy when the rubric is attached: a row a saved Pair or Group piece does not have yet
   (a new piece, a rubric changed on the form, work that was Individual) starts from its criterion's default, and
   Save writes it to the piece. A row the piece has keeps the piece's setting, so editing the rubric later never
   changes a piece, and ticking on the form never changes the rubric. The form holds what the teacher changed (pageState._formEach) from
   the moment a form opens (reset) until Save, which asks and writes in teacher/assign-form-each-save.js. A press
   asks nothing; on saved work whose rubric is not loaded it changes nothing and says so under the tick, in a live
   region a screen reader announces, and Save stops there too (ok). Edit a Copy's new criteria take their original's
   tick (copied). The piece's server id, landing while the form is open, keeps the ticks (state). Text reaches the HTML only
   through esc. */
import { esc } from '../shared/html.ts';

/** The open form's ticks for Pair or Group work (see `state`). */
export interface AssignEachState {
  key: string;
  base: Record<string, boolean>;
  changes: Record<string, boolean>;
  drawn: { rubric: string[]; tags: string[] };
  note: Record<string, string>;
  from: Record<string, string>;
  own: { cid: string; rubricId: string } | null;
  dflt: Record<string, boolean>;
}

export const AssignFormEach = (function () {
  'use strict';

  var TICK =
    '<span class="af-sw-box" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2l2.4 2.4 4.6-5"></path></svg></span>';
  var NOT_LOADED = 'This assessment’s rubric isn’t loaded yet, so this can’t be changed. Try again in a moment.';
  var _ps: AssignPageState | null = null; // the Assignments page's state, from the last draw

  function piece(cid: string, aid: string) {
    return (
      (getAssessments(cid) || []).find(function (a: FvAssessment) {
        return a && a.id === aid;
      }) || null
    );
  }

  /* The open form's ticks: { key, base (the saved piece's rows graded for each student), changes (row id → on, what
     the teacher changed), drawn (the rows last drawn, by kind), note (row id → a sentence under its tick), from (a
     copy's criterion id → its original's, from Edit a Copy) }. A new form, or another piece's, starts again. */
  function state(ps: AssignPageState) {
    _ps = ps;
    var key = ps._editingAssessId || '';
    var was = ps._formEach;
    // The piece got its server id while its form is open (shared/data.js): its ticks go with it.
    if (was && was.key && key && was.key !== key && _resolveKnownId('assessment', was.key) === key) was.key = key;
    if (was && was.key === key) return was;
    var a = key ? piece(ps.activeCourse, key) : null;
    var base: Record<string, boolean> = {};
    // Individual work has no rows of its own, whatever an old copy of the piece still holds (as on the server).
    var group = a && (a.collaboration === 'pair' || a.collaboration === 'group');
    ((group && a.eachStudent) || []).forEach(function (id: string) {
      base[id] = true;
    });
    ps._formEach = {
      key: key,
      base: base,
      changes: {},
      drawn: { rubric: [], tags: [] },
      note: {},
      from: {},
      // The saved piece's rubric, when it is Pair or Group work: its rows are the piece's own (G6). `dflt` holds each
      // criterion's default as last drawn; a competency is never in it.
      own: group ? { cid: ps.activeCourse, rubricId: a.rubricId || '' } : null,
      dflt: {},
    };
    return ps._formEach;
  }

  /* Pair or Group work scored on a rubric or by competencies. */
  function shown(ps: AssignPageState) {
    var collab = ps.newCollaboration || 'individual';
    var mode = ((document.getElementById('af-scoremode') || {}) as HTMLInputElement).value || 'proficiency';
    return (collab === 'pair' || collab === 'group') && (mode === 'proficiency' || mode === 'competencies');
  }

  /* What a row shows before the teacher changes it: the saved setting, or on a copy of the rubric made for this
     piece (Edit a Copy), its original criterion's. A criterion the piece does not have yet takes its rubric's default:
     the rubric is being attached (G6). */
  function saved(s: AssignEachState, id: string) {
    if (id in s.dflt && !owned(s, s.from[id] || id)) return !!s.dflt[id];
    return !!s.base[id] || !!(s.from[id] && s.base[s.from[id]]);
  }
  /* Criterion `id` is a row of the saved Pair or Group piece: on its rubric. */
  function owned(s: AssignEachState, id: string) {
    var rubric = s.own && s.own.rubricId ? getRubricById(s.own.cid, s.own.rubricId) : null;
    return ((rubric && rubric.criteria) || []).some(function (c: FvCriterion) {
      return c && c.id === id;
    });
  }
  /* Edit a Copy made criteria with new ids: `from` maps each to the criterion it copies, scored work or not. */
  function copied(ps: AssignPageState, from: Record<string, string>) {
    Object.assign(state(ps).from, from);
  }
  function isOn(s: AssignEachState, id: string) {
    return id in s.changes ? !!s.changes[id] : saved(s, id);
  }

  // html-safe: the row's name and id through esc; the icon and box are ours
  function tickHtml(s: AssignEachState, id: string, name?: string) {
    var on = isOn(s, id);
    return (
      '<button type="button" class="af-sw-kind af-each' +
      (on ? ' is-on' : '') +
      '" role="checkbox" aria-checked="' +
      on +
      '" aria-label="' +
      esc('Grade Individually: ' + (name || 'this row')) +
      '" aria-describedby="af-each-note-' +
      esc(id) +
      '" data-each-row="' +
      esc(id) +
      '">' +
      LINE_ICONS.student +
      '<span class="af-sw-kind-name">Grade Individually</span>' +
      TICK +
      '</button>' +
      // Always drawn, empty until needed: a sentence put into it later is announced.
      '<p class="af-each-note" id="af-each-note-' +
      esc(id) +
      '" aria-live="polite">' +
      esc(s.note[id] || '') +
      '</p>'
    );
  }

  /* RubricBank.gridHtml's options for a grid of this piece's rows: 'rubric' (the chosen rubric) or 'tags' (the
     Competency Rubric). Each row gets its tick under its name. */
  function gridOpts(ps: AssignPageState, kind: 'rubric' | 'tags') {
    var s = state(ps);
    var drawn: string[] = (s.drawn[kind] = []);
    if (!shown(ps)) return {};
    return {
      rowExtra: function (c: FvCriterion) {
        drawn.push(c.id);
        if (kind === 'rubric') s.dflt[c.id] = !!c.gradeIndividually;
        return tickHtml(s, c.id, c.name);
      },
    };
  }
  /* The tick in the rubric editor on the form, row `i` of the draft; in the Rubric Bank's editor window, the
     rubric's own default (defaultTick). */
  function blankTick(ps: AssignPageState, c: FvCriterion, i: number) {
    if (ps._blank && ps._blank.host === 'modal') return defaultTick(ps, c, i);
    var s = state(ps);
    if (i === 0) s.drawn.rubric = [];
    if (!shown(ps)) return '';
    s.drawn.rubric.push(c.id);
    s.dflt[c.id] = !!c.gradeIndividually;
    return tickHtml(s, c.id, c.name);
  }

  /* The rubric's default for criterion `i` of the draft in the editor window: the same tick, shown on every rubric
     (a rubric is not tied to group work outside a piece). It saves with the rubric; no piece changes. */
  // html-safe: the criterion's name through esc; the icon and box are ours
  function defaultTick(ps: AssignPageState, c: FvCriterion, i: number) {
    _ps = ps;
    var on = !!c.gradeIndividually;
    return (
      '<button type="button" class="af-sw-kind af-each' +
      (on ? ' is-on' : '') +
      '" role="checkbox" aria-checked="' +
      on +
      '" aria-label="' +
      esc('Grade Individually: ' + (c.name || 'this criterion')) +
      '" title="Used when this rubric is on pair or group work." data-each-default="' +
      i +
      '">' +
      LINE_ICONS.student +
      '<span class="af-sw-kind-name">Grade Individually</span>' +
      TICK +
      '</button>'
    );
  }
  /* A press on the editor window's tick (the page it was drawn on): the draft's criterion changes, saved with the
     rubric (Cancel asks first). */
  function pressDefault(btn: HTMLElement) {
    var b = _ps && _ps._blank;
    var c = b && b.host === 'modal' && b.draft.criteria[Number(btn.dataset.eachDefault)];
    if (!c) return;
    c.gradeIndividually = !c.gradeIndividually;
    if (!c.gradeIndividually) delete c.gradeIndividually;
    b!.touched = true;
    btn.classList.toggle('is-on', !!c.gradeIndividually);
    btn.setAttribute('aria-checked', String(!!c.gradeIndividually));
  }

  /* A rubric built on this form (Blank or the Competency Rubric, not a copy), saved with the piece: on Pair or Group
     work the form's ticks become its own defaults (Colin, Dec 2: "Yes, for a new rubric"). */
  function keepAsDefaults(ps: AssignPageState, rubric: FvRubric) {
    var s = ps._formEach;
    if (!s || !shown(ps)) return;
    (rubric.criteria || []).forEach(function (c: FvCriterion) {
      if (c && isOn(s!, c.id)) c.gradeIndividually = true;
      else if (c) delete c.gradeIndividually;
    });
  }

  /* What the form holds, for telling whether it changed (Cancel asks first). */
  function snapshot(ps: AssignPageState) {
    var s = ps._formEach;
    return s ? JSON.stringify(Object.keys(s.changes).sort()) : '[]';
  }

  /* The ticks of row `id` show what the form holds, and its sentence under them. */
  function paint(s: AssignEachState, id: string) {
    document.querySelectorAll('.af-each[data-each-row]').forEach(function (el) {
      var btn = el as HTMLElement;
      if (btn.dataset.eachRow !== id) return;
      var on = isOn(s, id);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-checked', String(on));
      var note = btn.nextElementSibling;
      if (note && note.classList.contains('af-each-note')) note.textContent = s.note[id] || '';
    });
  }

  /* A press on a tick. On saved work whose rubric is not loaded, the data layer cannot change the row (it fails
     closed): a sentence says so under the tick. Nothing is asked here: Save asks, on the groups it saves. */
  function press(ps: AssignPageState, id: string) {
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
    if (on === saved(s, id)) delete s.changes[id];
    else s.changes[id] = on;
    paint(s, id);
  }
  /* Before Save writes anything: a row change the data layer would refuse (the piece's rubric is not loaded) stops
     the save at its tick, with a sentence under it, as Title and Max Points stop it at their box. */
  function ok(ps: AssignPageState) {
    var s = ps._formEach;
    var a = s && s.key ? piece(ps.activeCourse, s.key) : null;
    if (!a || !shown(ps) || !notLoaded(ps.activeCourse, a)) return true;
    var held = pending(s!, a);
    held.forEach(function (id: string) {
      s!.note[id] = NOT_LOADED;
      paint(s!, id);
    });
    var first = [].find.call(document.querySelectorAll('.af-each[data-each-row]'), function (b: HTMLElement) {
      return b.dataset.eachRow === held[0];
    });
    if (first) (first as HTMLElement).focus();
    return !held.length;
  }
  /* The drawn rows Save would write: each the teacher changed, and each a copy takes from its original. */
  function pending(s: AssignEachState, a: FvAssessment) {
    return (a.rubricId ? s.drawn.rubric : s.drawn.tags).filter(function (id: string) {
      return id in s.changes || (!s.base[id] && isOn(s, id));
    });
  }
  /* The saved piece keeps its rubric and that rubric is not loaded: its rows cannot be worked out. */
  function notLoaded(cid: string, a: FvAssessment) {
    var sel = document.getElementById('af-rubric') as HTMLInputElement;
    return !!a.rubricId && (!sel || !sel.value || sel.value === a.rubricId) && groupRowIds(cid, a) === null;
  }

  function rowName(cid: string, a: FvAssessment, id: string) {
    // A rubric made on the form is held, not yet in the class's rubrics, until the save (assign-crud.js).
    var held = _ps && _ps._pendingFormRubric;
    var rubric = a.rubricId ? getRubricById(cid, a.rubricId) || (held && held.id === a.rubricId ? held : null) : null;
    var crit = ((rubric && rubric.criteria) || []).find(function (c: FvCriterion) {
      return c && c.id === id;
    });
    var tag = crit ? null : getTagById(cid, id);
    return (crit && crit.name) || (tag && (tag.label || tag.code)) || 'this row';
  }
  function names(cid: string, ids: string[]) {
    var students = getStudents(cid) || [];
    var list = ids.map(function (sid) {
      var st = students.find(function (x: FvStudent) {
        return x && x.id === sid;
      });
      return st ? displayName(st) : 'A student';
    });
    if (list.length > 4) list = list.slice(0, 3).concat([list.length - 3 + ' more']);
    return joined(list);
  }
  function joined(list: string[]) {
    return list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0];
  }
  /* Row `id` as the saved piece knows it: a criterion or competency made on this form has the server's id once it
     landed. */
  function rowIn(rows: string[], id: string, kind: string) {
    if (rows.indexOf(id) >= 0) return id;
    var now = typeof _resolveKnownId === 'function' ? _resolveKnownId(kind, id) : id;
    return rows.indexOf(now) >= 0 ? now : '';
  }

  /* A form opens (a new one, or Edit) or the page starts: the ticks start from the piece as saved, and no question
     answered on another form carries over. */
  function reset(ps: AssignPageState) {
    ps._formEach = null;
    var G = window;
    if (G.AssignFormEachSave) G.AssignFormEachSave.reset();
    if (G.GradeChange) G.GradeChange.forget(); // nor the Factor's
  }

  // A script loaded twice (the tests do) takes its earlier listener off first.
  var G = window;
  if (G.AssignFormEach && G.AssignFormEach.off) G.AssignFormEach.off();
  function onClick(e: Event) {
    var t = e.target as HTMLElement;
    var btn = t && t.closest ? t.closest<HTMLElement>('.af-each[data-each-row]') : null;
    if (btn && _ps) press(_ps, btn.dataset.eachRow!);
    var dflt = t && t.closest ? t.closest<HTMLElement>('.af-each[data-each-default]') : null;
    if (dflt) pressDefault(dflt);
  }
  document.addEventListener('click', onClick);

  return {
    gridOpts: gridOpts,
    blankTick: blankTick,
    snapshot: snapshot,
    press: press,
    pressDefault: pressDefault,
    keepAsDefaults: keepAsDefaults,
    ok: ok,
    copied: copied,
    reset: reset,
    // For teacher/assign-form-each-save.js, loaded after it.
    _in: {
      piece: piece,
      state: state,
      isOn: isOn,
      saved: saved,
      pending: pending,
      rowName: rowName,
      names: names,
      joined: joined,
      rowIn: rowIn,
    },
    off: function () {
      document.removeEventListener('click', onClick);
    },
  };
})();

window.AssignFormEach = AssignFormEach; // bridge until the classic files that read it import it
