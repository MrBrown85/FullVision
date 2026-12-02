// @ts-check
/* ── assign-calendar-days.js — No School This Day (B3) ─────────────────
   docs/plans/assignments-calendar-plan.md, section B. A weekday marked No
   School is shaded and labelled, and what was due or closed that day moves
   to the next school day (skipping Saturday, Sunday and other No School
   days), with Undo. School Is On This Day takes the shading off and moves
   back each piece the day pushed, if it still sits where the day put it; a
   piece changed since is left alone. The line names what it did ("3 Due
   Dates Moved Back"), with Undo.

   What a day moved is kept with the day, per class on this device
   (AssignCalendarKeep), so from another computer School Is On only takes
   the shading off. Every move saves through AssignCalendarSave
   (moveAssessmentDates). Only due dates and Until days move: a date
   assigned never does, so no grade moves (GradeChange is not asked). */
/** @type {any} */ (window).AssignCalendarDays = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  function _L() {
    return G.AssignCalendarLayout;
  }

  /* The next school day after `n`: not a Saturday, a Sunday or a No School day. */
  /** @param {number} n @param {Record<string, any>} off */
  function nextSchoolDay(n, off) {
    var d = n + 1;
    while (_L().weekday(d) === 0 || _L().weekday(d) === 6 || off[String(d)]) d++;
    return d;
  }

  /** @param {any} p */
  function _dates(p) {
    return { a: p.a, d: p.d, late: p.late, until: p.until };
  }

  /* Where a piece goes when day `n` has no school: its due date and its
     Until day, if on that day, to `next`. null when it does not move. */
  /** @param {any} p @param {number} n @param {number} next */
  function moveOf(p, n, next) {
    var to = _dates(p);
    if (p.d === n) to.d = next;
    // Late work's last day moves only where the piece takes work (it is shown).
    if (p.takes && p.late === 'until' && p.until === n) to.until = next;
    if (p.takes && to.late === 'until' && to.d != null && to.until != null && to.until < to.d) {
      to.late = 'keep';
      to.until = null;
    }
    return G.AssignCalendarRules.same(to, _dates(p)) ? null : to;
  }

  /** @param {string} cid */
  function _all(cid) {
    return G.AssignCalendar.pieces(cid, G.getAssessments(cid) || [], true);
  }

  /* Marks day `n` No School and moves what was due or closed on it. */
  /** @param {string} cid @param {number} n */
  function markOff(cid, n) {
    var K = G.AssignCalendarKeep;
    var next = nextSchoolDay(n, K.noSchool(cid));
    /** @type {{ aid: string, from: any, to: any }[]} */
    var moved = [];
    _all(cid).forEach(function (/** @type {any} */ p) {
      var to = moveOf(p, n, next);
      if (to) moved.push({ aid: p.id, from: _dates(p), to: to });
    });
    var S = G.AssignCalendarSave;
    moved.forEach(function (m) {
      S.write(cid, m.aid, S.diff(m.from, m.to, true));
    });
    K.setNoSchool(cid, n, moved);
    var day = G.AssignCalendarEdit.day(n);
    var text = moved.length
      ? 'No School on ' + day + ': ' + _count(moved, 'Moved') + ' to ' + G.AssignCalendarEdit.day(next) + '.'
      : 'No School on ' + day + '.';
    G.AssignCalendarEdit.push(
      text,
      function () {
        moved.forEach(function (m) {
          if (S.matches(cid, m.aid, S.diff(m.from, m.to, true))) S.write(cid, m.aid, S.diff(m.to, m.from, true));
        });
        K.setNoSchool(cid, n, null);
      },
      function () {
        return !!K.noSchool(cid)[String(n)];
      },
      day,
    );
    return moved.length;
  }

  /* School Is On This Day: the shading off, and back each piece that still
     sits where the day put it. */
  /** @param {string} cid @param {number} n */
  function markOn(cid, n) {
    var K = G.AssignCalendarKeep;
    var S = G.AssignCalendarSave;
    var kept = K.noSchool(cid)[String(n)] || [];
    // Only what still sits where the day put it: a piece changed since is left alone.
    var back = kept.filter(function (m) {
      return S.matches(cid, m.aid, S.diff(m.from, m.to, true));
    });
    back.forEach(function (m) {
      S.write(cid, m.aid, S.diff(m.to, m.from, true));
    });
    K.setNoSchool(cid, n, null);
    var text = back.length ? _count(back, 'Moved Back') + '.' : 'School Is On ' + G.AssignCalendarEdit.day(n) + '.';
    G.AssignCalendarEdit.push(
      text,
      function () {
        back.forEach(function (m) {
          if (S.matches(cid, m.aid, S.diff(m.to, m.from, true))) S.write(cid, m.aid, S.diff(m.from, m.to, true));
        });
        K.setNoSchool(cid, n, kept);
      },
      function () {
        return !K.noSchool(cid)[String(n)];
      },
      G.AssignCalendarEdit.day(n),
    );
    return back.length;
  }

  /* "3 Due Dates Moved Back", "1 Until Day Moved", "2 Dates Moved". */
  /** @param {{ from: any, to: any }[]} moves @param {string} verb */
  function _count(moves, verb) {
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
