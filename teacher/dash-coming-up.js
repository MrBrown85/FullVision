// @ts-check
/* dash-coming-up.js — Coming Up, on the Dashboard's middle row (board
   "Dashboard Row, Revised After Review", Colin, Nov 28 2026). Two shapes of
   the same idea, the class's next assignments not yet due:

   - In a class that takes work (the Inbox): pale solid cards after the
     stacks to grade and to return, in the columns the stacks leave empty,
     each "N of M in" over a thin bar, the title and "Due Fri, Dec 4"
     under it. Never dashed: dashed means a place to drop files. A click
     opens the assignment, as a Recent Assessments row does.
   - In a class with Send Work off (Recent Assessments): a short list under
     the rows, title at the left and the due date at the right.

   "In" is GraderWork's own count (workCounts), the one the stacks and the
   top bar use: students whose work is to grade, graded or returned, of
   those who are in or not in (an excused student with nothing in is
   neither). Nothing here works out a grade. */
import { esc } from '../shared/html.js';

export const DashComingUp = (function () {
  'use strict';

  // The most cards or rows ever drawn: more than the widest row has room for.
  var MAX_CARDS = 8;
  var MAX_ROWS = 3;

  /** "Fri, Dec 4" for a stored YYYY-MM-DD, in the viewer's own calendar.
   * @param {string} ymd */
  function dayText(ymd) {
    var p = String(ymd).slice(0, 10).split('-').map(Number);
    if (p.length !== 3 || !p[0]) return '';
    return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  }

  /** @param {any} a */
  function _due(a) {
    return String((a && (a.dueDate || a.due_date)) || '').slice(0, 10);
  }

  /** The pieces due today or later, nearest first (the order they were made breaks a tie).
   * @param {string} cid @param {any[]} pieces @param {(a: any) => boolean} keep
   * @param {number} limit */
  function _next(cid, pieces, keep, limit) {
    var today = typeof courseToday === 'function' ? courseToday(cid) : '';
    return pieces
      .map(function (a, i) {
        return { a: a, i: i, due: _due(a) };
      })
      .filter(function (x) {
        return x.a && x.a.id && x.due && x.due >= today && keep(x.a);
      })
      .sort(function (x, y) {
        return x.due < y.due ? -1 : x.due > y.due ? 1 : x.i - y.i;
      })
      .slice(0, limit)
      .map(function (x) {
        return { aid: String(x.a.id), title: String(x.a.title || 'Untitled'), due: x.due, dueText: dayText(x.due) };
      });
  }

  /** @param {string} cid @param {string} aid */
  function _href(cid, aid) {
    return '/assignments?course=' + encodeURIComponent(cid) + '&open=' + encodeURIComponent(aid);
  }

  /** The cards for a class that takes work: the pieces taking work, due from
   * today on, with how many are in. `skip` holds the pieces that already
   * have a stack or a pile to return.
   * @param {string} cid @param {string[]} skip
   * @returns {{ aid: string, title: string, due: string, dueText: string, got: number, of: number, href: string }[]} */
  function cards(cid, skip) {
    var GW = /** @type {any} */ (window).GraderWork;
    if (!cid || !GW || !GW.workOnInClass(cid)) return [];
    var ids = (getStudents(cid) || []).map(function (/** @type {FvStudent} */ s) {
      return s.id;
    });
    return _next(
      cid,
      getAssignedAssessments(cid) || [],
      function (a) {
        return skip.indexOf(String(a.id)) < 0 && GW.workOn(cid, a);
      },
      MAX_CARDS,
    ).map(function (u) {
      var c = GW.workCounts(cid, u.aid, ids);
      var got = c.tograde + c.toreturn + c.returned;
      return Object.assign(u, { got: got, of: got + c.notin, href: _href(cid, u.aid) });
    });
  }

  /** The rows for a class with Send Work off: the pieces due from today on.
   * @param {string} cid
   * @returns {{ aid: string, title: string, due: string, dueText: string, href: string }[]} */
  function rows(cid) {
    if (!cid) return [];
    return _next(
      cid,
      getAssignedAssessments(cid) || [],
      function () {
        return true;
      },
      MAX_ROWS,
    ).map(function (u) {
      return Object.assign(u, { href: _href(cid, u.aid) });
    });
  }

  /** The cards, behind a thin line and a label. Drawn all; the row's fit
   * hides the ones the columns have no room for.
   * @param {ReturnType<typeof cards>} list */
  // html-safe: titles esc()'d; the rest numbers and fixed words
  function cardsHtml(list) {
    if (!list.length) return '';
    return (
      '<div class="dash-coming" role="group" aria-label="Coming Up"><span class="dash-coming-label">Coming Up</span>' +
      list
        .map(function (u) {
          return (
            '<a class="dash-coming-card" role="link" tabindex="0" data-href="' +
            esc(u.href) +
            '" aria-label="' +
            esc(u.title + ', ' + u.got + ' of ' + u.of + ' in, due ' + u.dueText) +
            '"><span class="dash-coming-face"><b>' +
            u.got +
            ' of ' +
            u.of +
            ' in</b><span class="dash-coming-bar" aria-hidden="true"><span style="width:' +
            'calc(100% * ' +
            u.got +
            ' / ' +
            (u.of || 1) +
            ')"></span></span></span><span class="dash-coming-cap"><b>' +
            esc(u.title) +
            '</b><span>Due ' +
            esc(u.dueText) +
            '</span></span></a>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /** The list under Recent Assessments' rows.
   * @param {ReturnType<typeof rows>} list */
  // html-safe: titles esc()'d; the rest fixed words
  function rowsHtml(list) {
    if (!list.length) return '';
    return (
      '<div class="dash-coming-rows" role="group" aria-label="Coming Up"><span class="dash-coming-rows-label">Coming Up</span><ul class="dash-recent-list dash-coming-list">' +
      list
        .map(function (u) {
          return (
            '<li class="dash-recent-row"><a class="dash-recent-link" role="link" tabindex="0" data-href="' +
            esc(u.href) +
            '"><span class="dash-recent-name">' +
            esc(u.title) +
            '</span><span class="dash-recent-count">' +
            esc('Due ' + u.dueText) +
            '</span></a></li>'
          );
        })
        .join('') +
      '</ul></div>'
    );
  }

  return { dayText: dayText, cards: cards, rows: rows, cardsHtml: cardsHtml, rowsHtml: rowsHtml };
})();

window.DashComingUp = DashComingUp; // bridge until the classic files that read it import it
