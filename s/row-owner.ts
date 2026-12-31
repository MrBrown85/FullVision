// @ts-check
/* row-owner.js: whose each row is on a returned pair or group piece (G5 of group work graded two ways;
   docs/plans/graded-for-plan.md, the board's "The Student Page, Whose Each Row Is", approved Dec 2 2026).

   On pair or group work a teacher can mark some rows for each student and the rest once for the group, and can take
   one member apart on one row (collab_config.eachStudent and .apart; shared/data-group-rows.js). The page's reply
   carries, on such a piece, row_owner: { mine: [row ids] }, the rows marked for this student alone
   (student_submit._row_owner, migrations/2026120206; the edge function copies the ids only). Under Your Feedback each
   row of that piece then says whose mark it is: "You" for a row in mine, "Your Group" for the rest. A rubric piece
   labels its criteria; a piece scored by competency, its competencies.

   No labels (today's page) when the reply has no row_owner (Individual work, a pair or group piece with nothing
   split, a student graded separately, or a server from before 2026120206), or when none of the piece's rows is in
   mine. The labels follow the setting as it is now, not as it was when the grade was returned (Colin, Dec 2).

   s/assignments.js calls mark on the view it builds; s/page-view.js draws lineHtml and nameHtml (both are '' or the
   plain name without mark, so Preview as Student, which does not load this file, is unchanged). ownerOf is the
   server's rule, run on the device for Demo Mode's sample (s/row-owner-demo.js). */
import { esc } from '../shared/html.ts';

/** A row of a piece's rubric or competencies: its id, and whose mark it is once marked. */
interface RowOwnerRow {
  id?: string;
  name?: string;
  whose?: string;
}
/** A piece of work in the view: its rubric rows or, without a rubric, its competencies. */
interface RowOwnerPiece {
  id: string;
  rubric?: { rows: RowOwnerRow[] } | null;
  competencies?: RowOwnerRow[];
}

export const RowOwner = (function () {
  'use strict';

  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  // The board's two marks, 14 px, in the line's own colour.
  const ICON_YOU =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<circle cx="8" cy="5.25" r="2.75"></circle><path d="M3 14a5 5 0 0 1 10 0"></path></svg>';
  const ICON_GROUP =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<circle cx="6" cy="5.5" r="2.5"></circle><path d="M1.5 13.5a4.5 4.5 0 0 1 9 0"></path>' +
    '<path d="M10.5 3.2a2.5 2.5 0 0 1 0 4.6"></path><path d="M12 9.6a4.5 4.5 0 0 1 2.5 3.9"></path></svg>';
  const WORDS = { you: 'You', group: 'Your Group' };

  function isObject(v: unknown): v is Record<string, unknown> {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  function list(v: unknown): unknown[] {
    return Array.isArray(v) ? v : [];
  }

  /** The rows of one piece of the reply that are this student's alone, as a set of lower-case ids, or null.
   * */
  function mineOf(a: unknown): Record<string, boolean> | null {
    const owner = isObject(a) ? a.row_owner : null;
    if (!isObject(owner)) return null;
    const mine: Record<string, boolean> = {};
    let any = false;
    list(owner.mine).forEach(function (id) {
      if (typeof id === 'string' && id) mine[id.toLowerCase()] = any = true;
    });
    return any ? mine : null;
  }

  /** Marks each row of every piece the reply gives an owner: row.whose 'you' or 'group'. A piece none of whose rows
   *  is in its list is left unmarked. Returns the view.
   * */
  function mark<V>(view: V, reply: unknown): V {
    const v = view as V & { work?: RowOwnerPiece[] };
    if (!v || !Array.isArray(v.work) || !isObject(reply)) return view;
    const owners: Record<string, Record<string, boolean>> = {};
    list(reply.assessments).forEach(function (a) {
      const mine = mineOf(a);
      if (mine && typeof (a as { id?: unknown }).id === 'string') owners[(a as { id: string }).id] = mine;
    });
    v.work.forEach(function (p) {
      const mine = p && owners[p.id];
      if (!mine) return;
      const rows = list(p.rubric ? p.rubric.rows : p.competencies) as RowOwnerRow[];
      const key = function (row: RowOwnerRow) {
        return String((row && row.id) || '').toLowerCase();
      };
      if (
        !rows.some(function (row) {
          return mine[key(row)];
        })
      )
        return;
      rows.forEach(function (row) {
        if (row) row.whose = mine[key(row)] ? 'you' : 'group';
      });
    });
    return view;
  }

  /** The line under a row saying whose mark it is, or '' for a row not marked.
   * */
  function lineHtml(row: { whose?: string } | null | undefined): string {
    const whose = row && row.whose;
    if (whose !== 'you' && whose !== 'group') return '';
    return (
      '<span class="sp-fb-whose" data-whose="' +
      whose +
      '">' +
      (whose === 'you' ? ICON_YOU : ICON_GROUP) +
      esc(WORDS[whose]) +
      '</span>'
    );
  }

  /** A competency's name on Your Result with its line under it.
   * */
  function nameHtml(row: { name?: string; whose?: string }): string {
    return esc(row.name) + lineHtml(row);
  }

  /** The server's rule (student_submit._row_owner), for Demo Mode: { mine } for a student linked on a pair or group
   *  piece with rows, from its collab_config, or null. Linked: in one of the piece's pairs (Pairs) or groups
   *  (Groups), and in neither gradedSeparately nor excludedStudents. mine: eachStudent and the rows this student
   *  is apart on, as lower-case ids, once each, in order; anything not an id is left out; none is null.
   * */
  function ownerOf(cfg: unknown, mode: string, me: string, scoreMode: string): { mine: string[] } | null {
    if (mode !== 'pairs' && mode !== 'groups') return null;
    if (scoreMode === 'points' || scoreMode === 'complete' || scoreMode === 'dibels') return null;
    const c = isObject(cfg) ? cfg : {};
    const who = String(me).toLowerCase();
    const same = function (m: unknown) {
      return (typeof m === 'string' || typeof m === 'number') && String(m).toLowerCase() === who;
    };
    const inGroup = list(c[mode]).some(function (g) {
      return Array.isArray(g) && g.some(same);
    });
    const out = list(c.gradedSeparately)
      .concat(list(c.excludedStudents))
      .some(function (m) {
        return typeof m === 'string' && same(m);
      });
    if (!inGroup || out) return null;
    const apart = isObject(c.apart) ? c.apart : {};
    let ids = list(c.eachStudent);
    Object.keys(apart).forEach(function (k) {
      if (same(k)) ids = ids.concat(list(apart[k]));
    });
    const mine = ids
      .filter(function (id): id is string {
        return typeof id === 'string' && UUID.test(id.toLowerCase());
      })
      .map(function (id) {
        return id.toLowerCase();
      })
      .filter(function (id, i, all) {
        return all.indexOf(id) === i;
      })
      .sort();
    return mine.length ? { mine: mine } : null;
  }

  return { mineOf: mineOf, mark: mark, lineHtml: lineHtml, nameHtml: nameHtml, ownerOf: ownerOf };
})();

window.RowOwner = RowOwner; // bridge until the classic files that read it import it
