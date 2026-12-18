// @ts-check
/* ── assign-calendar-days.js — No School This Day (B3) ─────────────────
   docs/plans/assignments-calendar-plan.md, section B. A weekday marked No
   School is shaded and labelled, and what was due or closed that day moves
   to the next school day (skipping Saturday, Sunday and other No School
   days), with Undo. School Is On This Day takes the shading off and moves
   back each piece the day pushed, if it still sits where it was put; a
   piece changed since is left alone. The line names what it did ("3 Due
   Dates Moved Back"), with Undo.

   Days in a row: a piece a day pushed onto another No School day is pushed
   on again by that day. Taking the first day off follows the chain: the
   piece goes back to where it started, and the later day forgets it (it
   only held it because of the first). So whatever the order the days are
   marked and taken off, a piece ends where it began.

   What a day moved is kept with the day, per class on this device
   (AssignCalendarKeep); bad stored data counts as nothing. Every move is
   saved, redrawn and undone as a drag is (AssignCalendarEdit.saveMany).
   Only due dates and Until days move: a date assigned never does, so no
   grade moves and GradeChange is not asked. */
import type { CalendarPiece } from './assign-calendar-layout.ts';
import type { Dates } from './assign-calendar-rules.ts';
export const AssignCalendarDays = (function () {
  'use strict';

  var G = window as any;

  function _L() {
    return G.AssignCalendarLayout;
  }
  function _K() {
    return G.AssignCalendarKeep;
  }
  function _R() {
    return G.AssignCalendarRules;
  }

  /* The next school day after `n`: not a Saturday, a Sunday or a No School day. */
  function nextSchoolDay(n: number, off: Record<string, any>) {
    var d = n + 1;
    while (_L().weekday(d) === 0 || _L().weekday(d) === 6 || off[String(d)]) d++;
    return d;
  }

  function _dates(p: CalendarPiece) {
    return { a: p.a, d: p.d, late: p.late, until: p.until };
  }

  /* Where a piece goes when day `n` has no school: its due date, and its
     Until day where it takes work, if on that day, to `next`. null when it
     does not move. */
  function moveOf(p: CalendarPiece, n: number, next: number) {
    var to = _dates(p);
    if (p.d === n) to.d = next;
    if (p.takes && p.late === 'until' && p.until === n) to.until = next;
    to = G.AssignCalendarSave.after(to);
    return _R().same(to, _dates(p)) ? null : to;
  }

  // The same day for a piece: its due date and Late Work (a date assigned never moves here).
  function _same(x: any, y: any) {
    return x.d === y.d && x.late === y.late && x.until === y.until;
  }

  function _all(cid: string) {
    return G.AssignCalendar.pieces(cid, G.getAssessments(cid) || [], true);
  }
  /* A day's record, as kept: a list of { aid, from, to }, or [] for bad data. */
  function _list(v: string) {
    return Array.isArray(v)
      ? v.filter(function (m) {
          return m && typeof m.aid === 'string' && m.from && m.to;
        })
      : [];
  }
  function _title(aid: string) {
    return G.AssignCalendarAct ? G.AssignCalendarAct.title(G.AssignCalendar.state().cid, aid) : '';
  }

  /* Marks day `n` No School and moves what was due or closed on it. */
  function markOff(cid: string, n: number) {
    var off = _K().noSchool(cid);
    var next = nextSchoolDay(n, off);
    var moved: { aid: string; from: any; to: Dates }[] = [];
    _all(cid).forEach(function (p: CalendarPiece) {
      var to = moveOf(p, n, next);
      if (to) moved.push({ aid: p.id, from: { a: p.noA ? null : p.a, d: p.d, late: p.late, until: p.until }, to: to });
    });
    _K().setNoSchool(cid, n, moved);
    var day = G.AssignCalendarEdit.day(n);
    var text = moved.length
      ? 'No School on ' + day + ': ' + _count(moved, 'Moved') + ' to ' + G.AssignCalendarEdit.day(next) + '.'
      : 'No School on ' + day + '.';
    G.AssignCalendarEdit.saveMany(cid, _entries(moved, false), text, function () {
      _K().setNoSchool(cid, n, null);
    });
    return moved.length;
  }

  function _entries(list: { aid: string; from: Dates; to: Dates }[], back: boolean) {
    return list.map(function (m) {
      return { aid: m.aid, title: _title(m.aid), from: back ? m.to : m.from, to: back ? m.from : m.to, keepA: true };
    });
  }

  /* The record a piece's move from day `n` ended in: its own, or a later
     No School day's that pushed it on from where `n` put it. Each later
     day's entry is taken out of that day's record (it only held it because
     of `n`). Returns the last entry and what was taken out. */
  /** One piece's move across a No School day: its id and where it started and ended. */
  interface CalendarSkip {
    aid: string;
    from: Dates;
    to: Dates;
  }
  function _follow(all: Record<string, any>, skip: string, m: { aid: string; from: Dates; to: Dates }) {
    var last = m;
    var taken: { day: string; m: CalendarSkip }[] = [];
    for (var guard = 0; guard < 50; guard++) {
      var hop: { day: string; m: CalendarSkip } | null = null;
      Object.keys(all).forEach(function (day) {
        if (day === skip || hop) return;
        var e = _list(all[day]).filter(function (x) {
          return x.aid === m.aid && _same(x.from, last.to) && !taken.some(t => t.m === x);
        })[0];
        if (e) hop = { day: day, m: e };
      });
      if (!hop) break;
      taken.push(hop);
      last = (hop as any).m;
    }
    return { last: last, taken: taken };
  }

  /* School Is On This Day: the shading off, and back each piece that still
     sits where the day (and any No School day after it) put it. */
  function markOn(cid: string, n: number) {
    var K = _K();
    var S = G.AssignCalendarSave;
    var all = K.noSchool(cid);
    var key = String(n);
    var kept = _list(all[key]);
    var back: { aid: string; from: Dates; to: Dates }[] = [];
    var taken: { day: string; m: CalendarSkip }[] = [];
    kept.forEach(function (m) {
      var f = _follow(all, key, m);
      if (!S.matches(cid, m.aid, S.diff(m.from, f.last.to, true))) return;
      back.push({ aid: m.aid, from: m.from, to: f.last.to });
      taken = taken.concat(f.taken);
    });
    taken.forEach(function (t) {
      K.setNoSchool(
        cid,
        Number(t.day),
        _list(K.noSchool(cid)[t.day]).filter(x => x.aid !== t.m.aid || !_same(x.from, t.m.from)),
      );
    });
    K.setNoSchool(cid, n, null);
    var text = back.length ? _count(back, 'Moved Back') + '.' : 'School Is On ' + G.AssignCalendarEdit.day(n) + '.';
    G.AssignCalendarEdit.saveMany(cid, _entries(back, true), text, function () {
      K.setNoSchool(cid, n, kept);
      taken.forEach(function (t) {
        K.setNoSchool(cid, Number(t.day), _list(K.noSchool(cid)[t.day]).concat([t.m]));
      });
    });
    return back.length;
  }

  /* "3 Due Dates Moved Back", "1 Until Day Moved", "2 Dates Moved". */
  function _count(moves: { from: Dates; to: Dates }[], verb: string) {
    var due = moves.every(function (m) {
      return m.from.d !== m.to.d;
    });
    var until = moves.every(function (m) {
      return m.from.d === m.to.d;
    });
    var what = due ? 'Due Date' : until ? 'Until Day' : 'Date';
    return moves.length + ' ' + what + (moves.length === 1 ? '' : 's') + ' ' + verb;
  }

  return { nextSchoolDay: nextSchoolDay, moveOf: moveOf, markOff: markOff, markOn: markOn };
})();

window.AssignCalendarDays = AssignCalendarDays; // bridge until the classic files that read it import it
