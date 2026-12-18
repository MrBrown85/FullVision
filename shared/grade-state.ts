// @ts-check
/* grade-state.js — the Draft and Returned rule.
 *
 * Every grade is Draft or Returned
 * (docs/plans/student-page-build-plan.md, 1.2). The teacher's working copy
 * stays in the scores, as always. Beside it, one row per student per
 * assessment says what the student has been given. This file is the rule
 * that keeps that row, as plain functions: no DOM, no network, and nothing
 * read from the data layer but in the functions for the screens at the
 * bottom (stateOf, the counts of drafts, who a Return returns and the
 * words that say so).
 *
 * The server keeps the same rule in database triggers. One file of worked
 * cases (tests/fixtures/grade-state-cases.json) runs through both, so the
 * two cannot drift.
 *
 * A COPY of a grade:
 *   { v: 1, value, modifier, comment,          the score row: points, a mark
 *                                              or the Overall level, its + or
 *                                              −, the Overall Comment
 *     out_of:                                  a points score's own total, only when it has one
 *     tags:     { id: { value, modifier, comment } },           competencies
 *     criteria: { id: { value, modifier, comment, beyond } },   rubric rows
 *     checks:   [ id, … ],                     ticked boxes, sorted
 *     quiz:     { try, marked, notes } }       a quiz's confirmed try, its marking and its For the Student notes
 * A blank comment is null. A row with no level and no note is left out. A
 * grade with nothing in it is null, never an empty copy. A status (Missing,
 * Excused, Late) and the Note for the Report are not in a copy, so neither
 * ever makes a draft.
 *
 * A ROW (the server's grade_return row, nulls left out):
 *   { is_draft, returned_at, returned_copy, previous_copy, updated_at,
 *     seen_at, taken_back_at }
 *   is_draft       the working copy holds something the student has not
 *                  been given
 *   returned_at    when the grade was last returned
 *   returned_copy  the grade as last returned, kept only while a draft sits
 *                  on a returned grade
 *   previous_copy  the grade the student had before the newest return
 *   updated_at     when a returned grade last changed for the student
 *   seen_at        when the student last opened the piece
 *   taken_back_at  the piece was taken back then, and waits for the next
 *                  Return whatever is saved in between, grade or no grade;
 *                  previous_copy is the grade the student had
 * No row and no grade: nothing is returned and nothing waits. No row and a
 * grade: the grade was there before the rule was kept, so it is Returned
 * (existing scores become Returned).
 *
 * A CLASS: { student_page, return_grades }. It holds grades when the student
 * page is on and Return Grades is When I Return Them ('on_return'). Any
 * other class returns every save at once. A class that stops holding grades
 * (As Soon As I Save is chosen, or the student page is turned off) returns
 * every waiting draft as part of that change (afterSettingChange).
 *
 * WHAT A STUDENT IS GIVEN is read from the row and the working copy, never
 * stored (studentCopy, and returnedScores for grade math):
 * - A draft is never in it. While a draft sits on a returned grade it is
 *   the returned copy; with nothing waiting, the working copy.
 * - Only the part the work is scored by now (partInUse). A stored copy is
 *   complete: it may hold a level on a rubric the work no longer uses, or a
 *   competency since deleted. Those drop off at once, with no Return.
 * - Missing and Excused win at once (Colin, 2026-11-09). While a piece is
 *   Missing or Excused the student is given no grade, even one returned
 *   before. Take the mark off before any Return and the returned grade is
 *   back. Late is only a label and hides nothing. The row itself does not
 *   change: a draft under Missing is still a draft there, though a screen
 *   shows the status, not Draft (stateOf). In grade math the same holds
 *   for every set of scores, and calc.js is where: a Missing or Excused
 *   piece counts no level, whatever entries a set holds for it.
 *
 * shared/data.js applies afterWrite on every score write and afterReturn on
 * Return, and keeps the rows beside the scores. What lands here later: the
 * other states a piece can be in (Not In, To Grade, Revising).
 */
export const GradeState = (function () {
  'use strict';

  var DRAFT = 'draft';
  var RETURNED = 'returned';
  var NONE = 'none';

  /* ── A copy of a grade ─────────────────────────────────────── */

  function _text(v: unknown): string | null {
    var s = v == null ? '' : String(v).trim();
    return s || null;
  }
  function _number(v: unknown): number | null {
    return v == null || v === '' || !isFinite(Number(v)) ? null : Number(v);
  }
  // One competency's or criterion's part of a copy, or null with nothing in
  // it. A level of 0 is no level.
  function _part(row: GsPartIn | null | undefined, criterion: boolean): GsPart | null {
    row = row || {};
    var value = _number(row.value) || null;
    var out: GsPart = {
      value: value,
      modifier: value == null ? 0 : Number(row.modifier) || 0,
      comment: _text(row.comment),
    };
    if (criterion) out.beyond = _text(row.beyond);
    // The line for one student on group work: in a copy only when there is
    // one, as the server writes it (_grade_copy_entry).
    var own = criterion ? _text(row.own) : null;
    if (own) out.own = own;
    return out.value == null && !out.comment && !out.beyond && !own ? null : out;
  }
  function _parts(rows: Record<string, GsPartIn>, criterion: boolean): Record<string, GsPart> {
    var out: Record<string, GsPart> = {};
    Object.keys(rows || {})
      .sort()
      .forEach(function (id) {
        var part = _part(rows[id], criterion);
        if (part) out[id] = part;
      });
    return out;
  }

  // A value with every object's keys in order, at every depth (a quiz's marking and notes).
  function _sorted(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(_sorted);
    if (!v || typeof v !== 'object') return v;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v).sort()) out[k] = _sorted((v as Record<string, unknown>)[k]);
    return out;
  }

  /* A copy in its one written form: keys in order, blanks as null, empty
     rows left out. null when nothing is in it. On the score row a 0 is a
     score (0 points, Incomplete), so `value` keeps it. */
  function copyOf(grade: GsGradeIn | null | undefined): GsCopy | null {
    if (!grade) return null;
    var value = _number(grade.value);
    var copy: GsCopy = {
      v: 1,
      value: value,
      modifier: value == null ? 0 : Number(grade.modifier) || 0,
      comment: _text(grade.comment),
      tags: _parts(grade.tags as Record<string, GsPartIn>, false),
      criteria: _parts(grade.criteria as Record<string, GsPartIn>, true),
      checks: (grade.checks || [])
        .map(String)
        .filter(function (id, i, all) {
          return all.indexOf(id) === i;
        })
        .sort(),
    };
    // A student's own total on a points score (score.out_of) and a quiz (2026120505) are in a copy only when there
    // is one, with a grade, as the server writes them (_grade_copy), so a copy with none is the copy it always was.
    const own = _number(grade.out_of);
    if (value != null && own != null && own > 0) copy.out_of = own;
    if (grade.quiz) copy.quiz = _sorted(grade.quiz);
    var empty =
      copy.value == null &&
      !copy.comment &&
      !Object.keys(copy.tags).length &&
      !Object.keys(copy.criteria).length &&
      !copy.checks.length;
    return empty ? null : copy;
  }

  // Two copies are the same grade when they hold the same things, keys in
  // any order, 7 the same as 7.0.
  function sameCopy(a: GsGradeIn | null | undefined, b: GsGradeIn | null | undefined): boolean {
    return JSON.stringify(copyOf(a)) === JSON.stringify(copyOf(b));
  }

  /* ── The row ───────────────────────────────────────────────── */

  // True when the class holds grades until the teacher returns them.
  function holds(klass: GsClass | null | undefined): boolean {
    return !!klass && klass.student_page === true && klass.return_grades === 'on_return';
  }

  // prettier-ignore
  var _FIELDS = ['returned_at', 'returned_copy', 'previous_copy', 'updated_at', 'seen_at', 'held_note', 'held_note_at', 'taken_back_at'];

  /* The row waits for a Return: a draft, or a piece taken back, which waits
     whether or not it holds a grade. */
  function waits(row: GsRow | null | undefined): boolean {
    return !!row && (!!row.is_draft || !!row.taken_back_at);
  }

  // The row as it is kept: nulls left out, and no row at all when it says
  // nothing.
  function _kept(row: GsRow): GsRow | null {
    var out: GsRow = { is_draft: !!row.is_draft };
    _FIELDS.forEach(function (f) {
      if ((row as Record<string, unknown>)[f] != null)
        (out as Record<string, unknown>)[f] = (row as Record<string, unknown>)[f];
    });
    return out.is_draft || Object.keys(out).length > 1 ? out : null;
  }
  function _time(iso: string): number {
    var t = Date.parse(iso);
    return isNaN(t) ? 0 : t;
  }

  /* One cell's working copy went from `before` to `after` in a class with
     these settings, at `now` (an ISO time). Returns the row to keep, or
     null for none. A save that changes nothing changes nothing: the same
     save twice, a 0 where there was no level, a status, a Note for the
     Report. */
  function afterWrite(
    klass: GsClass | null | undefined,
    row: GsRow | null | undefined,
    before: GsGradeIn | null | undefined,
    after: GsGradeIn | null | undefined,
    now: string,
  ): GsRow | null {
    before = copyOf(before);
    after = copyOf(after);
    if (sameCopy(before, after)) return row || null;
    var g = row ? Object.assign({}, row) : null;

    // Taken back: it stays so through any save in a class that holds grades.
    if (g && g.taken_back_at) return holds(klass) ? _kept({ ...g, is_draft: !!after }) : afterReturn(g, after, now);
    if (holds(klass)) {
      // When I Return Them: the change waits as a draft.
      if (!g) {
        // A grade with no row was returned before the rule was kept: the
        // student keeps it. With no grade before, they are given nothing.
        g = { is_draft: true };
        if (before) g.returned_copy = before as GsCopy;
        else if (!after) return null;
      } else if (!g.is_draft) {
        if (g.returned_at && before) {
          g.is_draft = true;
          g.returned_copy = before as GsCopy;
        } else {
          g.is_draft = !!after;
          g.returned_at = g.previous_copy = g.updated_at = null;
        }
      } else if (g.returned_copy) {
        // Put back to what was returned (by hand, or Undo): not a draft.
        if (sameCopy(after, g.returned_copy)) {
          g.is_draft = false;
          g.returned_copy = null;
        }
      } else if (!after) {
        // A draft never returned, cleared: nothing is left.
        g.is_draft = false;
      }
      return _kept(g);
    }

    // Any other class: the save is returned at once.
    if (!g) return after ? { is_draft: false, returned_at: now } : null;
    if (!after) {
      g.is_draft = false;
      g.returned_at = g.returned_copy = g.previous_copy = g.updated_at = null;
    } else if (g.is_draft) {
      // A draft left from When I Return Them: this save returns it.
      if (g.returned_copy && !sameCopy(g.returned_copy, after)) {
        g.previous_copy = g.returned_copy;
        g.updated_at = now;
      }
      g.is_draft = false;
      g.returned_at = now;
      g.returned_copy = null;
    } else if (!g.returned_at) {
      g.returned_at = now;
    } else if (g.seen_at && _time(g.seen_at) >= _time(g.returned_at) && before) {
      // The student had seen it: it is marked Updated, with what it was.
      g.returned_at = now;
      g.previous_copy = before as GsCopy;
      g.updated_at = now;
    } else if (g.previous_copy && sameCopy(g.previous_copy, after)) {
      // Changed and put back before they looked again.
      g.returned_at = now;
      g.previous_copy = g.updated_at = null;
    } else {
      g.returned_at = now;
      if (g.previous_copy) g.updated_at = now;
    }
    return _kept(g);
  }

  /* The Note for the Report waits with its grade (Batch E, E3; DECISIONS,
     rulings of 2026-11-10, night, 2). While a regrade of a returned grade is
     open (a draft on a grade with a returned date), the first change to the
     note keeps the note the returned grade went out with, `before`, beside
     that returned date. The server does the same in save_score_report_note.
     Returns the row to keep. */
  function afterNote(row: GsRow | null | undefined, before: unknown): GsRow | null {
    if (!row || !row.is_draft || !row.returned_at || row.held_note_at === row.returned_at) return row || null;
    var g = Object.assign({}, row, { held_note_at: row.returned_at });
    if (before) g.held_note = String(before);
    else delete g.held_note;
    return _kept(g);
  }
  /* The note a report prints while a regrade is open: { held: true, note }
     (note '' when the returned grade had none), or { held: false } when the
     working note is the one to print. A held note counts only for the
     returned date it was kept with: a Return ends it. */
  function heldNote(row: GsRow | null | undefined): { held: boolean; note?: string } {
    if (!row || !row.is_draft || !row.returned_at || row.held_note_at !== row.returned_at) return { held: false };
    return { held: true, note: row.held_note ? String(row.held_note) : '' };
  }

  /* The teacher returns the grade, whose working copy is `working`. Only a
     draft is returned. The copy the student had moves to previous_copy. A
     draft with nothing left (a returned grade, cleared) returns as no
     grade. */
  function afterReturn(
    row: GsRow | null | undefined,
    working: GsGradeIn | null | undefined,
    now: string,
  ): GsRow | null {
    if (!row || !waits(row)) return row || null;
    var g = Object.assign({}, row);
    g.is_draft = false;
    g.taken_back_at = null;
    // A held Note for the Report (E3) ends with the Return: the note on the work prints from now on.
    g.held_note = g.held_note_at = null;
    if (!copyOf(working)) {
      g.returned_at = g.returned_copy = g.previous_copy = g.updated_at = null;
    } else {
      g.returned_at = now;
      if (g.returned_copy) {
        g.previous_copy = g.returned_copy;
        g.updated_at = now;
      } else if (row.taken_back_at) {
        // The grade taken back is the Before; the same grade again is plain New.
        if (sameCopy(g.previous_copy, working)) g.previous_copy = null;
        g.updated_at = g.previous_copy ? now : null;
      }
      g.returned_copy = null;
    }
    return _kept(g);
  }

  /* The teacher takes a returned grade back (take_back_return): the student
     has nothing until the next Return, and the grade they had is kept as its
     Before. A row never returned, or already taken back, is as it was. A
     grade with no row was returned before the rule was kept. */
  function afterTakeBack(
    row: GsRow | null | undefined,
    working: GsGradeIn | null | undefined,
    now: string,
  ): GsRow | null {
    const copy = copyOf(working);
    if (row ? !row.returned_at : !copy) return row || null;
    const had = (row && row.returned_copy) || copy;
    const gone = { returned_at: null, returned_copy: null, updated_at: null };
    return _kept(Object.assign({}, row, gone, { is_draft: !!copy, previous_copy: had, taken_back_at: now }));
  }

  // The student opened the piece.
  function afterSeen(row: GsRow | null | undefined, now: string): GsRow | null {
    return _kept(Object.assign({}, row, { seen_at: now }));
  }

  /* The class's settings went from `was` to `now`. A class that stops
     holding grades returns every waiting draft as part of the change, so
     nothing is left waiting where nothing can be returned. `rows` is
     { assessmentId: { studentId: row } }; `workingOf(sid, aid)` gives a
     cell's working copy. Returns the rows to keep: the same object when
     nothing changed. */
  function afterSettingChange(
    was: GsClass | null | undefined,
    now: GsClass | null | undefined,
    rows: GsRows,
    workingOf: (sid: string, aid: string) => GsGradeIn | null | undefined,
    at: string,
  ): GsRows {
    if (!holds(was) || holds(now)) return rows;
    var out = rows;
    Object.keys(rows || {}).forEach(function (aid) {
      Object.keys(rows[aid] || {}).forEach(function (sid) {
        var row = rows[aid][sid];
        if (!waits(row)) return;
        if (out === rows) out = Object.assign({}, rows);
        if (out[aid] === rows[aid]) out[aid] = Object.assign({}, rows[aid]);
        var kept = afterReturn(row, workingOf(sid, aid), at);
        if (kept) out[aid][sid] = kept;
        else delete out[aid][sid];
        if (!Object.keys(out[aid]).length) delete out[aid];
      });
    });
    return out;
  }

  /* Edit a Copy: the work moved to a copy of its rubric, whose criteria
     and checkboxes have new ids (`criteria` and `checks`, old id to new).
     The grade keeps its state; the ids inside the copies the row keeps
     follow. Also how a re-keyed id reaches a kept copy (`tags`). Returns
     the same row when it holds none of the ids. */
  function afterMove(
    row: GsRow | null | undefined,
    criteria: Record<string, string>,
    checks: Record<string, string>,
    tags?: Record<string, string>,
  ): GsRow | null {
    if (!row) return row || null;
    var out = row;
    (['returned_copy', 'previous_copy'] as Array<'returned_copy' | 'previous_copy'>).forEach(function (field) {
      var moved = _movedCopy(row[field], criteria, checks, tags!);
      if (moved === row[field]) return;
      if (out === row) out = Object.assign({}, row);
      out[field] = moved;
    });
    return out;
  }
  // A copy with its ids re-pointed; the same object when none is in it.
  function _movedCopy(
    copy: GsCopy | null | undefined,
    criteria: Record<string, string>,
    checks: Record<string, string>,
    tags: Record<string, string>,
  ): GsCopy | null | undefined {
    if (!copy) return copy;
    var changed = false;
    var renamed = function <T>(rows: Record<string, T>, map: Record<string, string>): Record<string, T> {
      var next: Record<string, T> = {};
      Object.keys(rows || {}).forEach(function (id) {
        var to = map && map[id] !== undefined ? map[id] : id;
        if (to !== id) changed = true;
        next[to] = rows[id];
      });
      return next;
    };
    var next = Object.assign({}, copy, {
      tags: renamed(copy.tags, tags),
      criteria: renamed(copy.criteria, criteria),
      checks: (copy.checks || []).map(function (id) {
        var to = checks && checks[id] !== undefined ? checks[id] : id;
        if (to !== id) changed = true;
        return to;
      }),
    });
    return changed ? copyOf(next) : copy;
  }

  /* 'draft', 'returned' or 'none', from the row and the working copy. */
  function stateOfRow(row: GsRow | null | undefined, working: GsGradeIn | null | undefined): string {
    if (waits(row)) return DRAFT;
    if (row && row.returned_at) return RETURNED;
    // No row: a grade that is here was here before the rule was kept.
    return !row && copyOf(working) ? RETURNED : NONE;
  }

  /* The part of a copy the work is scored by now. `scoring` is
     { kind, tags, criteria, checks }:
       'rubric'        the levels and ticks of the rubric's own criteria
                       and checkboxes (`criteria`, `checks`: their ids)
       'points'        the score (also Complete/Incomplete); a 0 is a score
       'competencies'  the levels of the linked competencies still on the
                       class (`tags`: their ids). A grade that holds no
                       competency or criterion row at all, only an Overall
                       level, gives that level: the app shows it under the
                       first competency (the loader's fallbackTag rule)
       'overall'       the one Overall level; a 0 is none
     The Overall Comment is always in it. null with nothing left; the whole
     copy when no scoring is given. */
  function partInUse(copy: GsCopy | null | undefined, scoring: GsScoring | null): GsCopy | null {
    copy = copyOf(copy);
    if (!copy || !scoring) return copy;
    var kind = scoring.kind;
    var only = function (rows: Record<string, GsPart>, ids: string[] | undefined): Record<string, GsPart> {
      var out: Record<string, GsPart> = {};
      (ids || []).forEach(function (id) {
        if (rows[id]) out[id] = rows[id];
      });
      return out;
    };
    // An Overall level counts on work scored as a whole, and on competency
    // work whose grade holds nothing else.
    var bare = !Object.keys(copy.tags).length && !Object.keys(copy.criteria).length;
    var level = kind === 'overall' || (kind === 'competencies' && bare);
    return copyOf({
      value: kind === 'points' ? copy.value : level ? copy.value || null : null,
      out_of: kind === 'points' ? copy.out_of : null,
      modifier: copy.modifier,
      comment: copy.comment,
      tags: kind === 'competencies' ? only(copy.tags, scoring.tags) : {},
      criteria: kind === 'rubric' ? only(copy.criteria, scoring.criteria) : {},
      checks:
        kind === 'rubric'
          ? copy.checks.filter(function (id) {
              return (scoring.checks || []).indexOf(id) >= 0;
            })
          : [],
    });
  }

  // Missing and Excused: the student is given no grade while either is on.
  function _hidesGrade(status: unknown): boolean {
    return status === 'NS' || status === 'EXC';
  }

  /* The grade the student is given: nothing when it was never returned or
     the piece is Missing (Missing wins at once); the returned copy while a draft sits
     on a returned grade; the working copy otherwise. Only the part the
     work is scored by now (`scoring`, see partInUse). A draft is never in
     it. */
  function studentCopy(
    row: GsRow | null | undefined,
    working: GsGradeIn | null | undefined,
    status: unknown,
    scoring: GsScoring | null,
  ): GsCopy | null {
    if (status === 'NS') return null; // Excused keeps its grade (decisions/2026-12-16-student-sees-excused-score.md)
    if (row && row.is_draft) return partInUse(row.returned_copy, scoring);
    return stateOfRow(row, working) === RETURNED ? partInUse(working as GsCopy, scoring) : null;
  }

  /* The grade the student had before the newest return, read the same way,
     or null. */
  function studentPrevious(row: GsRow | null | undefined, status: unknown, scoring: GsScoring | null): GsCopy | null {
    if (status === 'NS' || !row || row.taken_back_at) return null;
    return partInUse(row.previous_copy, scoring);
  }

  /* ── The returned set of scores ────────────────────────────────
     What grade math reads in returned-only mode (plan 1.3), in the shape of
     the working scores, { studentId: [entry] }:
     - the working entries where nothing is a draft;
     - the returned grade where a draft sits on a returned grade;
     - nothing where a grade was never returned.
     That is all it decides. calc.js reads both sets by the same rules:
     what a piece measures now, a Missing or Excused piece counting no
     level, and same-date pieces in the class's assignment-list order,
     whatever order the entries sit in. So a returned grade goes where its
     working entries are, or at the end when it has none left.

     The set is a plain object with a list for every student in the working
     copy or the rows: an empty list when nothing of theirs is returned.

     `rows` is { assessmentId: { studentId: row } }. `entriesOf(sid, aid,
     copy, own)` turns a returned copy into score entries; `own` is the
     student's working entries for that assessment. */
  function returnedScores(
    working: Record<string, FvScoreEntry[]> | undefined,
    rows: GsRows | undefined,
    entriesOf: (sid: string, aid: string, copy: GsCopy, own: FvScoreEntry[]) => FvScoreEntry[],
  ): Record<string, FvScoreEntry[]> {
    working = working || {};
    rows = rows || {};
    var rowOf = function (sid: string, aid: string): GsRow | null {
      return (rows[aid] || {})[sid] || null;
    };
    var sids = Object.keys(working);
    Object.keys(rows).forEach(function (aid) {
      Object.keys(rows[aid] || {}).forEach(function (sid) {
        if (sids.indexOf(sid) < 0) sids.push(sid);
      });
    });
    var out: Record<string, FvScoreEntry[]> = {};
    sids.forEach(function (sid) {
      var own = Array.isArray(working[sid]) ? working[sid] : [];
      var list: FvScoreEntry[] = [];
      var placed: Record<string, boolean> = {};
      var place = function (aid: string) {
        if (placed[aid]) return;
        placed[aid] = true;
        var copy = (rowOf(sid, aid) as GsRow).returned_copy;
        if (!copy) return;
        var mine = own.filter(function (e) {
          return e && e.assessmentId === aid;
        });
        entriesOf(sid, aid, copy, mine).forEach(function (e) {
          list.push(e);
        });
      };
      own.forEach(function (entry) {
        var row = entry ? rowOf(sid, entry.assessmentId as string) : null;
        if (waits(row)) place(entry.assessmentId as string);
        else list.push(entry);
      });
      // A returned grade cleared since has no working entry; it still counts.
      Object.keys(rows).forEach(function (aid) {
        var row = rowOf(sid, aid);
        if (waits(row)) place(aid);
      });
      out[sid] = list;
    });
    return out;
  }

  /* The Advanced Rubric ticks students have been given on one piece, the
     same way returnedScores gives their levels: the working ticks
     (`workingIds`) where nothing is a draft, the returned copy's ticks
     where a draft sits on a returned grade, none where the grade was never
     returned. `holds` is whether the class holds grades; in any other class
     every tick is returned as it is saved. A status changes nothing here,
     as in returnedScores: calc.js and the screens apply Missing and
     Excused. (S2-F1) */
  function returnedCheckIds(row: GsRow | null | undefined, workingIds: string[] | undefined, holds: boolean): string[] {
    var working = (workingIds || []).slice();
    if (!holds || !row || !waits(row)) return working;
    return ((row.returned_copy && row.returned_copy.checks) || []).slice();
  }

  /* ── For the screens ───────────────────────────────────────── */

  /* The state `sid`'s piece of work on `aid` is in: 'draft', 'returned', or
     null while it has no grade returned and none waiting. This is what a
     screen shows, and what a count of drafts asks: a status alone is not a
     grade; a Missing or Excused piece shows its status, never Draft; and a
     DIBELS benchmark has no Draft or Returned state at all, whatever is
     saved on it (its numbers show at once; shared/data.js keeps no row for
     one). A piece with nothing waiting is
     Returned once it has a score or feedback: every save that is not held
     is returned at once. */
  function stateOf(cid: string, sid: string, aid: string): string | null {
    // A DIBELS benchmark is a reading record, not a grade that is returned.
    var piece = ((getAssessments(cid) || []) as FvAssessment[]).find(function (a) {
      return a && a.id === aid;
    });
    if (isDibelsScored(piece)) return null;
    var row = typeof getGradeReturn === 'function' ? getGradeReturn(cid, sid, aid) : null;
    if (waits(row)) return _hidesGrade(getAssignmentStatus(cid, sid, aid)) ? null : DRAFT;
    // A tick is part of a grade: work with only ticks left has one.
    return hasScoreOrFeedback(cid, sid, aid) || getRubricCheckIds(cid, sid, aid).length ? RETURNED : null;
  }

  /* The students in `studentIds` whose piece on `aid` is a draft, in the
     order given: who a Return N Graded returns, and its N. It is
     draftsWaiting's test of a cell (what a screen shows as Draft, stateOf)
     asked for one piece of work, so over a class's students and assessments
     the lengths add up to draftsWaiting(cid). (S1-F1) */
  function draftsIn(cid: string, aid: string, studentIds: string[]): string[] {
    return (studentIds || []).filter(function (sid) {
      return stateOf(cid, sid, aid) === DRAFT;
    });
  }

  /* ── Who a Return returns, and the words that say so (S1-T5) ───
     The gradebook, the phone and the Assignments page read these, so the
     same class shows the same N and the same names on each. They write
     nothing: a screen returns through Grader.returnGrades. */

  /* Who a Return of `sids` on `aid` returns: each of them, and with a
     member of a pair or group the members still graded with them, as the
     grader dialog's Return does (groupGradingUnits). */
  function returnTogether(cid: string, aid: string, sids: string[]): string[] {
    var piece =
      ((getAssessments(cid) || []) as FvAssessment[]).find(function (a) {
        return a && a.id === aid;
      }) || null;
    var units = groupGradingUnits(
      cid,
      piece,
      (sortStudents(getStudents(cid), 'lastName') as FvStudent[]).map(function (s) {
        return s.id;
      }),
    ) as GsUnit[];
    if (!units) return sids;
    var out = sids.slice();
    sids.forEach(function (sid) {
      var unit = units.find(function (u) {
        return u.linked && u.linked.indexOf(sid) >= 0;
      });
      (unit ? unit.linked : []).forEach(function (m) {
        if (out.indexOf(m) < 0) out.push(m);
      });
    });
    return out;
  }

  /* The drafts a Return of `sids` on `aid` returns: their own, and the
     drafts of the pair or group members still graded with one of them, on
     screen or not. It is the one answer a button's N, the names beside it,
     the question and the action all read. So a column's N can be more than
     its dashed cells when a search hides a partner: the pair is returned
     together, and the count and the names say so. A partner whose piece is
     already returned is not in it. Empty when none of `sids` has a draft. */
  function draftsReturned(cid: string, aid: string, sids: string[]): string[] {
    var own = draftsIn(cid, aid, sids);
    return own.length ? draftsIn(cid, aid, returnTogether(cid, aid, own)) : [];
  }

  // The first names of `sids`, A to Z. A student not on the roster has none.
  function draftNames(cid: string, sids: string[]): string[] {
    var roster = getStudents(cid) as FvStudent[];
    return (
      sids
        .map(function (sid) {
          var st = roster.find(function (s) {
            return s.id === sid;
          });
          return st ? displayNameFirst(st) : '';
        })
        .filter(Boolean) as string[]
    ).sort(function (a, b) {
      return a.localeCompare(b);
    });
  }

  /* "3 drafts: Avery, Mia and Sam can’t see them yet." for the students in
     `sids`, by first name; past three, "Avery, Mia, Sam and 2 others". */
  function draftsSentence(cid: string, sids: string[]): string {
    var names = draftNames(cid, sids);
    var n = sids.length;
    var extra = n - 3;
    var who =
      names.length !== n
        ? ''
        : n === 1
          ? names[0]
          : n <= 3
            ? names.slice(0, -1).join(', ') + ' and ' + names[n - 1]
            : names.slice(0, 3).join(', ') + ' and ' + extra + (extra === 1 ? ' other' : ' others');
    var cant = n === 1 ? ' can’t see it yet.' : ' can’t see them yet.';
    return n + (n === 1 ? ' draft' : ' drafts') + ': ' + (who || (n === 1 ? 'the student' : 'the students')) + cant;
  }

  /* What a Return of `n` drafts asks before it returns more than the one
     grade on screen (Colin, 2026-11-10): "Return 3 Grades Now?", "Return 1
     Grade Now?". The drafts line is its message. */
  function returnQuestion(n: number): string {
    return 'Return ' + n + (n === 1 ? ' Grade' : ' Grades') + ' Now?';
  }

  // The button that returns `n` drafts, and the question's own: "Return 3 Graded".
  function returnNGraded(n: number): string {
    return 'Return ' + n + ' Graded';
  }

  /* A grade was saved for student `sid` on assessment `aid`; `what` names
     the kind of save ('level', 'points', 'status' …). shared/data.js has
     applied the rule by now; this answers with the state the piece is in.
     Where every save is returned at once, that is Returned. */
  /**
   *@param sid  null for a save across the class (Grader._saved)
   * @param aid  null for a save across the student's work
   **/
  function afterSave(cid: string, sid: string | null, aid: string | null, what: string): string | null {
    var klass = typeof getReturnSettings === 'function' ? getReturnSettings(cid) : null;
    if (!sid || !aid || !klass || !klass.student_page) return RETURNED;
    return stateOf(cid, sid, aid);
  }

  /* How many grades in the class wait as drafts: every cell a screen shows
     as Draft (stateOf), counted from the class's rows. A draft under Missing
     or Excused shows its status and is not counted. Nor is a row whose
     student or assessment is no longer in the class: it is on no screen. */
  function draftsWaiting(cid: string): number {
    var rows = typeof getGradeReturns === 'function' ? getGradeReturns(cid) : null;
    if (!rows) return 0;
    var ids = function (list: Array<{ id?: string }> | null | undefined): Record<string, boolean> {
      var out: Record<string, boolean> = {};
      (list || []).forEach(function (x) {
        if (x && x.id) out[x.id] = true;
      });
      return out;
    };
    var students = ids(getStudents(cid) as FvStudent[]);
    var assessments = ids(getAssessments(cid) as FvAssessment[]);
    var n = 0;
    Object.keys(rows).forEach(function (aid) {
      if (!assessments[aid]) return;
      Object.keys(rows[aid] || {}).forEach(function (sid) {
        if (students[sid] && stateOf(cid, sid, aid) === DRAFT) n++;
      });
    });
    return n;
  }

  return {
    DRAFT: DRAFT,
    RETURNED: RETURNED,
    copyOf: copyOf,
    sameCopy: sameCopy,
    holds: holds,
    afterWrite: afterWrite,
    afterReturn: afterReturn,
    afterTakeBack: afterTakeBack,
    waits: waits,
    afterNote: afterNote,
    heldNote: heldNote,
    afterSeen: afterSeen,
    afterSettingChange: afterSettingChange,
    afterMove: afterMove,
    partInUse: partInUse,
    studentPrevious: studentPrevious,
    stateOfRow: stateOfRow,
    studentCopy: studentCopy,
    returnedScores: returnedScores,
    returnedCheckIds: returnedCheckIds,
    afterSave: afterSave,
    stateOf: stateOf,
    draftsIn: draftsIn,
    draftsWaiting: draftsWaiting,
    returnTogether: returnTogether,
    draftsReturned: draftsReturned,
    draftNames: draftNames,
    draftsSentence: draftsSentence,
    returnQuestion: returnQuestion,
    returnNGraded: returnNGraded,
  };
})();

window.GradeState = GradeState; // bridge until the classic files that read it import it
